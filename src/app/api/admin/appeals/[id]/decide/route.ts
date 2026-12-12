import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import {
  formatBanUntil,
  getProfileReview,
  getSessionEmail,
  isOwnerEmail,
} from '@/lib/auth';
import { sendMail } from '@/lib/email';
import type { Appeal } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/appeals/[id]/decide { decision, note? } — owner only.
 * Sirf pending appeal par faisla hota hai — dobara decide karne par 409.
 * - approved: account unban hota hai (banned ho to status='approved', ban
 *   fields saaf) aur user ko Gmail se bataya jata hai ke appeal manzoor
 *   ho gayi aur account dobara khul gaya hai.
 * - rejected: appeal rejected mark hoti hai (note ho to decided_note mein)
 *   aur user ko Gmail se bataya jata hai ke appeal reject ho gayi, ban
 *   barkarar hai — ban ki muddat aur wajah ke saath.
 * Returns { ok: true, decision }.
 * Email fail ho jaye to faisla phir bhi save rehta hai (DB state
 * authoritative hai); failure sirf server log mein jata hai.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const { id: idRaw } = await ctx.params;
    const id = decodeURIComponent(idRaw).trim();
    if (!id) return err('Appeal theek nahi hai.', 400);

    const body = (await req.json().catch(() => null)) as {
      decision?: unknown;
      note?: unknown;
    } | null;
    const decision = body?.decision;
    if (decision !== 'approved' && decision !== 'rejected') {
      return err('Faisla "approved" ya "rejected" hona chahiye.', 400);
    }
    const note =
      typeof body?.note === 'string' ? body.note.trim().slice(0, 500) : null;

    const sql = getSql();
    const appealRows = await sql`
      SELECT * FROM appeals WHERE id = ${id} LIMIT 1
    `;
    const appeal = firstRow(appealRows) as Appeal | null;
    if (!appeal) return err('Appeal nahi mili.', 404);
    if (appeal.status !== 'pending') {
      return err('Is appeal par pehle hi faisla ho chuka hai.', 409);
    }

    // Faisla atomic rakho: status='pending' condition ke saath update —
    // doosri decide race mein 0 rows degi to 409 milega.
    const now = new Date().toISOString();
    const updatedRows = await sql`
      UPDATE appeals
      SET status = ${decision}, decided_at = ${now}, decided_note = ${note}
      WHERE id = ${id} AND status = 'pending'
      RETURNING *
    `;
    if (updatedRows.length === 0) {
      return err('Is appeal par pehle hi faisla ho chuka hai.', 409);
    }

    if (decision === 'approved') {
      try {
        await sql`
          UPDATE profiles
          SET status = 'approved', banned_at = NULL, ban_until = NULL,
              review_note = NULL, auto_banned = false,
              failed_login_count = 0, reviewed_at = ${now}
          WHERE email = ${appeal.email} AND status = 'banned'
        `;
      } catch {
        await sql`
          UPDATE profiles
          SET status = 'approved', banned_at = NULL, ban_until = NULL,
              review_note = NULL, reviewed_at = ${now}
          WHERE email = ${appeal.email} AND status = 'banned'
        `;
      }
    }
    try {
      if (decision === 'approved') {
        await sendMail(
          appeal.email,
          'Aap ki appeal manzoor ho gayi',
          `Assalamu alaikum,\n\n` +
            `Aap ki appeal manzoor ho gayi hai — aap ka MABA App Store account dobara khul gaya hai. ` +
            `Ab aap dobara login kar sakte hain.\n\n` +
            `— MABA App Store`,
        );
      } else {
        const review = await getProfileReview(appeal.email);
        const banLine = review?.ban_until
          ? `Ban ${formatBanUntil(review.ban_until)} tak barkarar hai.`
          : 'Ban permanently barkarar hai.';
        const reasonLine = review?.review_note
          ? `\nWajah: ${review.review_note}`
          : '';
        const noteLine = note ? `\nOwner ka note: ${note}` : '';
        await sendMail(
          appeal.email,
          'Aap ki appeal reject ho gayi',
          `Assalamu alaikum,\n\n` +
            `Aap ki appeal reject ho gayi hai — aap ka MABA App Store account ban hi rahega.\n\n` +
            `${banLine}${reasonLine}${noteLine}\n\n` +
            `— MABA App Store`,
        );
      }
    } catch (e) {
      console.error('[api] appeal decision email failed:', e);
    }
    return NextResponse.json({ ok: true, decision });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

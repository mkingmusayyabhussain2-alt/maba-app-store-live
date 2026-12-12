import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { formatBanUntil, getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { sendMail } from '@/lib/email';
import { normalizeEmail } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/accounts/[email]/ban { days, reason } — owner only.
 * Account ban karta hai: days > 0 = utne din ke liye, days = 0 = permanent
 * ban (ban_until NULL). Wajah review_note mein, aur user ko Gmail se
 * Roman Urdu mein bataya jata hai ke account ban hai, kitne arse ke liye,
 * kyun, aur appeal kahan se kar sakta hai.
 * Returns { ok: true, ban_until } — ban_until null = permanent ban.
 * Email fail ho jaye to ban phir bhi lag jata hai (DB state authoritative
 * hai); failure sirf server log mein jata hai.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ email: string }> },
) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const { email: targetRaw } = await ctx.params;
    const target = normalizeEmail(decodeURIComponent(targetRaw));
    if (!target) return err('Email theek nahi hai.', 400);
    if (target === email.toLowerCase()) {
      return err('Apna account ban nahi kar sakte.', 400);
    }

    const body = (await req.json().catch(() => null)) as {
      days?: unknown;
      reason?: unknown;
    } | null;
    const days =
      typeof body?.days === 'number' && Number.isFinite(body.days)
        ? Math.floor(body.days)
        : NaN;
    if (!Number.isInteger(days) || days < 0) {
      return err('Ban ki muddat sahi dinon mein likhen (0 = permanent).', 400);
    }
    const reason =
      typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    if (!reason) return err('Ban ki wajah likhen.', 400);

    const sql = getSql();
    const now = new Date();
    const banUntil =
      days > 0
        ? new Date(now.getTime() + days * 24 * 60 * 60_000).toISOString()
        : null;
    const nowIso = now.toISOString();
    let rows;
    try {
      rows = await sql`
        UPDATE profiles
        SET status = 'banned', banned_at = ${nowIso}, ban_until = ${banUntil},
            review_note = ${reason}, auto_banned = false,
            failed_login_count = 0, reviewed_at = ${nowIso}
        WHERE email = ${target}
        RETURNING *
      `;
    } catch {
      rows = await sql`
        UPDATE profiles
        SET status = 'banned', banned_at = ${nowIso}, ban_until = ${banUntil},
            review_note = ${reason}, reviewed_at = ${nowIso}
        WHERE email = ${target}
        RETURNING *
      `;
    }
    const data = firstRow(rows as Record<string, unknown>[]);
    if (!data) return err('Account nahi mila.', 404);

    const duration =
      days > 0
        ? `${days} din ke liye (${formatBanUntil(banUntil as string)} tak)`
        : 'permanently';
    try {
      await sendMail(
        target,
        'Aap ka MABA App Store account ban ho gaya hai',
        `Assalamu alaikum,\n\n` +
          `Aap ka MABA App Store account ${duration} ban kar diya gaya hai.\n\n` +
          `Wajah: ${reason}\n\n` +
          `Ban ke dauran aap login nahi kar sakte aur aap ki apps store mein nahi dikhengi. ` +
          `Agar aap ko lagta hai ke ye ghalat hai to account page se appeal kar sakte hain.\n\n` +
          `— MABA App Store`,
      );
    } catch (e) {
      console.error('[api] ban notice email failed:', e);
    }
    return NextResponse.json({ ok: true, ban_until: banUntil });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

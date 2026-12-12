import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { sendMail } from '@/lib/email';
import { normalizeEmail } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/accounts/[email]/unban — owner only.
 * Sirf banned account ko kholta hai (status='approved', ban fields saaf).
 * Account banned na ho to 409; account mile hi na to 404. Unban hote hi
 * user ko Gmail se bataya jata hai ke account dobara khul gaya hai aur
 * woh login kar sakta hai.
 * Returns { ok: true }.
 * Email fail ho jaye to unban phir bhi ho jata hai (DB state authoritative
 * hai); failure sirf server log mein jata hai.
 */
export async function POST(
  _req: Request,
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
      return err('Apna account unban nahi kar sakte.', 400);
    }

    const sql = getSql();
    const profileRows = await sql`
      SELECT id, status FROM profiles WHERE email = ${target} LIMIT 1
    `;
    const profile = firstRow(profileRows) as { id: string; status: string } | null;
    if (!profile) return err('Account nahi mila.', 404);
    if (profile.status !== 'banned') {
      return err('Account ban nahi hai.', 409);
    }

    const now = new Date().toISOString();
    try {
      // Auto-ban bhi yahin se khulta hai — nishan + ginati dono saaf,
      // taake user ko poori 4 koshishein dobara milen.
      await sql`
        UPDATE profiles
        SET status = 'approved', banned_at = NULL, ban_until = NULL,
            review_note = NULL, auto_banned = false,
            failed_login_count = 0, reviewed_at = ${now}
        WHERE email = ${target} AND status = 'banned'
      `;
    } catch {
      await sql`
        UPDATE profiles
        SET status = 'approved', banned_at = NULL, ban_until = NULL,
            review_note = NULL, reviewed_at = ${now}
        WHERE email = ${target} AND status = 'banned'
      `;
    }
    try {
      await sendMail(
        target,
        'Aap ka MABA App Store account dobara khul gaya hai',
        `Assalamu alaikum,\n\n` +
          `Aap ka MABA App Store account dobara khul gaya hai — ab aap dobara login kar sakte hain.\n\n` +
          `— MABA App Store`,
      );
    } catch (e) {
      console.error('[api] unban notice email failed:', e);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

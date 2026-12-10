import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { normalizeEmail, toSafeProfile } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** POST /api/admin/accounts/[email]/reject { note? } — owner only. Pending/approved account ko rejected karta hai (wajah review_note mein). Rejected account dobara code nahi le sakta. */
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
      return err('Apna account reject nahi kar sakte.', 400);
    }

    const body = (await req.json().catch(() => null)) as { note?: unknown } | null;
    const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 500) : null;

    const sql = getSql();
    const now = new Date().toISOString();
    const rows = await sql`
      UPDATE profiles
      SET status = 'rejected', review_note = ${note}, reviewed_at = ${now}
      WHERE email = ${target} AND status IN ('pending', 'approved')
      RETURNING *
    `;
    const data = firstRow(rows as Record<string, unknown>[]);
    if (!data) return err('Account nahi mila.', 404);
    return NextResponse.json({ ok: true, account: toSafeProfile(data) });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

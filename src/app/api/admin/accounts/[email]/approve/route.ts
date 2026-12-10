import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { normalizeEmail, toSafeProfile } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** POST /api/admin/accounts/[email]/approve — owner only. Pending/rejected account ko approved karta hai; approve hote hi developer login kar ke app submit kar sakta hai. */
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
      return err('Apna account approve nahi kar sakte.', 400);
    }

    const sql = getSql();
    const now = new Date().toISOString();
    const rows = await sql`
      UPDATE profiles
      SET status = 'approved', review_note = NULL, reviewed_at = ${now}
      WHERE email = ${target} AND status IN ('pending', 'rejected')
      RETURNING *
    `;
    const data = firstRow(rows as Record<string, unknown>[]);
    if (!data) return err('Account nahi mila ya pehle se approved hai.', 404);
    return NextResponse.json({ ok: true, account: toSafeProfile(data) });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

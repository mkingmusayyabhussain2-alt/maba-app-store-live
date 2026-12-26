import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import type { AppRow } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/apps/[id]/delete — owner only.
 * App hamesha ke liye delete kar deta hai (Musayyab ka hukum
 * 2026-12-26: "jo chahoon apne admin app se kar sakoon" — band,
 * chalu aur delete sab mere haath mein ho).
 *
 * Agar koi pending update is app ko replace karne wali thi
 * (replaces_id = ye id), us ka replaces_id saaf kar diya jata hai
 * taake wo update akeli fresh app ki tarah review ho sake.
 * Blob files waisi hi rehti hain (orphan) — row delete hote hi app
 * store se har jagah gayab ho jati hai.
 */
export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const { id } = await ctx.params;
    const sql = getSql();
    const found = await sql`
      SELECT * FROM apps WHERE id = ${id} LIMIT 1
    `;
    const row = firstRow(found as AppRow[]);
    if (!row) return err('App nahi mili.', 404);

    await sql.transaction((tx) => [
      tx`UPDATE apps SET replaces_id = NULL WHERE replaces_id = ${id}`,
      tx`DELETE FROM apps WHERE id = ${id}`,
    ]);
    return NextResponse.json({ ok: true, deleted: row.name });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

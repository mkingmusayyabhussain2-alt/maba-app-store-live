import { NextResponse } from 'next/server';
import { getSql, firstRow, toNumber } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { toStringArray, type AppRow } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Neon HTTP driver bigint columns ko string bhi de sakta hai — number mein badlo. */
function normalizeAppRow(row: AppRow): AppRow {
  return {
    ...row,
    apk_size: toNumber(row.apk_size),
    downloads: toNumber(row.downloads) ?? 0,
    screenshots: toStringArray(row.screenshots),
  };
}

/**
 * POST /api/admin/releases/[id]/approve — owner only.
 * - Pehli submission (replaces_id NULL): status='approved' — jaisa pehle tha.
 * - UPDATE row (replaces_id set): aik transaction mein nayi row live hoti
 *   hai (downloads purani row se milte hain), purani live row delete hoti
 *   hai, aur replaces_id saaf ho jata hai. Purani row na mile (pehle hi
 *   delete ho chuki) to nayi row seedha fresh app ki tarah approve hoti hai.
 * - Row pehle se approved ho aur replaces_id abhi bhi set ho (beech mein
 *   transaction adhoora reh gaya ho): dobara approve karne par sirf purani
 *   row delete + replaces_id saaf hota hai — dobara approve karna safe hai.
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
    if (!row) return err('Release nahi mili.', 404);

    // Pehle se approved + replaces_id abhi bhi set — adhoori replacement saaf karo.
    if (row.status === 'approved' && row.replaces_id) {
      await sql.transaction((tx) => [
        tx`DELETE FROM apps WHERE id = ${row.replaces_id}`,
        tx`UPDATE apps SET replaces_id = NULL WHERE id = ${id}`,
      ]);
    } else if (row.status === 'pending' && row.replaces_id) {
      // Update row: purani live app dhoondho.
      const oldRows = await sql`
        SELECT id, downloads FROM apps
        WHERE id = ${row.replaces_id} AND status = 'approved'
        LIMIT 1
      `;
      const old = firstRow(oldRows as { id: string; downloads: number | null }[]);
      if (old) {
        await sql.transaction((tx) => [
          tx`UPDATE apps SET status = 'approved', downloads = ${toNumber(old.downloads) ?? 0} WHERE id = ${id}`,
          tx`DELETE FROM apps WHERE id = ${old.id}`,
          tx`UPDATE apps SET replaces_id = NULL WHERE id = ${id}`,
        ]);
      } else {
        // Purani app nahi rahi — nayi row fresh app ki tarah approve karo.
        await sql`
          UPDATE apps SET status = 'approved', replaces_id = NULL WHERE id = ${id}
        `;
      }
    } else if (row.status === 'pending') {
      await sql`
        UPDATE apps SET status = 'approved' WHERE id = ${id}
      `;
    } else {
      return err('Ye release review mein nahi hai.', 400);
    }

    const rows = await sql`
      SELECT * FROM apps WHERE id = ${id} LIMIT 1
    `;
    const data = firstRow(rows as AppRow[]);
    if (!data) return err('Release nahi mili.', 404);
    return NextResponse.json({ ok: true, app: normalizeAppRow(data) });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

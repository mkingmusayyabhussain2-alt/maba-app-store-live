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
 * POST /api/admin/apps/[id]/disable { reason } — owner only.
 * Sirf LIVE (approved) app band hoti hai: status='disabled',
 * disabled_note=reason. Band app public store se foran gayab ho jati hai
 * (listing/detail/download sab 'approved' mangte hain); developer ko
 * "Meri Apps" mein "Band hai" + wajah dikhti hai. Wapas lane ke liye
 * POST /api/admin/apps/[id]/enable.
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

    const { id } = await ctx.params;
    const body = (await req.json().catch(() => null)) as { reason?: unknown } | null;
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (!reason || reason.length > 500) {
      return err('Band karne ki wajah likhen.', 400);
    }

    const sql = getSql();
    const found = await sql`
      SELECT * FROM apps WHERE id = ${id} LIMIT 1
    `;
    const row = firstRow(found as AppRow[]);
    if (!row) return err('App nahi mili.', 404);
    if (row.status !== 'approved') {
      return err('Sirf live app ko band kiya ja sakta hai.', 400);
    }

    const rows = await sql`
      UPDATE apps
      SET status = 'disabled', disabled_note = ${reason}
      WHERE id = ${id}
      RETURNING *
    `;
    const data = firstRow(rows as AppRow[]);
    if (!data) return err('App nahi mili.', 404);
    return NextResponse.json({ ok: true, app: normalizeAppRow(data) });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

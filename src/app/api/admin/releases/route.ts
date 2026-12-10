import { NextResponse } from 'next/server';
import { getSql, toNumber } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import type { AppRow } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Neon HTTP driver bigint columns ko string bhi de sakta hai — number mein badlo. */
function normalizeAppRow(row: AppRow): AppRow {
  return {
    ...row,
    apk_size: toNumber(row.apk_size),
    downloads: toNumber(row.downloads) ?? 0,
  };
}

/**
 * GET /api/admin/releases — owner only (session email === OWNER_EMAIL).
 * Returns ALL releases (pending / approved / rejected), newest first.
 * Includes proof contact details — this route is owner-only, never public.
 */
export async function GET() {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const sql = getSql();
    const rows = await sql`
      SELECT * FROM apps
      ORDER BY created_at DESC
      LIMIT 200
    `;
    return NextResponse.json({
      releases: (rows as AppRow[]).map(normalizeAppRow),
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

import { NextResponse } from 'next/server';
import { getSql, toNumber } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { toStringArray, type AppRow } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Neon HTTP driver bigint columns ko string bhi de sakta hai — number mein badlo. */
function normalizeAppRow(
  row: AppRow & { replaces_name: string | null; replaces_version: string | null },
): AppRow & { replaces_name: string | null; replaces_version: string | null } {
  return {
    ...row,
    apk_size: toNumber(row.apk_size),
    downloads: toNumber(row.downloads) ?? 0,
    screenshots: toStringArray(row.screenshots),
  };
}

/**
 * GET /api/admin/releases — owner only (session email === OWNER_EMAIL).
 * Returns ALL releases (pending / approved / rejected), newest first.
 * Includes proof contact details — this route is owner-only, never public.
 * Update rows (replaces_id) ke saath purani live app ka naam/version bhi
 * aata hai taake owner ko samajh aaye ye kis app ki update hai.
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
      SELECT a.*, o.name AS replaces_name, o.version AS replaces_version
      FROM apps a
      LEFT JOIN apps o ON o.id = a.replaces_id
      ORDER BY a.created_at DESC
      LIMIT 200
    `;
    return NextResponse.json({
      releases: (
        rows as (AppRow & {
          replaces_name: string | null;
          replaces_version: string | null;
        })[]
      ).map(normalizeAppRow),
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

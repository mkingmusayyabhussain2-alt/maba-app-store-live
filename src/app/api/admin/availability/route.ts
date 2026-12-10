import { NextResponse } from 'next/server';
import { getSql, toNumber } from '@/lib/db';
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
 * GET /api/admin/availability — owner only.
 * Band ki hui cheezon ki aik jhalak: disabled submitted apps (newest
 * first, zyada se zyada 200) + blocked F-Droid packages (newest first).
 * Returns { disabled: AppRow[], blocked: { package, reason, blocked_by, blocked_at }[] }.
 */
export async function GET() {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const sql = getSql();
    const disabledRows = await sql`
      SELECT * FROM apps
      WHERE status = 'disabled'
      ORDER BY created_at DESC
      LIMIT 200
    `;
    const blockedRows = await sql`
      SELECT package, reason, blocked_by, blocked_at
      FROM blocked_packages
      ORDER BY blocked_at DESC
    `;
    return NextResponse.json({
      disabled: (disabledRows as AppRow[]).map(normalizeAppRow),
      blocked: blockedRows,
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

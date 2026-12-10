import { NextResponse } from 'next/server';
import { getSql, toNumber } from '@/lib/db';
import { getSessionEmail, denyIfBanned } from '@/lib/auth';
import { toStringArray, type AppRow } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** GET /api/apps/mine — session required. Caller ki APNI apps, sab statuses (pending/approved/rejected/disabled), newest first. Dusre developers ki apps kabhi nahi aati, aur proof contact details bhi nahi. */
export async function GET() {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    const banMsg = await denyIfBanned(email);
    if (banMsg) return err(banMsg, 403);

    const sql = getSql();
    const rows = await sql`
      SELECT a.*, o.name AS replaces_name, o.version AS replaces_version
      FROM apps a
      LEFT JOIN apps o ON o.id = a.replaces_id
      WHERE a.submitter_email = ${email}
      ORDER BY a.created_at DESC
      LIMIT 200
    `;
    const apps = (rows as (AppRow & { replaces_name: string | null; replaces_version: string | null })[]).map(
      (r) => ({
        id: r.id,
        name: r.name,
        developer: r.developer,
        version: r.version,
        category: r.category,
        description: r.description,
        icon_url: r.icon_url,
        screenshots: toStringArray(r.screenshots),
        apk_size: toNumber(r.apk_size),
        downloads: toNumber(r.downloads) ?? 0,
        status: r.status,
        rejection_note: r.rejection_note,
        disabled_note: r.disabled_note,
        package_name: r.package_name,
        replaces_id: r.replaces_id,
        replaces_name: r.replaces_name ?? null,
        replaces_version: r.replaces_version ?? null,
        created_at: r.created_at,
      }),
    );
    return NextResponse.json({ apps });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

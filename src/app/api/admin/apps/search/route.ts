import { NextResponse } from 'next/server';
import { getSql, toNumber } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { getFdroidApps, searchFdroidApps } from '@/lib/fdroid';
import { toStringArray } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/apps/search?q=<text> — owner only.
 * Owner ko app dhoondhne ke liye (disable / block / country set karne
 * se pehle): submitted apps + F-Droid catalog, dono aik jawab mein.
 * - submitted: naam/developer/package_name mein ILIKE, newest first,
 *   zyada se zyada 20.
 * - fdroid: naam/package/summary mein case-insensitive match, zyada se
 *   zyada 20 — har app ke saath blocked? + block_reason + countries.
 *   Block/countries dono tables se aik aik query mein aate hain (per-app
 *   query nahi).
 * Returns { submitted, fdroid }. Khaali q par dono khaali lists.
 */
export async function GET(req: Request) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 100);
    if (!q) return NextResponse.json({ submitted: [], fdroid: [] });

    // ILIKE pattern ke liye % / \ / , hata do taake search term kabhi
    // pattern se bahar na nikle (jaisa /api/apps karta hai).
    const safe = q.replace(/[%\\,]/g, '');
    if (!safe) return NextResponse.json({ submitted: [], fdroid: [] });
    const pattern = `%${safe}%`;

    const sql = getSql();
    const submittedRows = (await sql.query(
      `SELECT id, name, developer, version, category, status, package_name,
              disabled_note, downloads, created_at
       FROM apps
       WHERE name ILIKE $1 OR developer ILIKE $1 OR package_name ILIKE $1
       ORDER BY created_at DESC LIMIT 20`,
      [pattern],
    )) as {
      id: string;
      name: string;
      developer: string | null;
      version: string | null;
      category: string | null;
      status: string;
      package_name: string | null;
      disabled_note: string | null;
      downloads: number | null;
      created_at: string;
    }[];
    const submitted = submittedRows.map((r) => ({
      ...r,
      downloads: toNumber(r.downloads) ?? 0,
    }));

    const { apps } = await getFdroidApps();
    const matched = searchFdroidApps(apps, q).slice(0, 20);
    const blockedRows = await sql`
      SELECT package, reason FROM blocked_packages
    `;
    const blockedMap = new Map(
      (blockedRows as { package: string; reason: string }[]).map((r) => [
        r.package,
        r.reason,
      ]),
    );
    const countryRows = await sql`
      SELECT package, allowed_countries FROM app_countries
    `;
    const countryMap = new Map(
      (countryRows as { package: string; allowed_countries: unknown }[]).map(
        (r) => [r.package, toStringArray(r.allowed_countries)],
      ),
    );
    const fdroid = matched.map((a) => ({
      package: a.package,
      name: a.name,
      summary: a.summary,
      version: a.version,
      size: a.size,
      apk: a.apk,
      blocked: blockedMap.has(a.package),
      block_reason: blockedMap.get(a.package) ?? null,
      countries: countryMap.get(a.package) ?? [],
    }));

    return NextResponse.json({ submitted, fdroid });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

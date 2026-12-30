import { NextResponse } from 'next/server';
import { getSql, toNumber } from '@/lib/db';
import { excludeBannedSubmitters } from '@/lib/auth';
import {
  availabilityKeyForApp,
  getAllCountryAllowLists,
  getVisitorCountry,
  isAllowedByAllowLists,
} from '@/lib/availability';
import { toPublicApp, type AppRow } from '@/lib/types';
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
 * GET /api/apps?search=&category=
 * Public store listing — only APPROVED apps, newest first (the "Nayi apps"
 * list). The UI sorts by downloads client-side for "Sab se zyada download".
 * Proof/submitter contact details are never included in public responses.
 * Apps whose submitter is ACTIVELY banned are hidden (unblocking brings
 * them back automatically; an expired ban is lifted when this runs).
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const search = (searchParams.get('search') || '').trim().slice(0, 100);
    const category = (searchParams.get('category') || '').trim().slice(0, 100);

    const sql = getSql();

    // Filters dynamic hain, is liye query sql.query(text, params) se banti
    // hai — har value $1, $2… placeholder se parameterized hai, kabhi
    // string-concatenated SQL nahi.
    const params: unknown[] = ['approved'];
    let text = 'SELECT id, name, developer, version, category, description, icon_url, apk_url, apk_size, downloads, status, package_name, screenshots, created_at, submitter_email FROM apps WHERE status = $1';
    let idx = 2;

    if (category) {
      text += ` AND category = $${idx}`;
      params.push(category);
      idx += 1;
    }
    if (search) {
      // ILIKE pattern ke liye % / \ / , hata do taake search term kabhi
      // pattern se bahar na nikle.
      const safe = search.replace(/[%\\,]/g, '');
      if (safe) {
        const pattern = `%${safe}%`;
        text += ` AND (name ILIKE $${idx} OR developer ILIKE $${idx + 1} OR description ILIKE $${idx + 2})`;
        params.push(pattern, pattern, pattern);
        idx += 3;
      }
    }

    text += ' ORDER BY created_at DESC LIMIT 100';
    const rows = (await sql.query(text, params)) as AppRow[];
    const visible = await excludeBannedSubmitters(rows.map(normalizeAppRow));
    // Country allow-list: visitor ke mulk mein na chalne wali apps bhi
    // gayab (allow-lists aik hi query mein; mulk maloom na ho to sab dikhen).
    const country = getVisitorCountry(req);
    let allowed = visible;
    if (country) {
      const allowLists = await getAllCountryAllowLists();
      allowed = visible.filter((row) =>
        isAllowedByAllowLists(allowLists, availabilityKeyForApp(row), country),
      );
    }
    const apps = allowed.map(toPublicApp);
    // CDN cache 15 minute: nayi approved app (release) jaldi nazar aaye,
    // phir bhi har visitor par Neon query nahi chalti. force-dynamic
    // Cache-Control se s-maxage hata deta tha, is liye Vercel-CDN wala
    // header alag se hai (edge parh kar hata deta hai).
    return NextResponse.json({ apps }, { headers: {
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
      'Vercel-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      'CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    } });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

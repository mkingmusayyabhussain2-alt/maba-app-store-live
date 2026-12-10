import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { getCountryAllowList } from '@/lib/availability';
import { normalizeCountryCodes } from '@/lib/countries';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/countries?package=<key> — owner only.
 * Ek key (F-Droid package ya submitted app ki package_name/id) ki
 * allowed countries. [] = koi pabandi nahi (row nahi ya list khaali).
 * Returns { package, countries: string[] }.
 *
 * POST /api/admin/countries { package, countries } — owner only.
 * Allow-list set karo (ISO alpha-2 codes, normalizeCountryCodes se
 * validate). Khaali list [] = row delete (har mulk mein available).
 * Returns { ok: true, package, countries }.
 */
export async function GET(req: Request) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const pkg = (new URL(req.url).searchParams.get('package') ?? '').trim();
    if (!pkg) return err('Package name likhen.', 400);
    const countries = await getCountryAllowList(pkg);
    return NextResponse.json({ package: pkg, countries: countries ?? [] });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

export async function POST(req: Request) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const body = (await req.json().catch(() => null)) as {
      package?: unknown;
      countries?: unknown;
    } | null;
    const pkg = typeof body?.package === 'string' ? body.package.trim() : '';
    if (!pkg || pkg.length > 200) {
      return err('Package name theek nahi hai (masalan com.example.app).', 400);
    }
    const countries = normalizeCountryCodes(body?.countries);
    if (countries === null) {
      return err('Country codes theek nahi hain.', 400);
    }

    const sql = getSql();
    if (countries.length === 0) {
      await sql`
        DELETE FROM app_countries WHERE package = ${pkg}
      `;
    } else {
      await sql`
        INSERT INTO app_countries (package, allowed_countries, updated_at)
        VALUES (${pkg}, ${JSON.stringify(countries)}::jsonb, now())
        ON CONFLICT (package) DO UPDATE
        SET allowed_countries = EXCLUDED.allowed_countries,
            updated_at = now()
      `;
    }
    return NextResponse.json({ ok: true, package: pkg, countries });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

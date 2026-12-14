import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { getVisitorCountry } from '@/lib/availability';
import { cleanDeviceId } from '@/lib/device';
import { err } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/track-download — public, fire-and-forget hisaab ping.
 *
 * Body: { source: 'download-site' | 'store-install', package?: string,
 *         deviceId?: string }
 * - download-site: download wali website se store APK ka button daba.
 * - store-install: store ke andar kisi app ka download mukammal hua.
 * - deviceId (optional): store ke andar ka anonymous device UUID,
 *   taake download active device se jud sake. Na ho/ghalat ho to NULL.
 *
 * Sirf ginati hai: source + package + mulk (x-vercel-ip-country).
 * Koi IP ya personal data store NAHI hota.
 *
 * Ye endpoint kabhi download nahi rokta: insert fail ho jaye (maslan
 * migration abhi nahi chali) to bhi { ok: true } wapas jata hai.
 *
 * CORS: download site alag origin hai, is liye usi aik origin ko
 * ijazat hai. Store ke andar se same-origin ping aata hai, use CORS
 * ki zaroorat nahi. Kisi aur origin se ping aaye to chup chaap
 * ignore (spam se hisaab kharab na ho).
 */

const ALLOWED_SOURCES = new Set(['download-site', 'store-install']);
const ALLOWED_ORIGINS = new Set([
  'https://maba-app-store-download.vercel.app',
  'https://mabadownload.rf.gd',
  'https://maba-app-store-live.vercel.app',
]);
const PACKAGE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin');
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(req) });
}

export async function POST(req: Request) {
  const headers = corsHeaders(req);
  const ok = () => NextResponse.json({ ok: true }, { headers });

  // Ajnabi origin se ping: jawab ok, lekin hisaab mein nahi likhte.
  const origin = req.headers.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) return ok();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err('Ghalat data bheja gaya.', 400);
  }
  if (!body || typeof body !== 'object') {
    return err('Ghalat data bheja gaya.', 400);
  }

  const { source, package: rawPackage, deviceId: rawDeviceId } = body as {
    source?: unknown;
    package?: unknown;
    deviceId?: unknown;
  };
  if (typeof source !== 'string' || !ALLOWED_SOURCES.has(source)) {
    return err('Ghalat source bheja gaya.', 400);
  }

  // Package sirf store-install ke liye maani rakhta hai; saaf aur
  // chhota ho to rakho, warna NULL (ping phir bhi gin lo).
  let pkg: string | null = null;
  if (source === 'store-install' && typeof rawPackage === 'string') {
    const trimmed = rawPackage.trim();
    if (trimmed.length > 0 && trimmed.length <= 200 && PACKAGE_RE.test(trimmed)) {
      pkg = trimmed;
    }
  }

  const deviceId = cleanDeviceId(rawDeviceId);

  try {
    const sql = getSql();
    try {
      await sql`
        INSERT INTO download_events (source, package, country, device_id)
        VALUES (${source}, ${pkg}, ${getVisitorCountry(req)}, ${deviceId})
      `;
    } catch (e) {
      // Migration 0009 abhi na chali ho (device_id column nahi) to
      // purane tareeqe se likh do — hisaab kabhi na ruke.
      console.error('[api] track-download device insert fail, fallback:', e);
      await sql`
        INSERT INTO download_events (source, package, country)
        VALUES (${source}, ${pkg}, ${getVisitorCountry(req)})
      `;
    }
  } catch (e) {
    // Hisaab fail ho to bhi download nahi rukna chahiye.
    console.error('[api] track-download insert fail:', e);
  }
  return ok();
}

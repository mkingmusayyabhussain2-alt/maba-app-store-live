import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { getVisitorCountry } from '@/lib/availability';
import { cleanDeviceId } from '@/lib/device';

export const dynamic = 'force-dynamic';

/**
 * POST /api/track-active — public, fire-and-forget active ping.
 *
 * Body: { deviceId: string (UUID), platform: 'apk' | 'browser' }
 * Store khulne par session mein aik dafa aata hai taake owner ko
 * pata chale kitne log app par active hain.
 *
 * Sirf ginati hai: anonymous device id + platform + mulk
 * (x-vercel-ip-country). Koi IP, naam ya personal data store
 * NAHI hota.
 *
 * Ye endpoint kabhi client ko error nahi deta: ghalat data ho ya
 * table abhi na bani ho (migration 0009 pending), jawab hamesha
 * { ok: true } hai aur store wese hi chalta rehta hai.
 */

const ALLOWED_PLATFORMS = new Set(['apk', 'browser']);

export async function POST(req: Request) {
  const ok = () => NextResponse.json({ ok: true });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return ok();
  }
  if (!body || typeof body !== 'object') return ok();

  const { deviceId: rawDeviceId, platform } = body as {
    deviceId?: unknown;
    platform?: unknown;
  };

  const deviceId = cleanDeviceId(rawDeviceId);
  if (!deviceId) return ok();
  if (typeof platform !== 'string' || !ALLOWED_PLATFORMS.has(platform)) {
    return ok();
  }

  try {
    const sql = getSql();
    await sql`
      INSERT INTO active_events (device_id, platform, country)
      VALUES (${deviceId}, ${platform}, ${getVisitorCountry(req)})
    `;
  } catch (e) {
    // Migration abhi na chali ho to bhi store nahi rukna chahiye.
    console.error('[api] track-active insert fail:', e);
  }
  return ok();
}

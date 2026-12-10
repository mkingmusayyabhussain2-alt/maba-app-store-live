import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { getSql } from '@/lib/db';
import { createSession, getClientIp, setSessionCookie } from '@/lib/auth';
import {
  checkPasswordLoginAllowed,
  clearPasswordLoginAttempts,
  recordFailedPasswordLogin,
  PASSWORD_LOCK_MINUTES,
} from '@/lib/rate';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const WRONG_CODE = 'Secret code ghalat hai.';

/**
 * POST /api/auth/admin-code { code } — admin app ka EKLAUTA entry gate.
 *
 * Secret code sirf owner ko pata hai; value kahin code mein nahi likhi —
 * server `ADMIN_SECRET_CODE` env var se parhta hai. Sahi code par owner
 * (OWNER_EMAIL) ka session banta hai, bilkul login-password jaisa
 * (`maba_session` cookie, 30 din) — us ke baad admin routes owner check
 * se guzarte hain.
 * - Ghalat code par hamesha ek jaisa generic 401 — koi leak nahi.
 * - Rate limit: ek IP par 15 minute mein max 5 ghalat koshishen (login
 *   attempts wali table reuse, key `admin-code:ip:<address>`) — phir 429.
 * - Code ka mawazna timing-safe hai (crypto.timingSafeEqual); lambai
 *   mukhtalif ho to bhi seedha mismatch, koi exception nahi.
 * - Env var ya OWNER_EMAIL na ho to 500 — setting mukammal nahi.
 */
export async function POST(req: Request) {
  try {
    const secret = (process.env.ADMIN_SECRET_CODE || '').trim();
    const owner = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
    if (!secret || !owner) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }

    const body = (await req.json().catch(() => null)) as {
      code?: unknown;
    } | null;
    const code = typeof body?.code === 'string' ? body.code : '';
    if (!code) return err(WRONG_CODE, 401);

    const sql = getSql();
    const ipKey = `admin-code:ip:${getClientIp(req)}`;
    if (!(await checkPasswordLoginAllowed(sql, ipKey))) {
      return err(
        `Bohat zyada ghalat koshishen ho gayin. ${PASSWORD_LOCK_MINUTES} minute baad dobara try karo.`,
        429,
      );
    }

    const typed = Buffer.from(code, 'utf8');
    const expected = Buffer.from(secret, 'utf8');
    const match =
      typed.length === expected.length &&
      timingSafeEqual(typed, expected);
    if (!match) {
      await recordFailedPasswordLogin(sql, ipKey);
      return err(WRONG_CODE, 401);
    }

    await clearPasswordLoginAttempts(sql, ipKey);
    const token = await createSession(owner);
    const res = NextResponse.json({ ok: true, status: 'approved' });
    setSessionCookie(res, token);
    return res;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

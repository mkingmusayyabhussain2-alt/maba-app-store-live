import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import {
  denyIfBanned,
  getClientIp,
  getProfileByUsername,
  createSession,
  setSessionCookie,
  verifyPassword,
} from '@/lib/auth';
import {
  checkUserLoginLock,
  clearPasswordLoginAttempts,
  recordFailedUserLogin,
} from '@/lib/rate';
import { normalizeUsername, toSafeProfile } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const WRONG_CREDENTIALS = 'Username ya password ghalat hai.';

/**
 * POST /api/auth/login-password { login, password }
 * Login SIRF unique username + password se (owner ka hukum).
 * Email se login band hai, OTP se login band hai.
 * - Ghalat credentials par hamesha ek jaisa generic 401 (code:
 *   'wrong_credentials') — username hai ya nahi, ye nahi bataya jata.
 * - 5 ghalat koshishon par 5 minute ki lock (username aur IP dono par),
 *   429 code 'login_locked' + retry_after_seconds.
 * - Ban/pending/rejected ka jawab sirf SAHI password ke baad milta hai,
 *   taake koi aur account ki halat guess na kar sake.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as {
      login?: unknown;
      password?: unknown;
      username?: unknown;
    } | null;
    const rawLogin =
      typeof body?.username === 'string'
        ? body.username.trim()
        : typeof body?.login === 'string'
          ? body.login.trim()
          : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    // Email login band hai — '@' wala login kabhi match nahi karega.
    if (!rawLogin || rawLogin.length > 100 || rawLogin.includes('@') || !password) {
      return err(WRONG_CREDENTIALS, 401, { code: 'wrong_credentials' });
    }
    const username = normalizeUsername(rawLogin);

    const sql = getSql();
    const userKey = `user:${username}`;
    const ipKey = `ip:${getClientIp(req)}`;
    const [userLock, ipLock] = await Promise.all([
      checkUserLoginLock(sql, userKey),
      checkUserLoginLock(sql, ipKey),
    ]);
    const retryAfter = Math.max(userLock.retryAfterSeconds, ipLock.retryAfterSeconds);
    if (!userLock.allowed || !ipLock.allowed) {
      const minutes = Math.max(1, Math.ceil(retryAfter / 60));
      return err(
        `Bohat zyada ghalat koshishen ho gayin. ${minutes} minute baad dobara try karo.`,
        429,
        { code: 'login_locked', retry_after_seconds: retryAfter },
      );
    }

    const recordFailure = async () => {
      await Promise.all([
        recordFailedUserLogin(sql, userKey),
        recordFailedUserLogin(sql, ipKey),
      ]);
    };

    const profile = await getProfileByUsername(username);
    if (!profile || !profile.password_hash || profile.retired_at) {
      await recordFailure();
      return err(WRONG_CREDENTIALS, 401, { code: 'wrong_credentials' });
    }

    const match = await verifyPassword(password, profile.password_hash);
    if (!match) {
      await recordFailure();
      return err(WRONG_CREDENTIALS, 401, { code: 'wrong_credentials' });
    }

    // Password sahi hai — ab account ki halat batayi ja sakti hai.
    if (profile.status === 'banned') {
      const banMsg = await denyIfBanned(profile.email);
      if (banMsg) {
        return NextResponse.json(
          {
            error: banMsg,
            banned: true,
            ban_until: profile.ban_until,
            review_note: profile.review_note,
            email: profile.email,
          },
          { status: 403 },
        );
      }
    }
    if (profile.status === 'rejected') {
      return err('Aap ka account reject kar diya gaya hai. Dobara account nahi ban sakta.', 403);
    }
    if (profile.status === 'pending') {
      return err('Aap ka account abhi review mein hai. Approve hone ke baad login kar sakenge.', 403);
    }

    await clearPasswordLoginAttempts(sql, userKey);
    const token = await createSession(profile.email);
    const rows = await sql`
      SELECT * FROM profiles WHERE email = ${profile.email} LIMIT 1
    `;
    const data = firstRow(rows);
    const res = NextResponse.json({
      ok: true,
      account: toSafeProfile(data as Record<string, unknown> | null),
    });
    setSessionCookie(res, token);
    return res;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

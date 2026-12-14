import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import {
  AUTO_BAN_REASON,
  MAX_WRONG_PASSWORDS,
  autoBanAccount,
  denyIfBanned,
  getClientIp,
  getProfileByUsername,
  createSession,
  isOwnerEmail,
  recordWrongPassword,
  resetWrongPasswords,
  setSessionCookie,
  verifyPassword,
} from '@/lib/auth';
import {
  checkUserLoginLock,
  clearPasswordLoginAttempts,
  recordFailedUserLogin,
} from '@/lib/rate';
import { sendMail } from '@/lib/email';
import { normalizeUsername, toSafeProfile } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const WRONG_CREDENTIALS = 'Username ya password ghalat hai.';

/**
 * POST /api/auth/login-password { login, password }
 * Login SIRF unique username + password se (owner ka hukum).
 * Email se login band hai, OTP se login band hai.
 *
 * Auto-ban (owner ka naya rule): approved account par 4 dafa lagataar
 * ghalat password lage to account khud band ho jata hai — muddat nahi,
 * sirf owner admin app se khole ya appeal approve kare to login hoga.
 * Har ghalat koshish par jawab mein attempts_left aata hai taake user
 * ko pata ho kitni koshishein baqi hain. Sahi password ginati 0 kar
 * deta hai. Owner ka apna account auto-ban se bahar hai (warna koi
 * aur 4 ghalat koshishon se owner ko hi band kar deta, aur admin app
 * se apna account khul bhi nahi sakta tha).
 *
 * IP par purani 5 koshish / 5 minute lock abuse guard ke tor par rehti
 * hai. Ban/pending/rejected ka jawab sirf SAHI password ke baad milta
 * hai (auto-ban wala jawab is se alag hai — wahan band hona hi khabar
 * hai, saath appeal ka rasta milta hai).
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as {
      login?: unknown;
      password?: unknown;
      username?: unknown;
    } | null;
    const rawLogin0 =
      typeof body?.username === 'string'
        ? body.username.trim()
        : typeof body?.login === 'string'
          ? body.login.trim()
          : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    // Email login band hai — '@' wala login kabhi match nahi karega.
    const rawLogin = rawLogin0.replace(/@maba\.id$/i, '');
    if (!rawLogin || rawLogin.length > 100 || rawLogin.includes('@') || !password) {
      return err(WRONG_CREDENTIALS, 401, { code: 'wrong_credentials' });
    }
    const username = normalizeUsername(rawLogin);

    const sql = getSql();
    const userKey = `user:${username}`;
    const ipKey = `ip:${getClientIp(req)}`;
    const ipLock = await checkUserLoginLock(sql, ipKey);
    if (!ipLock.allowed) {
      const minutes = Math.max(1, Math.ceil(ipLock.retryAfterSeconds / 60));
      return err(
        `Bohat zyada ghalat koshishen ho gayin. ${minutes} minute baad dobara try karo.`,
        429,
        { code: 'login_locked', retry_after_seconds: ipLock.retryAfterSeconds },
      );
    }

    const profile = await getProfileByUsername(username);
    if (!profile || !profile.password_hash || profile.retired_at) {
      await recordFailedUserLogin(sql, ipKey);
      return err(WRONG_CREDENTIALS, 401, { code: 'wrong_credentials' });
    }

    const match = await verifyPassword(password, profile.password_hash);
    if (!match) {
      await recordFailedUserLogin(sql, ipKey);
      // Ginati sirf approved account par — pending/rejected/banned par
      // auto-ban ka sawal hi nahi, aur owner hamesha bahar hai.
      if (profile.status === 'approved' && !isOwnerEmail(profile.email)) {
        const count = await recordWrongPassword(profile.email);
        if (count !== null && count >= MAX_WRONG_PASSWORDS) {
          const banned = await autoBanAccount(profile.email);
          if (banned) {
            try {
              await sendMail(
                profile.email,
                'Aap ka MABA App Store account band ho gaya hai',
                `Assalamu alaikum,\n\n` +
                  `Aap ke MABA App Store account par ${MAX_WRONG_PASSWORDS} dafa ghalat password lagaya gaya, ` +
                  `is liye account khud-ba-khud band ho gaya hai.\n\n` +
                  `Ab login tabhi hoga jab owner admin app se account kholega. ` +
                  `Agar ye koshishein aap ne nahi ki theen, ya password bhool gaye hain, ` +
                  `to account page se appeal bhej sakte hain — owner ko pata chal jayega.\n\n` +
                  `— MABA App Store`,
              );
            } catch (e) {
              console.error('[api] auto-ban notice email failed:', e);
            }
            return NextResponse.json(
              {
                error:
                  '4 dafa ghalat password lagne par account band ho gaya hai. ' +
                  'Ab login tabhi hoga jab owner account kholega — neeche appeal bhej sakte ho.',
                code: 'auto_banned',
                banned: true,
                auto_banned: true,
                ban_until: null,
                review_note: AUTO_BAN_REASON,
                email: profile.email,
                attempts_left: 0,
              },
              { status: 403 },
            );
          }
        }
        if (count !== null) {
          return err(WRONG_CREDENTIALS, 401, {
            code: 'wrong_credentials',
            attempts_left: Math.max(0, MAX_WRONG_PASSWORDS - count),
          });
        }
      }
      return err(WRONG_CREDENTIALS, 401, { code: 'wrong_credentials' });
    }

    // Password sahi hai — ginati saaf, ab account ki halat batayi ja
    // sakti hai.
    await resetWrongPasswords(profile.email);
    if (profile.status === 'banned') {
      const banMsg = await denyIfBanned(profile.email);
      if (banMsg) {
        return NextResponse.json(
          {
            error: banMsg,
            banned: true,
            auto_banned: profile.auto_banned,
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

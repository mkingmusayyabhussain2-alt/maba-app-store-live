import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { getSql, firstRow, isUniqueViolation } from '@/lib/db';
import {
  denyIfBanned,
  getProfileByLogin,
  hashPassword,
  resetWrongPasswords,
} from '@/lib/auth';
import { checkUsernamePassword } from '@/lib/credentials';
import { clearPasswordLoginAttempts, hashCode, MAX_CODE_ATTEMPTS } from '@/lib/rate';
import { isValidEmail, isValidPassword, normalizeEmail } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/reset-password { email, code, new_password, username? }
 * Forgot-password step 2: OTP verify kar ke naya password set karta hai.
 * Session NAHI milta — login phir username + naye password se hota hai.
 * - Account par username set na ho to username bhi lazmi hai (400 code
 *   'username_required', OTP consume nahi hota) — warna password set
 *   ho kar bhi login mumkin na hota.
 * - Password kam se kam 8 characters. 5 ghalat OTP koshishon par code lock.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as {
      email?: unknown;
      code?: unknown;
      new_password?: unknown;
      username?: unknown;
    } | null;
    const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : '';
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    const newPassword = typeof body?.new_password === 'string' ? body.new_password : '';
    const rawUsername = typeof body?.username === 'string' ? body.username.trim() : '';
    if (!email || !isValidEmail(email) || !/^\d{6}$/.test(code)) {
      return err('Sahi email aur 6-digit code likhen.', 400);
    }
    if (!isValidPassword(newPassword)) {
      return err('Naya password kam se kam 8 characters ka ho.', 400, {
        code: 'password_too_short',
      });
    }

    const banMsg = await denyIfBanned(email);
    if (banMsg) return err(banMsg, 403);

    const profile = await getProfileByLogin(email);
    if (!profile || profile.retired_at) {
      return err('Code ghalat ya khatam ho gaya hai. Naya code mangwayen.', 400);
    }

    // Username set nahi to pehle username check karo — OTP consume
    // kiye baghair, taake user wahi code dobara use kar sake.
    let newUsername: string | null = null;
    if (!profile.username) {
      if (!rawUsername) {
        return err(
          'Tumhare account par abhi username set nahi hai. Naya password ke saath apna unique username bhi chuno.',
          400,
          { code: 'username_required' },
        );
      }
      const check = await checkUsernamePassword(rawUsername, newPassword, email);
      if (!check.ok) return err(check.error, check.status, { code: check.code });
      newUsername = check.username;
    }

    const sql = getSql();
    const rows = await sql`
      SELECT id, code_hash, attempts, expires_at FROM verification_codes
      WHERE email = ${email} AND expires_at > ${new Date().toISOString()}
      ORDER BY created_at DESC LIMIT 1
    `;
    const data = firstRow(rows);
    if (!data) {
      return err('Code ghalat ya khatam ho gaya hai. Naya code mangwayen.', 400);
    }
    const row = data as { id: string; code_hash: string; attempts: number; expires_at: string };
    if (Number(row.attempts) >= MAX_CODE_ATTEMPTS) {
      return err('Is code ki koshishen khatam ho gayin. Naya code mangwayen.', 400);
    }

    const expected = Buffer.from(row.code_hash, 'utf8');
    const actual = Buffer.from(hashCode(code), 'utf8');
    const match =
      expected.length === actual.length && timingSafeEqual(expected, actual);
    if (!match) {
      await sql`
        UPDATE verification_codes
        SET attempts = ${Number(row.attempts) + 1}
        WHERE id = ${row.id}
      `;
      return err('Code ghalat hai. Dobara likhen.', 400);
    }

    await sql`DELETE FROM verification_codes WHERE email = ${email}`;
    const passwordHash = await hashPassword(newPassword);
    try {
      if (newUsername) {
        await sql`
          UPDATE profiles
          SET password_hash = ${passwordHash}, username = ${newUsername}
          WHERE email = ${email}
        `;
      } else {
        await sql`
          UPDATE profiles SET password_hash = ${passwordHash}
          WHERE email = ${email}
        `;
      }
    } catch (e) {
      if (isUniqueViolation(e)) {
        return err('Ye username pehle se liya gaya hai. Koi aur chuno.', 409, {
          code: 'username_taken',
        });
      }
      throw e;
    }

    // Naya password set ho gaya — ghalat koshishon ki ginati saaf
    // (ban phir bhi barkarar rehta hai, wo sirf owner kholta hai).
    await resetWrongPasswords(email);
    const usernameForLock = newUsername ?? profile.username;
    await Promise.all([
      clearPasswordLoginAttempts(sql, `user:${email}`),
      ...(usernameForLock
        ? [clearPasswordLoginAttempts(sql, `user:${usernameForLock}`)]
        : []),
    ]);
    return NextResponse.json({ ok: true, username: usernameForLock });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

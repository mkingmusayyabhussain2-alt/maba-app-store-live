import { NextResponse } from 'next/server';
import { getSql, firstRow, isUniqueViolation } from '@/lib/db';
import {
  denyIfBanned,
  getSessionEmail,
  hashPassword,
  isAccountApproved,
} from '@/lib/auth';
import { clearPasswordLoginAttempts } from '@/lib/rate';
import { normalizeUsername } from '@/lib/types';
import { checkUsernamePassword } from '@/lib/credentials';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/set-credentials { username, password } — session required.
 * Profile banne ke baad ka step: user apna username + password set karta
 * hai, phir login sirf username + password se hota hai (OTP/email
 * login band hai).
 * - Username: 3-20 chars, letters/numbers/underscore/dot, reserved naam band, unique
 *   (case-insensitive). Ek dafa set ho jaye to badla nahi ja sakta —
 *   password badalne ke liye "Password bhool gaye" (forgot-password) hai.
 * - Password: kam se kam 8 characters. Sirf bcrypt hash store hota hai.
 * - Password ko session rehte hue dobara bhi set kiya ja sakta hai (change).
 * Returns { ok: true, username } — hash kabhi response mein nahi aata.
 */
export async function POST(req: Request) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    const banMsg = await denyIfBanned(email);
    if (banMsg) return err(banMsg, 403);
    if (!(await isAccountApproved(email))) {
      return err('Aap ka account abhi review mein hai. Approve hone ke baad username/password set kar sakenge.', 403);
    }

    const body = (await req.json().catch(() => null)) as {
      username?: unknown;
      password?: unknown;
    } | null;
    const rawUsername = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const check = await checkUsernamePassword(rawUsername, password, email);
    if (!check.ok) return err(check.error, check.status, { code: check.code });
    const username = check.username;

    const sql = getSql();
    const existingRows = await sql`
      SELECT username FROM profiles WHERE email = ${email} LIMIT 1
    `;
    const existing = firstRow(existingRows);
    if (!existing) return err('Account nahi mila.', 404);
    const currentUsername = (existing as { username: string | null }).username;
    if (currentUsername && currentUsername !== username) {
      return err('Username pehle se set hai — badla nahi ja sakta.', 400);
    }
    if (!currentUsername) {
      // Username unique hona chahiye (case-insensitive).
      const takenRows = await sql`
        SELECT email FROM profiles
        WHERE username = ${username} AND email <> ${email} LIMIT 1
      `;
      const taken = firstRow(takenRows);
      if (taken) {
        return err('Ye username pehle se liya gaya hai. Koi aur chuno.', 409);
      }
    }

    const passwordHash = await hashPassword(password);
    try {
      await sql`
        UPDATE profiles
        SET username = ${username}, password_hash = ${passwordHash}
        WHERE email = ${email}
      `;
    } catch (e) {
      // Race: do users ne ek hi waqt par ek hi username liya.
      if (isUniqueViolation(e)) {
        return err('Ye username pehle se liya gaya hai. Koi aur chuno.', 409);
      }
      throw e;
    }

    // Naya password set hote hi purani lock khatam — user foran login kar sake.
    await clearPasswordLoginAttempts(sql, `user:${username}`);
    await clearPasswordLoginAttempts(sql, `user:${email}`);
    return NextResponse.json({ ok: true, username });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

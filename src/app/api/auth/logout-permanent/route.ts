import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import {
  clearSessionCookie,
  clearVerifyCookie,
  getSessionEmail,
} from '@/lib/auth';
import { isValidEmail, normalizeEmail } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/logout-permanent { email }
 * PERMANENT logout: the email is burned forever.
 * Requires a session AND body.email === session email.
 * - Inserts into burned_emails, deletes all sessions for the email,
 *   marks the profile retired (row is KEPT so the email can never
 *   re-register — assertEmailUsable checks retired rows too),
 *   deletes open verification codes, clears both cookies.
 * Returns { ok: true, banned: true }.
 */
export async function POST(req: Request) {
  try {
    const sessionEmail = await getSessionEmail();
    if (!sessionEmail) return err('Login karen.', 401);

    const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
    const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : '';
    if (!email || !isValidEmail(email)) {
      return err('Sahi email likhen.', 400);
    }
    if (email !== sessionEmail) {
      return err('Email aap ke account se match nahi karti.', 403);
    }

    const sql = getSql();
    await sql`
      INSERT INTO burned_emails (email, reason)
      VALUES (${email}, 'permanent logout')
      ON CONFLICT (email) DO UPDATE SET reason = EXCLUDED.reason
    `;

    await sql`
      UPDATE profiles SET retired_at = ${new Date().toISOString()}
      WHERE email = ${email}
    `;
    await sql`DELETE FROM sessions WHERE email = ${email}`;
    await sql`DELETE FROM verification_codes WHERE email = ${email}`;

    const res = NextResponse.json({ ok: true, banned: true });
    clearSessionCookie(res);
    clearVerifyCookie(res);
    return res;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

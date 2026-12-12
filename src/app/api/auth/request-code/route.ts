import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { getProfileReview, denyIfBanned, getCredentialsState } from '@/lib/auth';
import { sendOtp } from '@/lib/otp';
import { isValidEmail, normalizeEmail } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/request-code { email }
 * OTP SIRF do kaamon ke liye hai (owner ka hukum):
 *  1. Naya account banana (email par profile nahi hai).
 *  2. Purana account jis par abhi username/password set nahi — aik baar
 *     OTP se verify kar ke username/password banana (migration).
 * Jis account par username+password set hai, use OTP NAHI bheja jata —
 * login sirf username + password se hoga (409, code: 'use_password').
 * Rate limit: 2 OTP ke baad 5 minute ka wait (lib/otp.ts).
 * Burned/rejected/banned email ko code nahi milta.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
    const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : '';
    if (!email || !isValidEmail(email)) {
      return err('Sahi email address likhen.', 400);
    }

    const sql = getSql();
    const burnedRows = await sql`
      SELECT email FROM burned_emails WHERE email = ${email} LIMIT 1
    `;
    if (firstRow(burnedRows)) {
      return err('Is email par dobara account nahi ban sakta.', 403);
    }
    const review = await getProfileReview(email);
    if (review?.retired_at) {
      return err('Is email par dobara account nahi ban sakta.', 403);
    }
    if (review?.status === 'rejected') {
      return err('Aap ka account reject kar diya gaya hai. Dobara account nahi ban sakta.', 403);
    }
    const banMsg = await denyIfBanned(email);
    if (banMsg) {
      return NextResponse.json(
        {
          error: banMsg,
          banned: true,
          ban_until: review?.ban_until ?? null,
          review_note: review?.review_note ?? null,
          email,
        },
        { status: 403 },
      );
    }

    // Username/password set hai to OTP login band — code hi nahi bhejna.
    const creds = await getCredentialsState(email);
    if (creds.hasCredentials) {
      return err(
        'Is email par username aur password set hai. OTP se login nahi hoga — apne username aur password se login karo.',
        409,
        { code: 'use_password' },
      );
    }

    const result = await sendOtp(email);
    if (!result.ok) {
      return err(result.error, result.status, {
        code: result.code,
        ...(result.retryAfterSeconds
          ? { retry_after_seconds: result.retryAfterSeconds }
          : {}),
      });
    }
    return NextResponse.json({
      ok: true,
      // UI ko pata chale ke ye naya account hai ya purana (migration).
      existing_account: creds.exists,
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

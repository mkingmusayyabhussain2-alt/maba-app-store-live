import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { denyIfBanned, getProfileReview } from '@/lib/auth';
import { sendOtp } from '@/lib/otp';
import { isValidEmail, normalizeEmail } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/forgot-password { email }
 * "Password bhool gaye" — email par OTP bhejta hai, phir
 * /api/auth/reset-password se naya password set hota hai. Ye LOGIN
 * nahi hai: session nahi milta, login phir username+password se hota hai.
 * - Account hi na ho to bhi { ok: true } (code nahi bheja jata) —
 *   existence leak nahi hota.
 * - Rate limit wahi: 2 OTP ke baad 5 minute ka wait.
 * - Burned/rejected/banned par 403.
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
    if (review?.status === 'rejected') {
      return err('Aap ka account reject kar diya gaya hai. Dobara account nahi ban sakta.', 403);
    }
    const banMsg = await denyIfBanned(email);
    if (banMsg) return err(banMsg, 403);

    if (!review || review.retired_at) return NextResponse.json({ ok: true });

    const result = await sendOtp(email);
    if (!result.ok) {
      return err(result.error, result.status, {
        code: result.code,
        ...(result.retryAfterSeconds
          ? { retry_after_seconds: result.retryAfterSeconds }
          : {}),
      });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

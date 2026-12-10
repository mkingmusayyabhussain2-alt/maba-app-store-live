import { NextResponse } from 'next/server';
import { getSql, firstRow, singleRow } from '@/lib/db';
import { sendVerificationCode } from '@/lib/email';
import { getProfileReview, denyIfBanned } from '@/lib/auth';
import {
  codeExpiresAt,
  countRecentCodes,
  deleteExpiredCodes,
  generateCode,
  hashCode,
  MAX_CODES_PER_HOUR,
} from '@/lib/rate';
import { isValidEmail, normalizeEmail } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/request-code { email }
 * Sends a 6-digit verification code by email. Returns { ok: true } only —
 * the code is NEVER in any API response.
 * - 403 when the email is burned, its account was rejected by the owner,
 *   or it is ACTIVELY banned (ban ki muddat + wajah ke saath). An expired
 *   ban is lifted automatically, so that email gets a code again.
 * - Existing pending/approved profiles may also request a code: that is how
 *   a returning user logs in (or checks a pending account's status).
 * - 429 after 5 codes per email per hour.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
    const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : '';
    if (!email || !isValidEmail(email)) {
      return err('Sahi email address likhen.', 400);
    }

    // Burned emails can never come back. Rejected accounts get no new code.
    // Pending and approved accounts MAY request a code — that is how a
    // returning user logs in (or checks a pending account's status).
    const sql = getSql();
    const burnedRows = await sql`
      SELECT email FROM burned_emails WHERE email = ${email} LIMIT 1
    `;
    const burned = firstRow(burnedRows);
    if (burned) {
      return err('Is email par dobara account nahi ban sakta.', 403);
    }
    const review = await getProfileReview(email);
    if (review?.status === 'rejected') {
      return err('Aap ka account reject kar diya gaya hai. Dobara account nahi ban sakta.', 403);
    }
    // Ban hai to code nahi — muddat khatam ho gayi ho to ban khud utar jata hai.
    // `banned: true` ke saath muddat + wajah bhi bhejte hain taake UI ban
    // notice + appeal form dikha sake.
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

    await deleteExpiredCodes(sql, email);
    const recent = await countRecentCodes(sql, email);
    if (recent >= MAX_CODES_PER_HOUR) {
      return err('Bohat zyada koshishen ho gayin. 1 ghante baad dobara koshish karen.', 429);
    }

    const code = generateCode();
    const insertedRows = await sql`
      INSERT INTO verification_codes (email, code_hash, expires_at)
      VALUES (${email}, ${hashCode(code)}, ${codeExpiresAt().toISOString()})
      RETURNING id
    `;
    const inserted = singleRow(insertedRows) as { id: string };

    try {
      await sendVerificationCode(email, code);
    } catch (e) {
      // Do not leave an unusable code behind if the email could not be sent.
      await sql`DELETE FROM verification_codes WHERE id = ${inserted.id}`;
      console.error('[request-code] email send failed:', e);
      return err('Email bhejne mein masla aa gaya. Thodi der baad dobara koshish karen.', 500);
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

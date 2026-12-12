/**
 * OTP bhejna — aik hi jagah, signup/migration (request-code) aur
 * password reset (forgot-password) dono ke liye.
 *
 * Owner ka rule: aik email par 2 OTP ke baad 5 minute ka wait, phir hi
 * naya OTP. Code 10 minute mein expire, sirf SHA-256 hash store hota
 * hai, 5 ghalat koshishon par code lock (verify routes mein).
 */
import { getSql } from './db';
import { sendVerificationCode } from './email';
import {
  checkOtpSendAllowed,
  codeExpiresAt,
  deleteExpiredCodes,
  deleteOtpSend,
  generateCode,
  hashCode,
  recordOtpSend,
} from './rate';
import { singleRow } from './db';

export type OtpSendResult =
  | { ok: true }
  | { ok: false; status: number; error: string; code: string; retryAfterSeconds?: number };

export async function sendOtp(email: string): Promise<OtpSendResult> {
  const sql = getSql();
  await deleteExpiredCodes(sql, email);
  const gate = await checkOtpSendAllowed(sql, email);
  if (!gate.allowed) {
    const minutes = Math.max(1, Math.ceil(gate.retryAfterSeconds / 60));
    return {
      ok: false,
      status: 429,
      error: `Do code bhej diye gaye hain. ${minutes} minute baad naya code milega.`,
      code: 'otp_cooldown',
      retryAfterSeconds: gate.retryAfterSeconds,
    };
  }

  const code = generateCode();
  const insertedRows = await sql`
    INSERT INTO verification_codes (email, code_hash, expires_at)
    VALUES (${email}, ${hashCode(code)}, ${codeExpiresAt().toISOString()})
    RETURNING id
  `;
  const inserted = singleRow(insertedRows) as { id: string };
  const sendId = await recordOtpSend(sql, email);

  try {
    await sendVerificationCode(email, code);
  } catch (e) {
    // Email na jaye to na code rakho, na send gino — user dobara try kar sake.
    await sql`DELETE FROM verification_codes WHERE id = ${inserted.id}`;
    await deleteOtpSend(sql, sendId);
    console.error('[otp] email send failed:', e);
    return {
      ok: false,
      status: 500,
      error: 'Email bhejne mein masla aa gaya. Thodi der baad dobara koshish karen.',
      code: 'otp_send_failed',
    };
  }
  return { ok: true };
}

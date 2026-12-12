/**
 * Verification-code rules (single source of truth, used by the auth routes).
 *
 * - 6-digit numeric code, stored only as a SHA-256 hash — never plaintext.
 * - Code expires after 10 minutes.
 * - Max 5 codes per email per hour (counted from verification_codes rows).
 * - A code is locked after 5 wrong attempts; the user must request a new one.
 */
import { createHash, randomInt } from 'crypto';
import { firstRow, type Sql } from './db';

export const CODE_TTL_MINUTES = 10;
/** Purana cap (fallback jab otp_sends table na ho) — 5 codes/hour. */
export const MAX_CODES_PER_HOUR = 5;
export const MAX_CODE_ATTEMPTS = 5;
/**
 * Naya OTP rule (owner ka hukum): aik email par 2 OTP bhejne ke baad
 * 5 minute ka wait — us ke baad hi naya OTP aayega. Saath mein email
 * bombing rokne ke liye 12 OTP/hour ki sakht hadd bhi hai.
 */
export const MAX_OTP_SENDS_BEFORE_COOLDOWN = 2;
export const OTP_COOLDOWN_MINUTES = 5;
export const MAX_OTP_SENDS_PER_HOUR = 12;

export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export function codeExpiresAt(from = new Date()): Date {
  return new Date(from.getTime() + CODE_TTL_MINUTES * 60_000);
}

/** How many codes were created for this email in the last hour. */
export async function countRecentCodes(sql: Sql, email: string): Promise<number> {
  const oneHourAgo = new Date(Date.now() - 60 * 60_000).toISOString();
  const rows = await sql`
    SELECT COUNT(*)::int AS n FROM verification_codes
    WHERE email = ${email} AND created_at >= ${oneHourAgo}
  `;
  return Number((rows[0] as { n?: unknown } | undefined)?.n ?? 0);
}

/** Delete expired codes for an email (housekeeping on each new request). */
export async function deleteExpiredCodes(sql: Sql, email: string): Promise<void> {
  await sql`
    DELETE FROM verification_codes
    WHERE email = ${email} AND expires_at < ${new Date().toISOString()}
  `;
}

/**
 * Password-login rate limit (migration 0004, `login_attempts` table).
 * Ek key (`user:<login>` ya `ip:<address>`) par 15 minute ke window mein
 * max 5 ghalat koshishen — phir wo key 15 minute ke liye lock ho jati hai.
 * Window khatam hote hi count dobara 0 se start hota hai. Successful login
 * par key ki row delete kar di jati hai.
 */
export const MAX_PASSWORD_ATTEMPTS = 5;
export const PASSWORD_LOCK_MINUTES = 15;

/** True when this key may still try a password login right now. */
export async function checkPasswordLoginAllowed(
  sql: Sql,
  key: string,
): Promise<boolean> {
  const rows = await sql`
    SELECT attempts, window_start FROM login_attempts WHERE key = ${key} LIMIT 1
  `;
  const data = firstRow(rows) as { attempts: number; window_start: string } | null;
  if (!data) return true;
  const windowStart = new Date(data.window_start).getTime();
  // Window khatam ho gaya to naya window — dobara try kar sakte hain.
  if (!Number.isFinite(windowStart)) return true;
  if (Date.now() - windowStart > PASSWORD_LOCK_MINUTES * 60_000) return true;
  return Number(data.attempts) < MAX_PASSWORD_ATTEMPTS;
}

/** Ek ghalat password koshish record karo (window khatam ho to naya window). */
export async function recordFailedPasswordLogin(
  sql: Sql,
  key: string,
): Promise<void> {
  const now = new Date().toISOString();
  const rows = await sql`
    SELECT attempts, window_start FROM login_attempts WHERE key = ${key} LIMIT 1
  `;
  const data = firstRow(rows) as { attempts: number; window_start: string } | null;
  if (!data) {
    await sql`
      INSERT INTO login_attempts (key, attempts, window_start, updated_at)
      VALUES (${key}, 1, ${now}, ${now})
    `;
    return;
  }
  const expired =
    Date.now() - new Date(data.window_start).getTime() >
    PASSWORD_LOCK_MINUTES * 60_000;
  await sql`
    UPDATE login_attempts
    SET attempts = ${expired ? 1 : Number(data.attempts) + 1},
        window_start = ${expired ? now : data.window_start},
        updated_at = ${now}
    WHERE key = ${key}
  `;
}

/** Successful login (ya password reset) ke baad is key ki row saaf karo. */
export async function clearPasswordLoginAttempts(
  sql: Sql,
  key: string,
): Promise<void> {
  await sql`DELETE FROM login_attempts WHERE key = ${key}`;
}

/**
 * OTP bhejne ki ijazat check karo (otp_sends table, migration 0010).
 * Rule: pichhle 5 minute mein 2 OTP ja chuke hon to naya OTP dusre OTP
 * ke 5 minute baad hi milega. 1 ghante mein 12 se zyada kabhi nahi.
 * Table abhi na bani ho (migration pending) to purane 5/hour cap par
 * fallback — flow rukta nahi, lekin migration ke baad asal rule lagta hai.
 */
export async function checkOtpSendAllowed(
  sql: Sql,
  email: string,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const now = Date.now();
  try {
    const rows = await sql`
      SELECT sent_at FROM otp_sends
      WHERE email = ${email} AND sent_at >= ${new Date(now - 60 * 60_000).toISOString()}
      ORDER BY sent_at DESC
    `;
    const sends = (rows as { sent_at: string }[])
      .map((r) => new Date(r.sent_at).getTime())
      .filter((t) => Number.isFinite(t));
    if (sends.length >= MAX_OTP_SENDS_PER_HOUR) {
      const oldest = sends[sends.length - 1];
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((oldest + 60 * 60_000 - now) / 1000)),
      };
    }
    const recent = sends.filter((t) => now - t < OTP_COOLDOWN_MINUTES * 60_000);
    if (recent.length >= MAX_OTP_SENDS_BEFORE_COOLDOWN) {
      const latest = recent[0];
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((latest + OTP_COOLDOWN_MINUTES * 60_000 - now) / 1000),
        ),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  } catch {
    // otp_sends table nahi hai — purana cap lagao.
    const recent = await countRecentCodes(sql, email).catch(() => 0);
    if (recent >= MAX_CODES_PER_HOUR) {
      return { allowed: false, retryAfterSeconds: 60 * 60 };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

/** OTP bheja gaya — record karo (email fail ho to row wapas delete). */
export async function recordOtpSend(sql: Sql, email: string): Promise<string | null> {
  try {
    const rows = await sql`
      INSERT INTO otp_sends (email) VALUES (${email}) RETURNING id
    `;
    const row = firstRow(rows) as { id: string } | null;
    // Purani rows saaf (1 din se purani) — table chhoti rahe.
    await sql`
      DELETE FROM otp_sends
      WHERE email = ${email}
        AND sent_at < ${new Date(Date.now() - 24 * 60 * 60_000).toISOString()}
    `.catch(() => undefined);
    return row?.id ?? null;
  } catch {
    return null;
  }
}

export async function deleteOtpSend(sql: Sql, id: string | null): Promise<void> {
  if (!id) return;
  await sql`DELETE FROM otp_sends WHERE id = ${id}`.catch(() => undefined);
}

/**
 * User username/password login ki lock (owner ka hukum): 5 ghalat
 * koshishon par 5 minute ki lock — aakhri ghalat koshish se gin kar.
 * Admin secret-code wali lock (upar wale functions, 15 minute) is se
 * alag hai aur waisi ki waisi rehti hai.
 */
export const USER_PASSWORD_LOCK_MINUTES = 5;
const USER_ATTEMPT_WINDOW_MINUTES = 15;

export async function checkUserLoginLock(
  sql: Sql,
  key: string,
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const rows = await sql`
    SELECT attempts, updated_at FROM login_attempts WHERE key = ${key} LIMIT 1
  `;
  const data = firstRow(rows) as { attempts: number; updated_at: string } | null;
  if (!data || Number(data.attempts) < MAX_PASSWORD_ATTEMPTS) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const last = new Date(data.updated_at).getTime();
  if (!Number.isFinite(last)) return { allowed: true, retryAfterSeconds: 0 };
  const unlockAt = last + USER_PASSWORD_LOCK_MINUTES * 60_000;
  if (Date.now() >= unlockAt) return { allowed: true, retryAfterSeconds: 0 };
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((unlockAt - Date.now()) / 1000)),
  };
}

export async function recordFailedUserLogin(sql: Sql, key: string): Promise<void> {
  const now = new Date();
  const rows = await sql`
    SELECT attempts, updated_at FROM login_attempts WHERE key = ${key} LIMIT 1
  `;
  const data = firstRow(rows) as { attempts: number; updated_at: string } | null;
  if (!data) {
    await sql`
      INSERT INTO login_attempts (key, attempts, window_start, updated_at)
      VALUES (${key}, 1, ${now.toISOString()}, ${now.toISOString()})
    `;
    return;
  }
  const last = new Date(data.updated_at).getTime();
  const stale =
    !Number.isFinite(last) ||
    now.getTime() - last > USER_ATTEMPT_WINDOW_MINUTES * 60_000;
  await sql`
    UPDATE login_attempts
    SET attempts = ${stale ? 1 : Number(data.attempts) + 1},
        window_start = ${stale ? now.toISOString() : now.toISOString()},
        updated_at = ${now.toISOString()}
    WHERE key = ${key}
  `;
}

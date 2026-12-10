/**
 * Neon Postgres — server only.
 *
 * Supabase ki jagah: saara database access ab Neon (Postgres 18) par hai,
 * `@neondatabase/serverless` HTTP driver se — Vercel serverless ke liye
 * sahi driver (har request par naya connection nahi, HTTP par query).
 *
 * Usage (route handlers mein, purane `getServiceClient()` ki jagah):
 *   const sql = getSql();
 *   const rows = await sql`SELECT * FROM profiles WHERE email = ${email}`;
 * Rows plain objects hote hain (timestamptz ISO strings, uuid strings) —
 * Supabase JS client jaisi shape, is liye `toSafeProfile` / `toPublicApp`
 * bina badle kaam karte hain. Har value parameterized hai (`${...}`),
 * kabhi string-concatenated SQL nahi.
 *
 * DATABASE_URL (pooled connection string) Vercel env mein hai.
 * Kabhi bhi is file ko client component se import na karen.
 */
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

export type Sql = NeonQueryFunction<false, false>;

let client: Sql | null = null;

/** Lazily create the Neon HTTP client from DATABASE_URL. */
export function getSql(): Sql {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error('Missing environment variable: DATABASE_URL. See .env.example.');
    }
    client = neon(url);
  }
  return client;
}

/** Pehli row ya null — Supabase `.maybeSingle()` jaisa. */
export function firstRow<T>(rows: T[]): T | null {
  return rows.length > 0 ? rows[0] : null;
}

/**
 * Exactly one row — 0 rows par throw karta hai, Supabase `.single()`
 * jaisa. Update/insert routes jo `.single()` use karte the, wahi
 * behaviour rakhne ke liye.
 */
export function singleRow<T>(rows: T[]): T {
  if (rows.length === 0) throw new Error('No rows returned from query.');
  return rows[0];
}

/**
 * Postgres unique-violation (23505) — race wali duplicate insert pakarne
 * ke liye (complete-profile / set-credentials mein 403/409 ke liye).
 */
export function isUniqueViolation(e: unknown): boolean {
  return (e as { code?: unknown } | null)?.code === '23505';
}

/**
 * Neon HTTP driver bigint columns ko string bhi de sakta hai (precision
 * bachane ke liye) — `apk_size` / counts ko number mein badlo.
 */
export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

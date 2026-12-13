import { NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { getSql, firstRow } from '@/lib/db';
import { getClientIp, getSessionEmail } from '@/lib/auth';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const TYPES = ['review', 'problem', 'request', 'suggestion'] as const;
type FeedbackType = (typeof TYPES)[number];

const MIN_MESSAGE_LENGTH = 3;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_NAME_LENGTH = 60;
/** Spam rokne ke liye: ek IP se 1 ghante mein max 5, 24 ghante mein max 20. */
const MAX_PER_HOUR = 5;
const MAX_PER_DAY = 20;

/**
 * POST /api/feedback { type, rating?, message, name? }
 * Store ka review / masla / darkhwast / suggestion form.
 * - Login user ho to profile_email + username snapshot save hota hai;
 *   guest bhi bhej sakta hai (name optional).
 * - rating sirf 'review' par (1-5, optional); baqi types par NULL.
 * - Rate limit IP ke SHA-256 hash se gina jata hai — asal IP store
 *   nahi hota. Country x-vercel-ip-country header se (na mile to NULL).
 * Returns { ok: true }.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as {
      type?: unknown;
      rating?: unknown;
      message?: unknown;
      name?: unknown;
    } | null;

    const type = typeof body?.type === 'string' ? body.type.trim() : '';
    if (!TYPES.includes(type as FeedbackType)) {
      return err('Pehle qism chunein — review, masla, darkhwast ya suggestion.', 400);
    }
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (message.length < MIN_MESSAGE_LENGTH) {
      return err('Kuch likhen to sahi — khaali message nahi bheja ja sakta.', 400);
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return err(`Message ${MAX_MESSAGE_LENGTH} characters se zyada nahi ho sakta.`, 400);
    }

    let rating: number | null = null;
    if (type === 'review' && body?.rating !== undefined && body?.rating !== null) {
      const r = Number(body.rating);
      if (!Number.isInteger(r) || r < 1 || r > 5) {
        return err('Rating 1 se 5 stars tak honi chahiye.', 400);
      }
      rating = r;
    }

    const guestNameRaw = typeof body?.name === 'string' ? body.name.trim() : '';
    const guestName = guestNameRaw ? guestNameRaw.slice(0, MAX_NAME_LENGTH) : null;

    const sql = getSql();

    // Rate limit — IP hash se ginati (asal IP kahin save nahi hota).
    const ipHash = createHash('sha256')
      .update(`maba-feedback:${getClientIp(req)}`)
      .digest('hex');
    const countRows = await sql`
      SELECT
        count(*) FILTER (
          WHERE created_at >= ${new Date(Date.now() - 60 * 60_000).toISOString()}
        )::int AS last_hour,
        count(*)::int AS last_day
      FROM feedback
      WHERE ip_hash = ${ipHash}
        AND created_at >= ${new Date(Date.now() - 24 * 60 * 60_000).toISOString()}
    `;
    const counts = firstRow(countRows) as
      | { last_hour: number; last_day: number }
      | null;
    if (
      Number(counts?.last_hour ?? 0) >= MAX_PER_HOUR ||
      Number(counts?.last_day ?? 0) >= MAX_PER_DAY
    ) {
      return err(
        'Aap ne bohat zyada message bhej diye hain. Thodi der baad dobara try karo.',
        429,
      );
    }

    // Login user ho to pehchan snapshot; guest ho to sirf naam (optional).
    const sessionEmail = await getSessionEmail().catch(() => null);
    let profileEmail: string | null = null;
    let username: string | null = null;
    if (sessionEmail) {
      const profRows = await sql`
        SELECT email, username FROM profiles WHERE email = ${sessionEmail} LIMIT 1
      `.catch(() => []);
      const prof = firstRow(profRows) as
        | { email: string; username: string | null }
        | null;
      if (prof) {
        profileEmail = prof.email;
        username = prof.username ?? null;
      }
    }

    const countryRaw = (req.headers.get('x-vercel-ip-country') || '')
      .trim()
      .toUpperCase();
    const country = /^[A-Z]{2}$/.test(countryRaw) ? countryRaw : null;

    await sql`
      INSERT INTO feedback
        (type, rating, message, profile_email, username, guest_name, country, ip_hash)
      VALUES
        (${type}, ${rating}, ${message}, ${profileEmail}, ${username},
         ${profileEmail ? null : guestName}, ${country}, ${ipHash})
    `;
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

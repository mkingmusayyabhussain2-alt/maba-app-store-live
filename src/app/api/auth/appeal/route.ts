import { NextResponse } from 'next/server';
import { getSql, firstRow, singleRow } from '@/lib/db';
import { denyIfBanned, getProfileByUsername, getProfileReview } from '@/lib/auth';
import type { Appeal } from '@/lib/types';
import { isValidEmail, normalizeEmail, normalizeUsername } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const MAX_MESSAGE_LENGTH = 1000;
const MAX_APPEALS_PER_DAY = 3;

/**
 * POST /api/auth/appeal { email | username | login, message }
 * Ban hue user ki appeal — store ki ban notice par "Appeal karo" form se
 * aati hai, ya login screen ke "Account band hai? Appeal karo" form se
 * (wahan username ya email, jo yaad ho). Banned user ke paas session
 * nahi hota, is liye pehchan email/username se hoti hai (server khud
 * check karta hai ke account waqai banned hai). Appeal ke saath
 * username + ban ki wajah snapshot save hoti hai taake admin Appeals
 * tab mein hamesha nazar aaye (auto-ban appeals samait).
 * - Ek waqt mein sirf EK pending appeal: pehle wali review mein ho to 409.
 * - 24 ghante mein max 3 appeals (spam rokne ke liye).
 * - Ban ki muddat khatam ho gayi ho to appeal ki zaroorat nahi — ban khud
 *   utar jata hai, user dobara login kar sakta hai.
 * Returns { ok: true, appeal }.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as {
      email?: unknown;
      username?: unknown;
      login?: unknown;
      message?: unknown;
    } | null;
    const rawLogin =
      typeof body?.email === 'string'
        ? body.email.trim()
        : typeof body?.username === 'string'
          ? body.username.trim()
          : typeof body?.login === 'string'
            ? body.login.trim()
            : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    // Pehchan: email ho to email, warna username se account dhoondho.
    let email = '';
    let username: string | null = null;
    if (rawLogin.includes('@')) {
      email = normalizeEmail(rawLogin);
      if (!isValidEmail(email)) {
        return err('Sahi email address likhen.', 400);
      }
    } else if (rawLogin) {
      const found = await getProfileByUsername(normalizeUsername(rawLogin));
      if (!found) return err('Account nahi mila.', 404);
      email = found.email;
      username = found.username;
    } else {
      return err('Apna username ya email likhen.', 400);
    }
    if (message.length < 10) {
      return err('Appeal mein kam se kam 10 characters likhen — batayen ke account kyun khulna chahiye.', 400);
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return err(`Appeal ${MAX_MESSAGE_LENGTH} characters se zyada nahi ho sakti.`, 400);
    }

    const review = await getProfileReview(email);
    if (!review) return err('Account nahi mila.', 404);
    if (review.status !== 'banned') {
      return err('Aap ka account ban nahi hai — dobara login karo.', 400);
    }
    // Status 'banned' hai — muddat khatam ho to ban khud utar jata hai.
    const banMsg = await denyIfBanned(email);
    if (!banMsg) {
      return err('Aap ka ban khatam ho gaya hai — dobara login karo.', 400);
    }

    const sql = getSql();
    const pendingRows = await sql`
      SELECT id FROM appeals
      WHERE email = ${email} AND status = 'pending' LIMIT 1
    `;
    const pending = firstRow(pendingRows);
    if (pending) {
      return err('Aap ki appeal pehle se review mein hai. Faisla hote hi email aayegi.', 409);
    }
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    const countRows = await sql`
      SELECT COUNT(*)::int AS n FROM appeals
      WHERE email = ${email} AND created_at >= ${oneDayAgo}
    `;
    const count = Number((countRows[0] as { n?: unknown } | undefined)?.n ?? 0);
    if (count >= MAX_APPEALS_PER_DAY) {
      return err('Aap ne bohat zyada appeal bhej di hain. Kal dobara try karo.', 429);
    }

    // Username snapshot: email se aayi appeal par bhi profile se le lo.
    if (!username) {
      const profRows = await sql`
        SELECT username FROM profiles WHERE email = ${email} LIMIT 1
      `.catch(() => []);
      const prof = firstRow(profRows) as { username: string | null } | null;
      username = prof?.username ?? null;
    }
    let insertedRows;
    try {
      insertedRows = await sql`
        INSERT INTO appeals (email, message, username, ban_reason)
        VALUES (${email}, ${message.slice(0, MAX_MESSAGE_LENGTH)},
                ${username}, ${review.review_note})
        RETURNING *
      `;
    } catch {
      // Migration 0011 abhi nahi chali — purana insert.
      insertedRows = await sql`
        INSERT INTO appeals (email, message)
        VALUES (${email}, ${message.slice(0, MAX_MESSAGE_LENGTH)})
        RETURNING *
      `;
    }
    const data = singleRow(insertedRows);
    return NextResponse.json({ ok: true, appeal: data as Appeal });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

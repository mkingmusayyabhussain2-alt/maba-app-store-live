import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { denyIfBanned, getProfileReview } from '@/lib/auth';
import type { Appeal } from '@/lib/types';
import { isValidEmail, normalizeEmail } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/auth/appeal-status?email=
 * Ban notice page ke liye: ban ki details (muddat + wajah) aur is email
 * ki latest appeal (agar hai) — taake banned user dekh sake ke us ki
 * appeal review mein hai ya us par faisla ho gaya. Koi session nahi
 * chahiye (banned user ke paas session hota hi nahi); sirf is email ki
 * apni appeal dikhti hai, kisi aur ki nahi.
 * Returns { banned: { ban_until, review_note, banned_at } | null,
 *           appeal: Appeal | null }.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const email = normalizeEmail(searchParams.get('email') || '');
    if (!email || !isValidEmail(email)) {
      return err('Sahi email address likhen.', 400);
    }

    const review = await getProfileReview(email);
    let banned: {
      ban_until: string | null;
      review_note: string | null;
      banned_at: string | null;
      auto_banned: boolean;
    } | null = null;
    if (review?.status === 'banned') {
      // Muddat khatam ho to ban khud utar jata hai — phir banned null.
      const banMsg = await denyIfBanned(email);
      if (banMsg) {
        banned = {
          ban_until: review.ban_until,
          review_note: review.review_note,
          banned_at: review.banned_at,
          auto_banned: review.auto_banned,
        };
      }
    }

    const sql = getSql();
    // Sirf is ban ke baad wali appeal dikhao — purane ban ki approved
    // appeal naye ban par "appeal approved" ban kar nahi aani chahiye.
    const rows = banned?.banned_at
      ? await sql`
          SELECT * FROM appeals
          WHERE email = ${email} AND created_at >= ${banned.banned_at}
          ORDER BY created_at DESC LIMIT 1
        `
      : await sql`
          SELECT * FROM appeals
          WHERE email = ${email}
          ORDER BY created_at DESC LIMIT 1
        `;
    const data = firstRow(rows);
    return NextResponse.json({
      banned,
      appeal: (data as Appeal | null) ?? null,
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

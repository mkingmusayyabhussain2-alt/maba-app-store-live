import { NextResponse } from 'next/server';
import { getSql, firstRow, toNumber } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/feedback — owner only.
 * Store se aaye reviews / maslay / darkhwasten / suggestions:
 * naye (status='new') pehle, phir newest first.
 * Returns { feedback: [{ id, type, rating, message, profile_email,
 *   username, guest_name, country, status, created_at, read_at }],
 *   summary: { newCount, total, averageRating, ratingCount } }.
 * Migration 0012 abhi na chali ho to khaali list + zeros (500 nahi),
 * taake admin page/app baqi kaam karta rahe.
 */
export async function GET() {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const sql = getSql();
    try {
      const rows = await sql`
        SELECT id, type, rating, message, profile_email, username,
               guest_name, country, status, created_at, read_at
        FROM feedback
        ORDER BY
          CASE WHEN status = 'new' THEN 0 ELSE 1 END,
          created_at DESC
        LIMIT 200
      `;
      const summaryRows = await sql`
        SELECT
          count(*) FILTER (WHERE status = 'new')::int AS new_count,
          count(*)::int AS total,
          avg(rating) AS average_rating,
          count(rating)::int AS rating_count
        FROM feedback
      `;
      const s = firstRow(summaryRows) as
        | {
            new_count: number;
            total: number;
            average_rating: string | number | null;
            rating_count: number;
          }
        | null;
      const average = toNumber(s?.average_rating);
      return NextResponse.json({
        feedback: rows,
        summary: {
          newCount: Number(s?.new_count ?? 0),
          total: Number(s?.total ?? 0),
          averageRating:
            average === null ? null : Math.round(average * 10) / 10,
          ratingCount: Number(s?.rating_count ?? 0),
        },
      });
    } catch {
      // feedback table abhi nahi bani (migration 0012 pending).
      return NextResponse.json({
        feedback: [],
        summary: {
          newCount: 0,
          total: 0,
          averageRating: null,
          ratingCount: 0,
        },
      });
    }
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

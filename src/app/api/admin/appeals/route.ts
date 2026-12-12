import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/appeals — owner only.
 * Saari appeals: pending pehle, phir newest first. Har appeal ke saath
 * banned account ka naam/username bhi aata hai (profiles join se, jab
 * profile mile).
 * Returns { appeals: [{ id, email, message, status, created_at,
 * decided_at, account_name, account_username }] }.
 */
export async function GET() {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const sql = getSql();
    let rows;
    try {
      rows = await sql`
        SELECT a.id, a.email, a.message, a.status, a.created_at, a.decided_at,
               p.name AS account_name,
               COALESCE(a.username, p.username) AS account_username,
               COALESCE(a.ban_reason, p.review_note) AS ban_reason,
               COALESCE(p.auto_banned, false) AS auto_banned
        FROM appeals a
        LEFT JOIN profiles p ON p.email = a.email
        ORDER BY
          CASE WHEN a.status = 'pending' THEN 0 ELSE 1 END,
          a.created_at DESC
        LIMIT 200
      `;
    } catch {
      rows = await sql`
        SELECT a.id, a.email, a.message, a.status, a.created_at, a.decided_at,
               p.name AS account_name, p.username AS account_username
        FROM appeals a
        LEFT JOIN profiles p ON p.email = a.email
        ORDER BY
          CASE WHEN a.status = 'pending' THEN 0 ELSE 1 END,
          a.created_at DESC
        LIMIT 200
      `;
    }
    return NextResponse.json({ appeals: rows });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

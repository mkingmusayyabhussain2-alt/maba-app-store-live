import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/accounts — owner only.
 * Saare accounts (owner khud nahi), newest first. Pending accounts pehle
 * nazar aate hain taake owner unhe approve/reject kar sake — isi liye
 * pehle koi rasta nahi tha: naye developers 'pending' mein phanse rehte
 * the aur kabhi submit nahi kar paate the.
 * Returns { accounts } — password hash kabhi nahi aata.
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
        SELECT id, email, username, name, place, purpose, status, review_note,
               reviewed_at, created_at, banned_at, ban_until,
               COALESCE(auto_banned, false) AS auto_banned,
               COALESCE(failed_login_count, 0) AS failed_login_count
        FROM profiles
        WHERE email <> ${email}
        ORDER BY
          CASE WHEN status = 'pending' THEN 0
               WHEN COALESCE(auto_banned, false) THEN 1
               ELSE 2 END,
          created_at DESC
        LIMIT 200
      `;
    } catch {
      // Migration 0011 abhi nahi chali — purani list.
      rows = await sql`
        SELECT id, email, username, name, place, purpose, status, review_note, reviewed_at, created_at
        FROM profiles
        WHERE email <> ${email}
        ORDER BY
          CASE WHEN status = 'pending' THEN 0 ELSE 1 END,
          created_at DESC
        LIMIT 200
      `;
    }
    return NextResponse.json({ accounts: rows });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

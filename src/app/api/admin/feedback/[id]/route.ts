import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const ACTIONS = ['read', 'unread', 'delete'] as const;

/**
 * POST /api/admin/feedback/[id] { action: 'read' | 'unread' | 'delete' }
 * — owner only. Ek feedback ko parha hua mark karo, wapas naya karo,
 * ya hamesha ke liye delete kar do.
 * Returns { ok: true, action }.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const { id: idRaw } = await ctx.params;
    const id = decodeURIComponent(idRaw).trim();
    if (!id) return err('Feedback theek nahi hai.', 400);

    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
    } | null;
    const action = body?.action;
    if (!ACTIONS.includes(action as (typeof ACTIONS)[number])) {
      return err('Action "read", "unread" ya "delete" hona chahiye.', 400);
    }

    const sql = getSql();
    let rows;
    if (action === 'delete') {
      rows = await sql`
        DELETE FROM feedback WHERE id = ${id} RETURNING id
      `;
    } else if (action === 'read') {
      rows = await sql`
        UPDATE feedback
        SET status = 'read', read_at = ${new Date().toISOString()}
        WHERE id = ${id}
        RETURNING id
      `;
    } else {
      rows = await sql`
        UPDATE feedback
        SET status = 'new', read_at = NULL
        WHERE id = ${id}
        RETURNING id
      `;
    }
    if (!firstRow(rows)) return err('Feedback nahi mila.', 404);
    return NextResponse.json({ ok: true, action });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

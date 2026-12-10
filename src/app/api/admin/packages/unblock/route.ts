import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/packages/unblock { package } — owner only.
 * Block hatao — package catalog mein wapas aa jata hai.
 * Returns { ok: true, package, was_blocked }.
 */
export async function POST(req: Request) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const body = (await req.json().catch(() => null)) as {
      package?: unknown;
    } | null;
    const pkg = typeof body?.package === 'string' ? body.package.trim() : '';
    if (!pkg || pkg.length > 200) {
      return err('Package name theek nahi hai (masalan com.example.app).', 400);
    }

    const sql = getSql();
    const rows = await sql`
      DELETE FROM blocked_packages WHERE package = ${pkg} RETURNING package
    `;
    return NextResponse.json({
      ok: true,
      package: pkg,
      was_blocked: rows.length > 0,
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

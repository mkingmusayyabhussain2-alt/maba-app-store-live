import { NextResponse } from 'next/server';
import { getSql } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/packages/block { package, reason } — owner only.
 * F-Droid package store se band karo — poori catalog (list/detail/
 * search/wishlist) aur download se foran gayab ho jata hai. Dobara
 * block karne par wajah + blocked_by + waqt update ho jata hai (upsert).
 * Returns { ok: true, package, reason }.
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
      reason?: unknown;
    } | null;
    const pkg = typeof body?.package === 'string' ? body.package.trim() : '';
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (!pkg || pkg.length > 200) {
      return err('Package name theek nahi hai (masalan com.example.app).', 400);
    }
    if (!reason || reason.length > 500) {
      return err('Block karne ki wajah likhen.', 400);
    }

    const sql = getSql();
    await sql`
      INSERT INTO blocked_packages (package, reason, blocked_by, blocked_at)
      VALUES (${pkg}, ${reason}, ${email}, now())
      ON CONFLICT (package) DO UPDATE
      SET reason = EXCLUDED.reason,
          blocked_by = EXCLUDED.blocked_by,
          blocked_at = now()
    `;
    return NextResponse.json({ ok: true, package: pkg, reason });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

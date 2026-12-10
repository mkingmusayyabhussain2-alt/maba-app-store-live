import { NextResponse } from 'next/server';
import { getSql, singleRow } from '@/lib/db';
import { getSessionEmail, denyIfBanned, isAccountApproved } from '@/lib/auth';
import { PURPOSES, toSafeProfile, type Purpose } from '@/lib/types';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** POST /api/auth/update-profile { name, place, purpose, language } — requires session. */
export async function POST(req: Request) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    const banMsg = await denyIfBanned(email);
    if (banMsg) return err(banMsg, 403);
    if (!(await isAccountApproved(email))) {
      return err('Aap ka account abhi review mein hai. Approve hone ke baad profile edit kar sakenge.', 403);
    }

    const body = (await req.json().catch(() => null)) as {
      name?: unknown;
      place?: unknown;
      purpose?: unknown;
      language?: unknown;
    } | null;

    const updates: Record<string, string | null> = {};
    if (typeof body?.name === 'string') {
      const name = body.name.trim();
      if (!name) return err('Apna naam likhen.', 400);
      updates.name = name.slice(0, 100);
    }
    if (typeof body?.place === 'string') {
      updates.place = body.place.trim().slice(0, 100) || null;
    }
    if (typeof body?.purpose === 'string') {
      if (!PURPOSES.includes(body.purpose.trim() as Purpose)) {
        return err('Purpose theek nahi hai.', 400);
      }
      updates.purpose = body.purpose.trim();
    }
    if (typeof body?.language === 'string' && body.language.trim()) {
      updates.language = body.language.trim().slice(0, 50);
    }
    if (Object.keys(updates).length === 0) {
      return err('Kuch bhi update karne ke liye nahi hai.', 400);
    }

    const sql = getSql();
    // Column names sirf upar wale allowlist literals se aate hain
    // (name, place, purpose, language) — kabhi user input se nahi.
    const cols = Object.keys(updates);
    const sets = cols.map((c, i) => `"${c}" = $${i + 1}`).join(', ');
    const rows = await sql.query(
      `UPDATE profiles SET ${sets} WHERE email = $${cols.length + 1} RETURNING *`,
      [...cols.map((c) => updates[c]), email],
    );
    const data = singleRow(rows);

    return NextResponse.json({ ok: true, account: toSafeProfile(data as Record<string, unknown> | null) });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

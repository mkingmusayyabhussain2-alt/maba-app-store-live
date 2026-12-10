import { NextResponse } from 'next/server';
import { getSql, firstRow, toNumber } from '@/lib/db';
import { getSessionEmail, denyIfBanned, isAccountApproved } from '@/lib/auth';
import { toStringArray, type AppRow } from '@/lib/types';
import { validateImageBlobUrl, validateScreenshotUrls } from '@/lib/blob-paths';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * PATCH /api/apps/mine/[id] — apni app ki details edit karo.
 * Sirf PENDING ya REJECTED row edit hoti hai:
 * - Pending row seedha edit hoti hai, pending hi rehti hai.
 * - Rejected row edit karne par dobara review mein chali jati hai
 *   (status='pending', rejection_note saaf) — matlab resubmit.
 * - APPROVED (live) app ki details seedha edit NAHI hoti — live app tab
 *   tak nahi badalti jab tak owner update approve na kare. Us ke liye
 *   POST /api/apps/mine/[id]/update use karo.
 * Sirf submitter (session email) edit kar sakta hai. Icon/screenshots
 * caller ki apni Blob folder ki URLs honi chahiye; screenshots dein to
 * exactly 3 hon.
 */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    const banMsg = await denyIfBanned(email);
    if (banMsg) return err(banMsg, 403);
    if (!(await isAccountApproved(email))) {
      return err('Aap ka account abhi review mein hai.', 403);
    }

    const { id } = await ctx.params;
    const sql = getSql();
    const existing = await sql`
      SELECT * FROM apps
      WHERE id = ${id} AND submitter_email = ${email}
      LIMIT 1
    `;
    const row = firstRow(existing as AppRow[]);
    if (!row) return err('App nahi mili.', 404);
    if (row.status === 'approved') {
      return err('Live app ki details seedha edit nahi hoti — "Nai update do" se update bhejo.', 403);
    }

    const body = (await req.json().catch(() => null)) as {
      name?: unknown;
      developer?: unknown;
      version?: unknown;
      category?: unknown;
      description?: unknown;
      icon_url?: unknown;
      screenshots?: unknown;
    } | null;
    if (!body) return err('Kuch bhi update karne ke liye nahi hai.', 400);

    const text = (v: unknown): string | undefined =>
      typeof v === 'string' ? v.trim() : undefined;

    const updates: {
      name?: string;
      developer?: string | null;
      version?: string | null;
      category?: string | null;
      description?: string | null;
      icon_url?: string | null;
      screenshots?: string[];
    } = {};
    const name = text(body.name);
    if (name !== undefined) {
      if (!name) return err('App ka naam likhen.', 400);
      updates.name = name.slice(0, 100);
    }
    const developer = text(body.developer);
    if (developer !== undefined) updates.developer = developer.slice(0, 100) || null;
    const version = text(body.version);
    if (version !== undefined) updates.version = version.slice(0, 50) || null;
    const category = text(body.category);
    if (category !== undefined) updates.category = category.slice(0, 100) || null;
    const description = text(body.description);
    if (description !== undefined) {
      updates.description = description.slice(0, 2000) || null;
    }
    if (body.icon_url !== undefined) {
      if (body.icon_url === null || body.icon_url === '') {
        updates.icon_url = null;
      } else {
        const iconUrl = validateImageBlobUrl(body.icon_url, email, 'icons');
        if (!iconUrl) return err('Icon theek nahi hai — pehle icon upload karo.', 400);
        updates.icon_url = iconUrl;
      }
    }
    if (body.screenshots !== undefined) {
      const shots = validateScreenshotUrls(body.screenshots, email);
      if (!shots) {
        return err('Screenshots badalne hon to 3 hi hone chahiye.', 400);
      }
      updates.screenshots = shots;
    }
    if (Object.keys(updates).length === 0) {
      return err('Kuch bhi update karne ke liye nahi hai.', 400);
    }

    // Dynamic SET — column names sirf upar wale allowlist literals se aate hain.
    // screenshots jsonb hai, is liye us ka param ::jsonb cast ke saath jata hai.
    const cols = Object.keys(updates) as (keyof typeof updates)[];
    const sets = cols
      .map((c, i) => `"${c}" = $${i + 1}${c === 'screenshots' ? '::jsonb' : ''}`)
      .join(', ');
    const values = cols.map((c) =>
      c === 'screenshots' ? JSON.stringify(updates[c]) : updates[c],
    );
    const isRejected = row.status === 'rejected';
    const rows = await sql.query(
      `UPDATE apps SET ${sets}${isRejected ? `, status = 'pending', rejection_note = NULL` : ''} WHERE id = $${cols.length + 1} RETURNING *`,
      [...values, id],
    );
    const data = firstRow(rows as AppRow[]);
    if (!data) return err('App nahi mili.', 404);
    return NextResponse.json({
      ok: true,
      app: {
        id: data.id,
        name: data.name,
        developer: data.developer,
        version: data.version,
        category: data.category,
        description: data.description,
        icon_url: data.icon_url,
        screenshots: toStringArray(data.screenshots),
        apk_size: toNumber(data.apk_size),
        downloads: toNumber(data.downloads) ?? 0,
        status: data.status,
        rejection_note: data.rejection_note,
        replaces_id: data.replaces_id,
        created_at: data.created_at,
      },
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

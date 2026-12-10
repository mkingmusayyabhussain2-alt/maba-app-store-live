import { NextResponse } from 'next/server';
import { getSql, firstRow, singleRow } from '@/lib/db';
import { getSessionEmail, denyIfBanned, isAccountApproved } from '@/lib/auth';
import { toStringArray, type AppRow } from '@/lib/types';
import {
  APK_MAX_BYTES,
  validateApkPathname,
  validateImageBlobUrl,
  validateScreenshotUrls,
} from '@/lib/blob-paths';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/apps/mine/[id]/update — LIVE app ki nai update bhejo. JSON body:
 *   version (required, live version se alag), apk_pathname, apk_size,
 *   icon_url? (na dein to purana icon), screenshots? (na dein to purane 3),
 *   name?/developer?/category?/description? (na dein to purane).
 *
 * Model: update seedha live app ko NAHI badalti. Ye aik NAYI pending row
 * banti hai jis ki `replaces_id` live app ki id hoti hai. Owner approve
 * kare to transaction mein nayi row live ho jati hai (downloads purani
 * row se milte hain), purani row delete ho jati hai; reject kare to live
 * app jaisi thi waisi hi rehti hai. Aik waqt mein aik hi pending update
 * ho sakti hai — dusri bhejne se pehle pehli ka faisla hona zaroori hai.
 * Returns { ok: true, id, status: 'pending', replaces_id }.
 */
export async function POST(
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
    const liveRows = await sql`
      SELECT * FROM apps
      WHERE id = ${id} AND submitter_email = ${email} AND status = 'approved'
      LIMIT 1
    `;
    const live = firstRow(liveRows as AppRow[]);
    if (!live) {
      return err('Live app nahi mili — sirf live app ki update bheji ja sakti hai.', 404);
    }

    const pendingUpdate = await sql`
      SELECT id FROM apps
      WHERE replaces_id = ${id} AND status = 'pending'
      LIMIT 1
    `;
    if (firstRow(pendingUpdate)) {
      return err('Is app ki aik update pehle se review mein hai — us ka faisla hone ke baad nayi update bhejo.', 409);
    }

    const body = (await req.json().catch(() => null)) as {
      version?: unknown;
      apk_pathname?: unknown;
      apk_size?: unknown;
      icon_url?: unknown;
      screenshots?: unknown;
      name?: unknown;
      developer?: unknown;
      category?: unknown;
      description?: unknown;
    } | null;
    if (!body) return err('Update ki details nahi mili.', 400);

    const text = (v: unknown): string =>
      typeof v === 'string' ? v.trim() : '';
    const version = text(body.version);
    if (!version) return err('Naya version likhen.', 400);
    if (version === (live.version ?? '')) {
      return err('Naya version live version se alag hona chahiye.', 400);
    }

    const apkPathname = await validateApkPathname(body.apk_pathname, email);
    if (!apkPathname) {
      return err('APK upload nahi hui — pehle nayi APK upload karo phir submit karo.', 400);
    }
    const apkSize =
      typeof body.apk_size === 'number' && Number.isFinite(body.apk_size)
        ? Math.floor(body.apk_size)
        : 0;
    if (apkSize <= 0 || apkSize > APK_MAX_BYTES) {
      return err('APK ka size theek nahi hai (zyada se zyada 100 MB).', 400);
    }

    // Icon: na dein to purana; dein to apni icons/ folder ki image URL.
    let iconUrl = live.icon_url;
    if (body.icon_url !== undefined && body.icon_url !== null && body.icon_url !== '') {
      const checked = validateImageBlobUrl(body.icon_url, email, 'icons');
      if (!checked) return err('Icon theek nahi hai — pehle icon upload karo.', 400);
      iconUrl = checked;
    }

    // Screenshots: na dein to purane 3 (purane kam hon to 3 naye zaroori).
    const liveShots = toStringArray(live.screenshots);
    let screenshots: string[];
    if (body.screenshots === undefined || body.screenshots === null) {
      if (liveShots.length !== 3) {
        return err('Is app ke 3 screenshots nahi hain — update ke saath 3 screenshots zaroori hain.', 400);
      }
      screenshots = liveShots;
    } else {
      const checked = validateScreenshotUrls(body.screenshots, email);
      if (!checked) {
        return err('Screenshots badalne hon to 3 hi hone chahiye.', 400);
      }
      screenshots = checked;
    }

    const name = text(body.name) || live.name;
    const developer = text(body.developer) || live.developer;
    const category = text(body.category) || live.category;
    const description = text(body.description) || live.description;

    const rows = await sql.query(
      `INSERT INTO apps (
        name, developer, version, category, description, icon_url, apk_url,
        apk_size, status, submitter_email, proof_email, proof_phone,
        screenshots, replaces_id
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9, $10, $11, $12::jsonb, $13
      ) RETURNING id`,
      [
        name.slice(0, 100),
        developer ? developer.slice(0, 100) : null,
        version.slice(0, 50),
        category ? category.slice(0, 100) : null,
        description ? description.slice(0, 2000) : null,
        iconUrl,
        apkPathname,
        apkSize,
        email,
        live.proof_email,
        live.proof_phone,
        JSON.stringify(screenshots),
        live.id,
      ],
    );
    const insertedId = (singleRow(rows) as { id: string }).id;
    return NextResponse.json({
      ok: true,
      id: insertedId,
      status: 'pending',
      replaces_id: live.id,
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

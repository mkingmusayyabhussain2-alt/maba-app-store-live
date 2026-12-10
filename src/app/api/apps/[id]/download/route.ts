import { NextResponse } from 'next/server';
import { getSql, firstRow, toNumber } from '@/lib/db';
import { downloadFileName, getBlobUrlByPathname } from '@/lib/storage';
import { isSubmitterActivelyBanned } from '@/lib/auth';
import {
  availabilityKeyForApp,
  getVisitorCountry,
  isAllowedInCountry,
} from '@/lib/availability';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/apps/[id]/download — only APPROVED apps.
 * A banned submitter's app cannot be downloaded (404).
 * Visitor ke mulk mein na chalne wali app download nahi hoti (403) —
 * aur refused download par counter NAHI badhta.
 * Increments the download counter, then streams the APK bytes through
 * this server (the Blob URL is never exposed — `apk_url` stores only the
 * Blob pathname). If apk_url is already a full URL, it is used directly.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM apps WHERE id = ${id} AND status = 'approved' LIMIT 1
    `;
    const data = firstRow(rows);
    if (!data) return err('App nahi mili.', 404);

    const app = data as {
      package_name: string | null;
      apk_url: string | null;
      apk_size: number | null;
      downloads: number | null;
      submitter_email: string | null;
    };
    if (await isSubmitterActivelyBanned(app.submitter_email)) {
      return err('App nahi mili.', 404);
    }
    if (
      !(await isAllowedInCountry(
        availabilityKeyForApp({ package_name: app.package_name, id }),
        getVisitorCountry(req),
      ))
    ) {
      return err('Ye app aap ke mulk mein available nahi hai.', 403);
    }
    if (!app.apk_url) return err('Is app ki APK file maujood nahi.', 404);

    // Count the download (best-effort: a counter failure must not block the file).
    try {
      await sql`
        UPDATE apps SET downloads = ${(toNumber(app.downloads) ?? 0) + 1}
        WHERE id = ${id}
      `;
    } catch (e) {
      console.error('[download] counter update failed:', e);
    }

    if (/^https?:\/\//i.test(app.apk_url)) {
      return NextResponse.redirect(app.apk_url, 302);
    }

    const blobUrl = await getBlobUrlByPathname(app.apk_url);
    if (!blobUrl) {
      console.error('[download] blob not found for pathname:', app.apk_url);
      return err('Is app ki APK file maujood nahi.', 404);
    }

    let res: Response;
    try {
      res = await fetch(blobUrl);
    } catch (e) {
      console.error('[download] blob fetch failed:', e);
      return err('Is app ki APK file maujood nahi.', 404);
    }
    if (!res.ok || !res.body) {
      console.error('[download] blob fetch failed, status:', res.status);
      return err('Is app ki APK file maujood nahi.', 404);
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': `attachment; filename="${downloadFileName(app.apk_url)}"`,
    };
    const length = res.headers.get('content-length') ?? (app.apk_size != null ? String(app.apk_size) : null);
    if (length) headers['Content-Length'] = length;

    return new NextResponse(res.body, { status: 200, headers });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

import { NextResponse } from 'next/server';
import { getSql, firstRow } from '@/lib/db';
import { getSessionEmail, isOwnerEmail } from '@/lib/auth';
import { downloadFileName, getBlobUrlByPathname } from '@/lib/storage';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/releases/[id]/download — sirf owner ke liye.
 *
 * Review ke liye aayi hui (pending/rejected/approved — har haalat ki)
 * app ki APK owner yahan se download karke khud install/try kar sakta
 * hai, phir approve/reject kare. Public download route sirf approved
 * apps deta hai, is liye review wali APK wahan se nahi milti thi
 * (Musayyab ka masla 2026-12-26: "APK install karke try nahi kar pa
 * raha, review kaise karun").
 *
 * Download counter NAHI badhta — ye review hai, asal download nahi.
 * Blob URL bahir nahi jata; file isi server se stream hoti hai.
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    if (!isOwnerEmail(email)) {
      return err('Ye page sirf owner ke liye hai.', 403);
    }

    const { id } = await ctx.params;
    const sql = getSql();
    const rows = await sql`
      SELECT name, apk_url, apk_size FROM apps WHERE id = ${id} LIMIT 1
    `;
    const app = firstRow(rows) as {
      name: string | null;
      apk_url: string | null;
      apk_size: number | string | null;
    } | null;
    if (!app) return err('Release nahi mili.', 404);
    if (!app.apk_url) return err('Is app ki APK file maujood nahi.', 404);

    if (/^https?:\/\//i.test(app.apk_url)) {
      return NextResponse.redirect(app.apk_url, 302);
    }

    const blobUrl = await getBlobUrlByPathname(app.apk_url);
    if (!blobUrl) {
      console.error('[admin-download] blob not found for pathname:', app.apk_url);
      return err('Is app ki APK file maujood nahi.', 404);
    }

    let res: Response;
    try {
      res = await fetch(blobUrl);
    } catch (e) {
      console.error('[admin-download] blob fetch failed:', e);
      return err('Is app ki APK file maujood nahi.', 404);
    }
    if (!res.ok || !res.body) {
      console.error('[admin-download] blob fetch failed, status:', res.status);
      return err('Is app ki APK file maujood nahi.', 404);
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': `attachment; filename="${downloadFileName(app.apk_url)}"`,
      'Cache-Control': 'private, no-store',
    };
    const length =
      res.headers.get('content-length') ??
      (app.apk_size != null ? String(app.apk_size) : null);
    if (length) headers['Content-Length'] = length;

    return new NextResponse(res.body, { status: 200, headers });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

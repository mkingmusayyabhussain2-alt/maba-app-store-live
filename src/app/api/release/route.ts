import { NextResponse } from 'next/server';
import { getSql, singleRow } from '@/lib/db';
import { deleteBlobByPathname, deleteBlobByUrl } from '@/lib/storage';
import { getSessionEmail, denyIfBanned, isAccountApproved } from '@/lib/auth';
import { isValidEmail } from '@/lib/types';
import {
  APK_MAX_BYTES,
  validateApkPathname,
  validateImageBlobUrl,
  validateScreenshotUrls,
} from '@/lib/blob-paths';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/release — requires session + approved account. JSON body:
 *   name, developer, version, category, description, proof_email,
 *   proof_phone, apk_pathname, apk_size, icon_url?, screenshots (exactly 3),
 *   package_name? (optional — Android package, country control ke liye).
 *
 * APK (aur icon/screenshots) pehle browser se SEEDHA Vercel Blob par
 * upload hoti hai (client upload, /api/blob-upload token route) — Vercel
 * serverless ~4.5 MB body limit se bachne ke liye, kyun ke pehle poori APK
 * formData ke saath function se guzarti thi aur badi APKs submit hi nahi
 * hoti thi. Yahan sirf metadata aata hai; har pathname/URL sakhti se
 * validate hota hai (caller ki apni email ki folder + sahi type + APK ka
 * Blob mein maujood hona). DB mein APK ka sirf pathname store hota hai
 * (URL kahin expose nahi hoti — download /api/apps/[id]/download se
 * stream hota hai), icon/screenshots ki public URLs store hoti hain.
 * Screenshots EXACTLY 3 zaroori hain — kam ya zyada par 400.
 * Insert status='pending' ke saath hota hai.
 * Returns { ok: true, id, status: 'pending' }.
 */
export async function POST(req: Request) {
  try {
    const email = await getSessionEmail();
    if (!email) return err('Login karen.', 401);
    const banMsg = await denyIfBanned(email);
    if (banMsg) return err(banMsg, 403);
    if (!(await isAccountApproved(email))) {
      return err('Aap ka account abhi review mein hai. Approve hone ke baad app release kar sakenge.', 403);
    }

    const body = (await req.json().catch(() => null)) as {
      name?: unknown;
      developer?: unknown;
      version?: unknown;
      category?: unknown;
      description?: unknown;
      proof_email?: unknown;
      proof_phone?: unknown;
      apk_pathname?: unknown;
      apk_size?: unknown;
      icon_url?: unknown;
      screenshots?: unknown;
      package_name?: unknown;
    } | null;
    if (!body) return err('Form data nahi mili.', 400);

    const text = (v: unknown): string =>
      typeof v === 'string' ? v.trim() : '';
    const name = text(body.name);
    const developer = text(body.developer);
    const version = text(body.version);
    const category = text(body.category);
    const description = text(body.description);
    const proofEmail = text(body.proof_email);
    const proofPhone = text(body.proof_phone);

    if (!name) return err('App ka naam likhen.', 400);
    if (!proofEmail || !isValidEmail(proofEmail)) {
      return err('Sahi proof email likhen.', 400);
    }
    if (!proofPhone) return err('Proof phone number likhen.', 400);

    // ---- APK: client-uploaded pathname, caller ki folder, Blob mein maujood ----
    const apkPathname = await validateApkPathname(body.apk_pathname, email);
    if (!apkPathname) {
      return err('APK upload nahi hui — pehle APK upload karo phir submit karo.', 400);
    }
    const apkSize =
      typeof body.apk_size === 'number' && Number.isFinite(body.apk_size)
        ? Math.floor(body.apk_size)
        : 0;
    if (apkSize <= 0 || apkSize > APK_MAX_BYTES) {
      return err('APK ka size theek nahi hai (zyada se zyada 100 MB).', 400);
    }

    // ---- Icon (optional): caller ki icons/ folder ki image URL ----
    let iconUrl: string | null = null;
    if (body.icon_url !== undefined && body.icon_url !== null && body.icon_url !== '') {
      iconUrl = validateImageBlobUrl(body.icon_url, email, 'icons');
      if (!iconUrl) {
        return err('Icon theek nahi hai — pehle icon upload karo.', 400);
      }
    }

    // ---- Package name (optional): country control / block ki key ----
    // Dotted package, masalan com.example.app. Ghalat ho to 400 — khaali
    // ho to NULL (tab app ki id key banti hai).
    let packageName: string | null = null;
    const rawPackage = text(body.package_name);
    if (rawPackage) {
      if (
        rawPackage.length > 200 ||
        !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/.test(rawPackage)
      ) {
        return err('Package name theek nahi hai (masalan com.example.app).', 400);
      }
      packageName = rawPackage;
    }

    // ---- Screenshots: EXACTLY 3 zaroori ----
    const screenshots = validateScreenshotUrls(body.screenshots, email);
    if (!screenshots) {
      return err('3 screenshots zaroori hain — teeno select karo phir submit karo.', 400);
    }

    const sql = getSql();
    let insertedId: string;
    try {
      const rows = await sql.query(
        `INSERT INTO apps (
          name, developer, version, category, description, icon_url, apk_url,
          apk_size, status, submitter_email, proof_email, proof_phone, screenshots,
          package_name
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9, $10, $11, $12::jsonb, $13
        ) RETURNING id`,
        [
          name.slice(0, 100),
          developer.slice(0, 100) || null,
          version.slice(0, 50) || null,
          category.slice(0, 100) || null,
          description.slice(0, 2000) || null,
          iconUrl,
          apkPathname,
          apkSize,
          email,
          proofEmail,
          proofPhone.slice(0, 30),
          JSON.stringify(screenshots),
          packageName,
        ],
      );
      insertedId = (singleRow(rows) as { id: string }).id;
    } catch (e) {
      // Insert fail ho to orphan blobs saaf karne ki koshish (best-effort).
      await deleteBlobByPathname(apkPathname);
      if (iconUrl) await deleteBlobByUrl(iconUrl);
      for (const u of screenshots) await deleteBlobByUrl(u);
      throw e;
    }

    return NextResponse.json({
      ok: true,
      id: insertedId,
      status: 'pending',
    });
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    return serverError(e);
  }
}

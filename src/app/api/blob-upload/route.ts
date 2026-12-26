import { NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { getSessionEmail, denyIfBanned, isAccountApproved } from '@/lib/auth';
import { ALLOWED_IMAGE_TYPES, APK_MAX_BYTES, IMAGE_MAX_BYTES } from '@/lib/blob-paths';
import { err, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * POST /api/blob-upload — client-side direct Blob upload ka token route.
 *
 * Browser `upload()` (lib/blob-upload.ts) pehle yahan token mangta hai.
 * Har token request par session + account check hoti hai, aur pathname
 * sakhti se validate hota hai:
 * - `apks/<session-email>/….apk` — max 100 MB, random suffix (URL andaza
 *   nahi lagaya ja sakta), sirf APK content type.
 * - `icons/<session-email>/…` aur `screenshots/<session-email>/…` — sirf
 *   images, max 5 MB.
 * Koi bhi aur pathname reject ho jata hai — client apni marzi se kisi aur
 * ki folder mein ya kisi aur type ki file nahi chadha sakta.
 *
 * onUploadCompleted nahi hai — upload ka jawab (url + pathname) client ko
 * seedha milta hai, aur /api/release (ya update) route submit karte waqt
 * pathname/URL dobara validate karta hai.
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

    const body = (await req.json().catch(() => null)) as HandleUploadBody | null;
    if (!body) return err('Upload request theek nahi hai.', 400);

    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        const parts = pathname.split('/');
        if (parts.length !== 3) {
          throw new Error('Upload path theek nahi hai.');
        }
        const [kind, owner, file] = parts;
        if (owner !== email || !file || file.includes('..')) {
          throw new Error('Upload path theek nahi hai.');
        }
        if (kind === 'apks') {
          if (!file.toLowerCase().endsWith('.apk')) {
            throw new Error('Sirf .apk file upload karen.');
          }
          return {
            allowedContentTypes: ['application/vnd.android.package-archive'],
            maximumSizeInBytes: APK_MAX_BYTES,
            addRandomSuffix: true,
          };
        }
        if (kind === 'icons' || kind === 'screenshots') {
          return {
            allowedContentTypes: ALLOWED_IMAGE_TYPES,
            maximumSizeInBytes: IMAGE_MAX_BYTES,
          };
        }
        throw new Error('Upload path theek nahi hai.');
      },
    });
    return NextResponse.json(jsonResponse);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Missing environment variable')) {
      return err('Server ki setting mukammal nahi. Owner se rabta karen.', 500);
    }
    // onBeforeGenerateToken ki validation wajah user ko waisi hi dikhao —
    // pehle ye generic 500 ban jati thi aur asal wajah chhup jati thi
    // ("APK submit nahi ho rahi", pata nahi kyun).
    if (
      e instanceof Error &&
      (e.message === 'Upload path theek nahi hai.' ||
        e.message === 'Sirf .apk file upload karen.')
    ) {
      return err(e.message, 400);
    }
    return serverError(e);
  }
}

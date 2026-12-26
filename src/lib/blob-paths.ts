/**
 * Client-side direct Blob upload ki server-side validation — server only.
 *
 * APK ab browser se seedha Vercel Blob par jata hai (bypass Vercel
 * serverless ~4.5 MB body limit), is liye client jo pathname/URL bhejta
 * hai us par bilkul bharosa nahi — har value yahan check hoti hai:
 * - Pathname/URL hamesha caller ki apni email ke folder mein ho
 *   (`apks/<email>/…`, `icons/<email>/…`, `screenshots/<email>/…`).
 * - APK sirf .apk, images sirf PNG/JPG/WEBP/GIF.
 * - APK ka pathname Blob mein maujood bhi ho (fake pathname se row nahi banegi).
 *
 * Kabhi bhi is file ko client component se import na karen.
 */
import { getBlobUrlByPathname, isBlobUrl } from './storage';

export const APK_MAX_BYTES = 100 * 1024 * 1024;
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'gif'];

/** Pathname mein `..` ya khali segment nahi hona chahiye. */
function isCleanPath(pathname: string): boolean {
  if (!pathname || pathname.includes('..')) return false;
  return pathname.split('/').every((seg) => seg.length > 0);
}

/**
 * `<kind>/<email>/<file>` — kind apks/icons/screenshots, email session wali.
 * Returns the file segment, or null when the pathname is not the caller's own.
 */
export function ownBlobPath(
  pathname: string | null | undefined,
  email: string,
  kind: 'apks' | 'icons' | 'screenshots',
): string | null {
  if (typeof pathname !== 'string' || !isCleanPath(pathname)) return null;
  const prefix = `${kind}/${email}/`;
  if (!pathname.startsWith(prefix)) return null;
  const file = pathname.slice(prefix.length);
  if (!file || file.includes('/')) return null;
  return file;
}

/** APK pathname: apks/<email>/….apk + Blob mein maujood ho. */
export async function validateApkPathname(
  pathname: unknown,
  email: string,
): Promise<string | null> {
  if (typeof pathname !== 'string') return null;
  const file = ownBlobPath(pathname, email, 'apks');
  if (!file || !file.toLowerCase().endsWith('.apk')) return null;
  // Upload ke foran baad Blob list mein file kabhi kabhi der se nazar
  // ati hai — aik dafa na mile to submit reject karne ki jagah thodi
  // der ruk kar dobara dekho.
  for (let attempt = 0; attempt < 3; attempt++) {
    const url = await getBlobUrlByPathname(pathname);
    if (url) return pathname;
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  return null;
}

/**
 * Public image Blob URL: hamari Blob URL ho, <prefix>/<email>/ ke neeche ho,
 * aur image extension ho. Returns the URL, or null.
 */
export function validateImageBlobUrl(
  url: unknown,
  email: string,
  kind: 'icons' | 'screenshots',
): string | null {
  if (typeof url !== 'string' || !isBlobUrl(url)) return null;
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    return null;
  }
  const file = ownBlobPath(path, email, kind);
  if (!file) return null;
  const ext = file.split('.').pop()?.toLowerCase() || '';
  if (!IMAGE_EXTS.includes(ext)) return null;
  return url;
}

/** Screenshots: EXACTLY 3, har aik apni screenshots/ folder ki image URL ho. */
export function validateScreenshotUrls(
  urls: unknown,
  email: string,
): string[] | null {
  if (!Array.isArray(urls) || urls.length !== 3) return null;
  const checked = urls.map((u) => validateImageBlobUrl(u, email, 'screenshots'));
  if (checked.some((u) => u === null)) return null;
  return checked as string[];
}

/**
 * Vercel Blob storage — server only.
 *
 * Supabase Storage buckets ki jagah:
 * - avatars / icons — PUBLIC. Blob URL seedha DB mein store hoti hai
 *   (avatar_url / icon_url), UI use seedha dikhata hai.
 * - apks — URL kahin expose nahi hoti. DB mein sirf pathname store hota
 *   hai (pehle Supabase path jaisa), download route file ko Blob se
 *   fetch kar ke server se stream karta hai. `addRandomSuffix: true`
 *   ki wajah se APK ka URL andaza nahi lagaya ja sakta.
 *
 * Blob SDK token (BLOB_READ_WRITE_TOKEN) env se khud parhta hai.
 * Kabhi bhi is file ko client component se import na karen.
 */
import { put, del, list } from '@vercel/blob';

const BLOB_HOST = '.public.blob.vercel-storage.com';

/** True when the URL is one of our Vercel Blob files. */
export function isBlobUrl(url: string | null | undefined): boolean {
  return Boolean(url && url.includes(BLOB_HOST));
}

/**
 * Bytes upload karo. Returns { url, pathname }.
 * - Public files (avatar/icon): `url` DB mein store karo.
 * - APK: `pathname` DB mein store karo (url kahin mat bhejo).
 * `randomSuffix` true ho to final pathname mein random suffix lag jata hai.
 */
export async function uploadBlobFile(
  path: string,
  data: Buffer,
  contentType: string,
  randomSuffix = false,
): Promise<{ url: string; pathname: string }> {
  const blob = await put(path, data, {
    access: 'public',
    contentType,
    addRandomSuffix: randomSuffix,
  });
  return { url: blob.url, pathname: blob.pathname };
}

/**
 * Blob ko us ke URL se delete karo. Sirf Blob URLs par chalta hai —
 * legacy (Supabase) URLs ko chherta nahi, woh dead storage mein orphan
 * reh jati hain (delete karne ka rasta ab nahi).
 */
export async function deleteBlobByUrl(url: string | null | undefined): Promise<void> {
  if (!isBlobUrl(url)) return;
  await del(url as string);
}

/** Stored APK pathname se us ka Blob URL dhoondho (download route ke liye). */
export async function getBlobUrlByPathname(pathname: string): Promise<string | null> {
  const { blobs } = await list({ prefix: pathname, limit: 1 });
  const found = blobs.find((b) => b.pathname === pathname);
  return found ? found.url : null;
}

/** Stored pathname se download karne layak file naam (timestamp prefix hata kar). */
export function downloadFileName(pathname: string): string {
  const base = pathname.split('/').pop() || 'app.apk';
  return base.replace(/^\d+-/, '') || base;
}

/** Stored APK pathname se Blob delete karo (orphan cleanup ke liye). */
export async function deleteBlobByPathname(pathname: string | null | undefined): Promise<void> {
  if (!pathname) return;
  const url = await getBlobUrlByPathname(pathname);
  if (url) await del(url);
}

/**
 * Client-side direct Blob upload — client components ke liye.
 *
 * APK (aur icon/screenshots) browser se seedha Vercel Blob par jati hai —
 * Vercel serverless function ke ~4.5 MB body limit se bachne ke liye.
 * Token `/api/blob-upload` se aata hai (server wahan pathname, size aur
 * type validate karta hai). `upload()` ka jawab (url + pathname) wapas
 * milta hai — APK ke liye hamesha RETURNED pathname use karo, kyun ke
 * server random suffix lagata hai.
 *
 * Is file mein sirf client-safe code hai — kabhi server lib (storage/db)
 * import na karo.
 */
import { upload } from '@vercel/blob/client';

export type BlobKind = 'apks' | 'icons' | 'screenshots';

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'file';
}

export interface UploadedBlob {
  url: string;
  pathname: string;
}

/**
 * File ko seedha Blob par upload karo. `onProgress` ko 0-100 percentage
 * milta hai (APK ke liye progress dikhane ke liye).
 */
export async function uploadToBlob(
  kind: BlobKind,
  email: string,
  file: File,
  onProgress?: (percentage: number) => void,
): Promise<UploadedBlob> {
  const stamp = Date.now();
  const pathname = `${kind}/${email}/${stamp}-${sanitizeFileName(file.name)}`;
  const blob = await upload(pathname, file, {
    access: 'public',
    handleUploadUrl: '/api/blob-upload',
    // Android par .apk ka file.type aksar khaali ya
    // application/octet-stream hota hai, aur token route sirf APK
    // content type qabool karta hai — ghalat type par upload reject ho
    // jata tha ("APK release nahi ho rahi"). APK ke liye type fix karo.
    contentType:
      kind === 'apks'
        ? 'application/vnd.android.package-archive'
        : file.type || undefined,
    // Bari APK tukron mein parallel upload ho, fail hissa dobara try ho —
    // slow mobile net par poori upload dobara shuru nahi hoti.
    multipart: kind === 'apks' && file.size > 10 * 1024 * 1024,
    onUploadProgress: ({ percentage }) => {
      if (onProgress) onProgress(Math.round(percentage));
    },
  });
  return { url: blob.url, pathname: blob.pathname };
}

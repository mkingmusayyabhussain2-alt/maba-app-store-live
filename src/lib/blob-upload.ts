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
import { prepareImage } from './image-prep';

export type BlobKind = 'apks' | 'icons' | 'screenshots';

// Server wali hadein (src/lib/blob-paths.ts) — yahan pehle hi check karke
// saaf wajah bata do, taake upload aadhe raste ja kar khamoshi se na ruke.
const APK_MAX_BYTES = 100 * 1024 * 1024;
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'file';
}

export interface UploadedBlob {
  url: string;
  pathname: string;
}

function mb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

/**
 * Token route se pehle khud poochho ke upload ki ijazat hai ya nahi.
 *
 * Wajah (2026-12-26, "APK phir submit nahi ho rahi"): @vercel/blob ka
 * `upload()` token route ki asal wajah (login khatam, account review,
 * ban, ghalat path) phenk deta hai aur sirf "Failed to retrieve the
 * client token" deta hai — user ko samajh hi nahi ata kyun ruka.
 * Yahan wahi request pehle khud bhejte hain; server mana kare to us ka
 * Roman Urdu message seedha user ko dikhta hai. Ijazat mil jaye to asal
 * upload `upload()` se hota hai (wo token dobara le leta hai, koi nuqsan
 * nahi).
 */
async function checkUploadAllowed(pathname: string, multipart: boolean): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api/blob-upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        type: 'blob.generate-client-token',
        payload: { pathname, clientPayload: null, multipart },
      }),
    });
  } catch {
    throw new Error(
      'Internet nahi mil raha — connection check karke dobara try karo.',
    );
  }
  if (res.ok) return;
  let wajah = '';
  try {
    const data: unknown = await res.json();
    if (data && typeof data === 'object') {
      const d = data as Record<string, unknown>;
      if (typeof d.error === 'string') wajah = d.error;
    }
  } catch {
    // JSON nahi aya — neeche aam message jayega.
  }
  if (res.status === 401) {
    throw new Error('Login khatam ho gaya hai — pehle dobara login karo, phir app submit karo.');
  }
  throw new Error(
    wajah || `Upload ki ijazat nahi mili (server jawab ${res.status}). Thodi der baad dobara try karo.`,
  );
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
  const label = kind === 'apks' ? 'APK' : kind === 'icons' ? 'Icon' : 'Screenshot';
  if (!file || file.size <= 0) {
    throw new Error(`${label} file khaali hai — sahi file dobara select karo.`);
  }
  if (kind === 'apks' && file.size > APK_MAX_BYTES) {
    throw new Error(
      `APK bohat bari hai (${mb(file.size)} MB) — zyada se zyada 100 MB ki APK submit ho sakti hai.`,
    );
  }
  // Icon/screenshot pehle chhoti + sahi type/extension wali banao —
  // phone ki bari tasveer 5 MB had se takrati thi aur Android picker
  // kabhi type khaali / naam baghair extension ke deta tha, jis se
  // upload reject ho jata tha ("APK release nahi ho rahi").
  const ready =
    kind === 'apks'
      ? file
      : await prepareImage(file, kind === 'icons' ? 256 : 720);
  if (kind !== 'apks') {
    if (ready.size > IMAGE_MAX_BYTES) {
      throw new Error(
        `${label} bohat bara hai (${mb(ready.size)} MB) aur chhota bhi nahi ho saka — koi aur chhoti tasveer select karo.`,
      );
    }
    if (ready.type && !ALLOWED_IMAGE_TYPES.includes(ready.type)) {
      throw new Error(
        `${label} ki type (${ready.type}) nahi chalegi — PNG ya JPG tasveer select karo.`,
      );
    }
  }
  const stamp = Date.now();
  let safeName = sanitizeFileName(ready.name);
  if (kind === 'apks' && !safeName.toLowerCase().endsWith('.apk')) {
    safeName += '.apk';
  }
  const pathname = `${kind}/${email}/${stamp}-${safeName}`;
  // Bari APK tukron mein parallel upload ho, fail hissa dobara try ho —
  // slow mobile net par poori upload dobara shuru nahi hoti.
  const multipart = kind === 'apks' && ready.size > 10 * 1024 * 1024;

  // Pehle ijazat ki wajah saaf kar lo (login/review/ban/path) — ye fail
  // ho to retry ka faida nahi, message seedha user ko jata hai.
  await checkUploadAllowed(pathname, multipart);

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (attempt > 0 && onProgress) onProgress(0);
      const blob = await upload(pathname, ready, {
        access: 'public',
        handleUploadUrl: '/api/blob-upload',
        // Android par .apk ka file.type aksar khaali ya
        // application/octet-stream hota hai, aur token route sirf APK
        // content type qabool karta hai — ghalat type par upload reject ho
        // jata tha ("APK release nahi ho rahi"). APK ke liye type fix karo.
        contentType:
          kind === 'apks'
            ? 'application/vnd.android.package-archive'
            : ready.type || undefined,
        multipart,
        onUploadProgress: ({ percentage }) => {
          if (onProgress) onProgress(Math.round(percentage));
        },
      });
      return { url: blob.url, pathname: blob.pathname };
    } catch (e) {
      lastError = e;
      // Mobile net par ek jhatka aam hai — ek dafa khud dobara try karo,
      // user ko poora form dobara na bharna pare.
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
  const wajah = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(
    `${label} upload nahi ho saki: ${wajah}. Internet check karke dobara try karo.`,
  );
}

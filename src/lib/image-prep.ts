/**
 * Client-side tasveer tayyar karna — phone ki bari photo/screenshot
 * upload se pehle chhoti kar do.
 *
 * Wajah (2026-12-26, "account par picture nahi lag rahi" /
 * "APK release nahi ho rahi"): phone ki asal photo aksar 4-8 MB
 * hoti hai. Account photo FormData se serverless function se
 * guzarti hai jis ki body limit ~4.5 MB hai — bari photo wahan
 * 413 par ruk jati thi. Screenshots/icon Blob par jate hain lekin
 * wahan 5 MB ki had hai, aur Android picker kabhi file.type
 * khaali ya naam baghair extension ke deta hai jis se validation
 * reject kar deti thi.
 *
 * Ye helper tasveer ko canvas par resize karke JPEG bana deta hai
 * (sahi type + .jpg naam ke saath). Chhoti, sahi type wali file
 * waisi hi wapas milti hai. Decode na ho sake (masalan HEIC) to
 * asal file wapas — server phir saaf error dega.
 */

const OK_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const OK_EXTS = ["png", "jpg", "jpeg", "webp", "gif"];
const SAFE_BYTES = 3.5 * 1024 * 1024;
// Compression sakht (2026-12-26, Musayyab: "compress kar do, server par
// load kam pare"): ab har tasveer maxDim tak resize + JPEG quality 0.78
// par save hoti hai — pehle 3.5 MB se chhoti tasveer waisi hi chali jati
// thi, is liye Blob par bari files pari theen. Sirf bohat chhoti file
// (150 KB se kam, sahi type ke saath) waisi hi jati hai.
const TINY_BYTES = 150 * 1024;
const JPEG_QUALITY = 0.78;
// Kuch phone/WebView par createImageBitmap ya canvas.toBlob kabhi jawab
// hi nahi deta — submit wahan hamesha ke liye atak jata tha ("APK submit
// nahi ho rahi", koi error bhi nahi). Had laga do: waqt par jawab na aye
// to asal file wapas, upload aage barhe ga aur zaroorat par saaf error aye ga.
const PREP_TIMEOUT_MS = 10_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("tasveer tayyar karne mein der lagi")), ms),
    ),
  ]);
}

function extOf(name: string): string {
  return name.split(".").pop()?.toLowerCase() || "";
}

export async function prepareImage(
  file: File,
  maxDim: number,
): Promise<File> {
  const typeOk = OK_TYPES.includes(file.type);
  const extOk = OK_EXTS.includes(extOf(file.name));
  if (typeOk && extOk && file.size <= TINY_BYTES) return file;
  // GIF animation resize se toot jayegi — chhoti GIF waisi hi bhejo.
  if (file.type === "image/gif" && file.size <= SAFE_BYTES) return file;

  try {
    const bitmap = await withTimeout(createImageBitmap(file), PREP_TIMEOUT_MS);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    // JPEG mein transparency nahi hoti — peeche safed bhar do.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await withTimeout(
      new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
      ),
      PREP_TIMEOUT_MS,
    );
    if (!blob) return file;
    const base =
      file.name.replace(/\.[^.]*$/, "").replace(/[^a-zA-Z0-9._-]/g, "_") ||
      "tasveer";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

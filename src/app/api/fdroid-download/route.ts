import { err, serverError } from "@/lib/http";
import { getFdroidApps } from "@/lib/fdroid";
import {
  getAllCountryAllowLists,
  getBlockedPackages,
  getVisitorCountry,
  isAllowedByAllowLists,
  resolveFdroidPackageForApk,
} from "@/lib/availability";

export const dynamic = "force-dynamic";

/**
 * GET /api/fdroid-download?apk=<file.apk>
 * APK ko F-Droid repo se SERVER SIDE fetch kar ke user ko stream karta hai —
 * download HAMARE domain se hota hai. Koi redirect nahi, koi f-droid.org
 * link user ko nahi diya jata. `apk` sirf aik saaf file naam ho sakta hai
 * (koi slash, `..` ya URL allowed nahi).
 */
const FDROID_REPO = "https://f-droid.org/repo";
const IZZY_REPO = "https://apt.izzysoft.de/fdroid/repo";
const APK_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.apk$/;

export async function GET(req: Request) {
  try {
    const apk = new URL(req.url).searchParams.get("apk") ?? "";
    if (!APK_NAME.test(apk) || apk.includes("..")) {
      return err("Ghalat APK naam.", 400);
    }
    // Blocked ya visitor ke mulk mein na chalne wali app download nahi
    // hoti. Package resolve na ho to fail open (allow) — purani APK
    // naam jo catalog mein nahi, woh download hoti rahe.
    const { apps } = await getFdroidApps();
    const pkg = resolveFdroidPackageForApk(apk, apps);
    if (pkg) {
      // Dono check aik saath + cached allow-lists (pehle har download par
      // alag uncached Neon query chalti thi — download shuru hi dair se
      // hota tha).
      const country = getVisitorCountry(req);
      const [blocked, allowLists] = await Promise.all([
        getBlockedPackages(),
        country ? getAllCountryAllowLists() : Promise.resolve(null),
      ]);
      if (blocked.has(pkg)) {
        return err("Ye app band kar di gayi hai.", 403);
      }
      if (allowLists && !isAllowedByAllowLists(allowLists, pkg, country)) {
        return err("Ye app aap ke mulk mein available nahi hai.", 403);
      }
    }
    // APK kis repo ki hai catalog se pata karo; purani/unknown file ke
    // liye pehle main repo, 404 aaye to doosri repo try karo.
    const owner = apps.find((a) => a.apk === apk);
    const primary = owner?.repo === "izzy" ? IZZY_REPO : FDROID_REPO;
    const secondary = primary === IZZY_REPO ? FDROID_REPO : IZZY_REPO;
    // Range aage bhejo taake ruka hua download wahin se aage barhe
    // (resume) aur % ring ko sahi total mile. cache:"no-store" zaroori
    // hai — warna Next bari APK ko Data Cache mein daalne ki koshish
    // kar sakta hai, jis se download slow/fail hota hai.
    const range = req.headers.get("range");
    const upstreamHeaders: Record<string, string> = {
      "User-Agent": "MABA-App-Store/1.0",
    };
    if (range) upstreamHeaders["Range"] = range;
    let upstream = await fetch(`${primary}/${apk}`, {
      headers: upstreamHeaders,
      cache: "no-store",
    });
    if (upstream.status === 404) {
      upstream = await fetch(`${secondary}/${apk}`, {
        headers: upstreamHeaders,
        cache: "no-store",
      });
    }
    if ((!upstream.ok && upstream.status !== 206) || !upstream.body) {
      return err(
        "APK nahi mili.",
        upstream.status === 404 ? 404 : 502,
      );
    }
    const headers = new Headers();
    headers.set(
      "Content-Type",
      "application/vnd.android.package-archive",
    );
    headers.set("Content-Disposition", `attachment; filename="${apk}"`);
    headers.set("Accept-Ranges", "bytes");
    const len = upstream.headers.get("content-length");
    if (len) {
      headers.set("Content-Length", len);
    } else if (!range && owner?.size) {
      // Upstream length na de to catalog wala size do — % ring ke liye
      // total zaroori hai, warna ring andaze se ghoomti rehti hai.
      headers.set("Content-Length", String(owner.size));
    }
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) headers.set("Content-Range", contentRange);
    const etag = upstream.headers.get("etag");
    if (etag) headers.set("ETag", etag);
    const lastModified = upstream.headers.get("last-modified");
    if (lastModified) headers.set("Last-Modified", lastModified);
    // APK file naam version ke saath hota hai (badalta nahi) — browser +
    // CDN 1 ghanta cache karen, dobara download foran ho. Range jawab
    // (206) CDN cache nahi karta.
    headers.set("Cache-Control", "public, max-age=86400");
    if (!range && upstream.status === 200) {
      headers.set(
        "Vercel-CDN-Cache-Control",
        "public, s-maxage=86400, stale-while-revalidate=86400",
      );
    }
    // Body ko stream kar ke bhejo — poori file memory mein nahi aati.
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (e) {
    return serverError(e);
  }
}

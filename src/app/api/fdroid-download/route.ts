import { err, serverError } from "@/lib/http";
import { getFdroidApps } from "@/lib/fdroid";
import {
  getBlockedPackages,
  getVisitorCountry,
  isAllowedInCountry,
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
      const blocked = await getBlockedPackages();
      if (blocked.has(pkg)) {
        return err("Ye app band kar di gayi hai.", 403);
      }
      if (!(await isAllowedInCountry(pkg, getVisitorCountry(req)))) {
        return err("Ye app aap ke mulk mein available nahi hai.", 403);
      }
    }
    // APK kis repo ki hai catalog se pata karo; purani/unknown file ke
    // liye pehle main repo, 404 aaye to doosri repo try karo.
    const owner = apps.find((a) => a.apk === apk);
    const primary = owner?.repo === "izzy" ? IZZY_REPO : FDROID_REPO;
    const secondary = primary === IZZY_REPO ? FDROID_REPO : IZZY_REPO;
    let upstream = await fetch(`${primary}/${apk}`, {
      headers: { "User-Agent": "MABA-App-Store/1.0" },
    });
    if (upstream.status === 404) {
      upstream = await fetch(`${secondary}/${apk}`, {
        headers: { "User-Agent": "MABA-App-Store/1.0" },
      });
    }
    if (!upstream.ok || !upstream.body) {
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
    const len = upstream.headers.get("content-length");
    if (len) headers.set("Content-Length", len);
    headers.set("Cache-Control", "public, max-age=3600");
    // Body ko stream kar ke bhejo — poori file memory mein nahi aati.
    return new Response(upstream.body, { status: 200, headers });
  } catch (e) {
    return serverError(e);
  }
}

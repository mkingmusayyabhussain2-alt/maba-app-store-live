import { NextResponse } from "next/server";
import {
  fdroidCategories,
  filterByCategory,
  getFdroidApps,
  searchFdroidApps,
  sortFdroidApps,
  type FdroidSort,
} from "@/lib/fdroid";
import { filterFdroidApps, getVisitorCountry } from "@/lib/availability";
import { err } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/fdroid?q=&limit=&package=&category=&sort=&small=&packages=
 * F-Droid apps ki list — server-side index se (browser F-Droid ko
 * seedha call nahi karta). Default 60 apps, zyada se zyada 100.
 * `package=<package-name>` se ek app ki detail milti hai.
 * `category=` se category filter, `sort=name|newest|smallest|largest`
 * se tartib, `small=1` se sirf chhoti apps (<10 MB), `packages=a,b,c`
 * se wishlist ki apps (di gayi tartib mein).
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const pkg = url.searchParams.get("package") ?? "";
    const { apps: allApps, source, updatedAt } = await getFdroidApps();
    // Blocked packages + visitor ke mulk mein na chalne wali apps yahin
    // nikal jati hain — is ke baad har cheez (detail, wishlist, search,
    // category counts) sirf FILTERED list se banti hai, is liye homepage
    // ki curated rows ko alag se kuch nahi karna parta.
    const apps = await filterFdroidApps(allApps, getVisitorCountry(req));
    // List har ghante badalti hai; CDN 5 minute cache kare, phir bhi
    // stale jawab de sakta hai jab tak taaza data aa raha ho.
    const cacheHeaders = {
      "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
    };
    if (pkg) {
      const app = apps.find((a) => a.package === pkg);
      if (!app) return err("App nahi mili.", 404);
      return NextResponse.json({ app, source }, { headers: cacheHeaders });
    }
    const packagesParam = url.searchParams.get("packages") ?? "";
    if (packagesParam.trim()) {
      // Wishlist / recently-viewed: di gayi tartib mein wohi apps do.
      const wanted = packagesParam
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean)
        .slice(0, 50);
      const byPackage = new Map(apps.map((a) => [a.package, a]));
      const picked = wanted
        .map((p) => byPackage.get(p))
        .filter((a): a is NonNullable<typeof a> => Boolean(a));
      return NextResponse.json(
        { apps: picked, total: picked.length, source },
        { headers: cacheHeaders },
      );
    }
    const q = url.searchParams.get("q") ?? "";
    const category = url.searchParams.get("category") ?? "";
    const sortRaw = url.searchParams.get("sort") ?? "";
    const sort: FdroidSort =
      sortRaw === "newest" ||
      sortRaw === "smallest" ||
      sortRaw === "largest" ||
      sortRaw === "name"
        ? sortRaw
        : "name";
    const smallOnly = url.searchParams.get("small") === "1";
    const limitRaw = Number(url.searchParams.get("limit") ?? "60");
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(Math.floor(limitRaw), 1), 100)
      : 60;
    let filtered = searchFdroidApps(apps, q);
    filtered = filterByCategory(filtered, category);
    if (smallOnly) filtered = filtered.filter((a) => a.size < 10 * 1024 * 1024);
    filtered = sortFdroidApps(filtered, sort);
    return NextResponse.json(
      {
        apps: filtered.slice(0, limit),
        total: filtered.length,
        source,
        updatedAt: new Date(updatedAt).toISOString(),
        categories: fdroidCategories(apps),
      },
      { headers: cacheHeaders },
    );
  } catch (e) {
    console.error("[fdroid] list failed:", e);
    return err("Apps load nahi ho sakein. Dobara try karo.", 502);
  }
}

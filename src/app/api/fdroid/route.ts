import { NextResponse } from "next/server";
import {
  fdroidCategories,
  filterByCategory,
  getFdroidApps,
  sortFdroidApps,
  type FdroidSort,
} from "@/lib/fdroid";
import { filterFdroidApps, getVisitorCountry } from "@/lib/availability";
import type { FdroidApp } from "@/lib/fdroid";
import { err } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * List jawab halka rakho: screenshots/permissions/versions sirf detail
 * page (package=) ko chahiyein. List rows inhein istemal nahi kartin,
 * aur 60 apps par ye teen fields payload ka ~60% thay (71 KB -> ~26 KB).
 */
function slimApp(app: FdroidApp) {
  const { screenshots, permissions, versions, ...rest } = app;
  void screenshots; void permissions; void versions;
  return rest;
}

/**
 * Filtered list + category counts ka chhota in-instance cache (10 min).
 * Homepage aik saath 5-6 catalog fetches bhejta hai; har fetch par poori
 * 5,653 apps filter + categories ginna CPU khata tha. Blocked/country
 * tabdeeli zyada se zyada 10 minute mein nazar aayegi (availability
 * cache pehle hi 1 ghante ka hai, ye us se zyada purana nahi karta).
 */
let listCache: {
  key: string;
  at: number;
  apps: FdroidApp[];
  categories: { name: string; count: number }[];
  byPackage: Map<string, FdroidApp>;
  haystacks: Map<string, string[]>;
  sorted: Partial<Record<FdroidSort, FdroidApp[]>>;
} | null = null;
// 60 minute: availability (blocked/country) cache pehle hi 1 ghante ka
// hai, is liye ye us se zyada purana jawab nahi deta — lekin garam
// instance par har request ka filter/categories/map dobara nahi banta.
const LIST_CACHE_MS = 60 * 60 * 1000;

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
    const country = getVisitorCountry(req);
    const cacheKey = `${source}:${updatedAt}:${country ?? "-"}`;
    let apps: FdroidApp[];
    let categories: { name: string; count: number }[];
    if (
      !listCache ||
      listCache.key !== cacheKey ||
      Date.now() - listCache.at >= LIST_CACHE_MS
    ) {
      apps = await filterFdroidApps(allApps, country);
      categories = fdroidCategories(apps);
      listCache = {
        key: cacheKey,
        at: Date.now(),
        apps,
        categories,
        byPackage: new Map(apps.map((a) => [a.package, a])),
        // Search ke liye lowercase text aik dafa banao — har request par
        // 5,653 apps ke name/package/summary dobara lowercase na hon.
        haystacks: new Map(
          apps.map((a) => [
            a.package,
            [
              a.name.toLowerCase(),
              a.package.toLowerCase(),
              a.summary.toLowerCase(),
            ],
          ]),
        ),
        sorted: {},
      };
    } else {
      apps = listCache.apps;
      categories = listCache.categories;
    }
    const cacheEntry = listCache;
    // Catalog snapshot dinon tak nahi badalta — CDN 1 ghanta cache kare,
    // phir stale jawab dete hue background mein taaza le aaye.
    // NOTE: force-dynamic ke saath Next Cache-Control se s-maxage hata
    // deta tha (live par sirf "public" aata tha, har request CDN MISS) —
    // is liye Vercel-CDN-Cache-Control alag se diya hai, jo edge parh
    // kar client jawab se hata deta hai.
    const cacheHeaders = {
      "Cache-Control": "public, max-age=0, s-maxage=21600, stale-while-revalidate=86400",
      "Vercel-CDN-Cache-Control":
        "public, s-maxage=21600, stale-while-revalidate=86400",
      "CDN-Cache-Control":
        "public, s-maxage=21600, stale-while-revalidate=86400",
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
      const picked = wanted
        .map((p) => cacheEntry.byPackage.get(p))
        .filter((a): a is NonNullable<typeof a> => Boolean(a));
      return NextResponse.json(
        { apps: picked.map(slimApp), total: picked.length, source },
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
    // Sort ki hui poori list garam instance par cache rakho, phir
    // filter usi tartib mein karo (filter tartib nahi badalta) — har
    // request par 5,653 apps ki copy + sort nahi hoti.
    let base = cacheEntry.sorted[sort];
    if (!base) {
      base = sortFdroidApps(apps, sort);
      cacheEntry.sorted[sort] = base;
    }
    const needle = q.trim().toLowerCase();
    let filtered = needle
      ? base.filter((a) =>
          (cacheEntry.haystacks.get(a.package) ?? []).some((h) =>
            h.includes(needle),
          ),
        )
      : base;
    filtered = filterByCategory(filtered, category);
    if (smallOnly) filtered = filtered.filter((a) => a.size < 10 * 1024 * 1024);
    return NextResponse.json(
      {
        apps: filtered.slice(0, limit).map(slimApp),
        total: filtered.length,
        source,
        updatedAt: new Date(updatedAt).toISOString(),
        categories,
      },
      { headers: cacheHeaders },
    );
  } catch (e) {
    console.error("[fdroid] list failed:", e);
    return err("Apps load nahi ho sakein. Dobara try karo.", 502);
  }
}

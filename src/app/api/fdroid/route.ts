import { NextResponse } from "next/server";
import { getFdroidApps, searchFdroidApps } from "@/lib/fdroid";
import { err } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/fdroid?q=&limit=&package=
 * F-Droid apps ki list — server-side index se (browser F-Droid ko
 * seedha call nahi karta). Default 60 apps, zyada se zyada 100.
 * `package=<package-name>` se ek app ki detail milti hai.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const pkg = url.searchParams.get("package") ?? "";
    const { apps, source, updatedAt } = await getFdroidApps();
    // List har ghante badalti hai; CDN 5 minute cache kare, phir bhi
    // stale jawab de sakta hai jab tak taaza data aa raha ho.
    const cacheHeaders = {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
    };
    if (pkg) {
      const app = apps.find((a) => a.package === pkg);
      if (!app) return err("App nahi mili.", 404);
      return NextResponse.json({ app, source }, { headers: cacheHeaders });
    }
    const q = url.searchParams.get("q") ?? "";
    const limitRaw = Number(url.searchParams.get("limit") ?? "60");
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(Math.floor(limitRaw), 1), 100)
      : 60;
    const filtered = searchFdroidApps(apps, q);
    return NextResponse.json(
      {
        apps: filtered.slice(0, limit),
        total: filtered.length,
        source,
        updatedAt: new Date(updatedAt).toISOString(),
      },
      { headers: cacheHeaders },
    );
  } catch (e) {
    console.error("[fdroid] list failed:", e);
    return err("F-Droid apps load nahi ho sakein. Dobara try karo.", 502);
  }
}

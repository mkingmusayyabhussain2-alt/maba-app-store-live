import { NextResponse } from "next/server";
import { getFdroidApps, searchFdroidApps } from "@/lib/fdroid";
import { err } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/fdroid?q=&limit=
 * F-Droid apps ki list — server-side index se (browser F-Droid ko
 * seedha call nahi karta). Default 60 apps, zyada se zyada 100.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const q = url.searchParams.get("q") ?? "";
    const limitRaw = Number(url.searchParams.get("limit") ?? "60");
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(Math.floor(limitRaw), 1), 100)
      : 60;
    const { apps, source, updatedAt } = await getFdroidApps();
    const filtered = searchFdroidApps(apps, q);
    return NextResponse.json({
      apps: filtered.slice(0, limit),
      total: filtered.length,
      source,
      updatedAt: new Date(updatedAt).toISOString(),
    });
  } catch (e) {
    console.error("[fdroid] list failed:", e);
    return err("F-Droid apps load nahi ho sakein. Dobara try karo.", 502);
  }
}

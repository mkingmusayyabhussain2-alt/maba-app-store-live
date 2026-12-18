/**
 * F-Droid integration — SERVER SIDE ONLY.
 *
 * App list F-Droid ke official repo index (index-v2.json) se aati hai.
 * Browser F-Droid ko seedha call nahi karta — sab kuch is server se hota hai.
 *
 * AHEM BAAT — cold start: live index ~76 MB ka hai; Vercel par har naye
 * serverless instance ko pehli request par use download + parse karna
 * parta tha (45 second tak), aur client ke paas koi timeout nahi tha —
 * is liye phone par spinner hamesha ghoomta rehta tha. Is liye:
 * - Pehli request par snapshot (repo ke saath ship hua, wahi 4,703 apps)
 *   FORAN milta hai — koi wait nahi.
 * - Live index background mein `after()` se refresh hota hai; agli
 *   requeston ko live data milta hai (1 ghante ka cache).
 * - Cache purana ho jaye to bhi stale list foran milti hai, refresh
 *   background mein hota hai — kabhi bhi request index download par
 *   nahi atakti.
 */
import { after } from "next/server";
import snapshotData from "./fdroid-snapshot.json";

export type FdroidVersion = {
  version: string;
  versionCode: number;
  size: number;
  /** Version kab add hui (ms epoch). */
  added: number;
};

export type FdroidApp = {
  package: string;
  name: string;
  summary: string;
  icon: string;
  version: string;
  versionCode: number;
  apk: string;
  size: number;
  /** Play Store jese screenshots — F-Droid repo se image URLs (zyada se zyada 8). */
  screenshots: string[];
  /** F-Droid categories, e.g. ["Internet", "Multimedia"] (zyada se zyada 4). */
  categories: string[];
  /** App aakhri dafa kab update hui (ms epoch, metadata.lastUpdated). */
  lastUpdated: number;
  /** Latest version ki permissions, chhote naam, e.g. ["INTERNET", "CAMERA"] (zyada se zyada 12). */
  permissions: string[];
  /** Aakhri 3 versions (nayi pehle). */
  versions: FdroidVersion[];
};

export const FDROID_REPO = "https://f-droid.org/repo";
const INDEX_URL = `${FDROID_REPO}/index-v2.json`;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 ghante — catalog ahista badalta hai, 76 MB index baar baar parse karna CPU khata hai
const FETCH_TIMEOUT_MS = 15_000; // sirf background refresh ke liye — response kabhi is par nahi rukti

type CachedIndex = {
  fetchedAt: number;
  apps: FdroidApp[];
  source: "live" | "snapshot";
};

let cache: CachedIndex | null = null;

const SNAPSHOT_APPS = (snapshotData as unknown as { apps: FdroidApp[] }).apps;

/** Localized dict (en-US pehle) se ek string nikalo. */
function localized(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const d = value as Record<string, unknown>;
  for (const loc of ["en-US", "en-GB", "en"]) {
    if (typeof d[loc] === "string" && (d[loc] as string).trim())
      return d[loc] as string;
  }
  for (const v of Object.values(d)) {
    if (typeof v === "string" && v.trim()) return v;
  }
  return null;
}

/** Metadata se screenshots nikalo — phone wale, en-US pehle (zyada se zyada 8). */
function screenshotsOf(meta: Record<string, unknown>): string[] {
  const shots = meta.screenshots as Record<string, unknown> | undefined;
  if (!shots || typeof shots !== "object") return [];
  // Pehle "phone", phir baaki groups (tablet waghera).
  const groups = ["phone", ...Object.keys(shots).filter((k) => k !== "phone")];
  for (const g of groups) {
    const group = shots[g] as Record<string, unknown> | undefined;
    if (!group || typeof group !== "object") continue;
    for (const loc of ["en-US", "en-GB", "en"]) {
      const list = group[loc];
      if (!Array.isArray(list)) continue;
      const urls: string[] = [];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const name = (item as { name?: unknown }).name;
        if (typeof name === "string" && name.trim()) {
          urls.push(`${FDROID_REPO}${name.startsWith("/") ? name : `/${name}`}`);
        }
        if (urls.length >= 8) break;
      }
      if (urls.length > 0) return urls;
    }
  }
  return [];
}

/** Poora index (76 MB) parse kar ke chhoti trimmed list banao. */
function trimIndex(index: unknown): FdroidApp[] {
  if (!index || typeof index !== "object") return [];
  const packages = (index as { packages?: Record<string, unknown> })
    .packages;
  if (!packages || typeof packages !== "object") return [];
  const apps: FdroidApp[] = [];
  for (const [packageName, raw] of Object.entries(packages)) {
    if (!raw || typeof raw !== "object") continue;
    const pkg = raw as {
      metadata?: Record<string, unknown>;
      versions?: Record<string, unknown>;
    };
    const meta = pkg.metadata ?? {};
    const name = localized(meta.name);
    const summary = localized(meta.summary);
    const iconObj = meta.icon as
      | Record<string, { name?: unknown } | undefined>
      | undefined;
    const iconEntry =
      iconObj?.["en-US"] ??
      (iconObj ? Object.values(iconObj)[0] : undefined);
    const iconPath =
      typeof iconEntry?.name === "string" ? iconEntry.name : null;
    // Categories — metadata.categories (string array), zyada se zyada 4.
    const categories: string[] = Array.isArray(meta.categories)
      ? (meta.categories as unknown[])
          .filter((c): c is string => typeof c === "string" && c.trim() !== "")
          .slice(0, 4)
      : [];
    // Aakhri update — metadata.lastUpdated (ms epoch); na ho to
    // versions ki added dates mein se sab se nayi.
    const metaLastUpdated =
      typeof meta.lastUpdated === "number" ? meta.lastUpdated : 0;
    type RawVersion = {
      versionName: string;
      versionCode: number;
      fileName: string;
      size: number;
      added: number;
      usesPermission: unknown;
    };
    const rawVersions: RawVersion[] = [];
    for (const ver of Object.values(pkg.versions ?? {})) {
      if (!ver || typeof ver !== "object") continue;
      const v = ver as {
        manifest?: Record<string, unknown>;
        file?: Record<string, unknown>;
        added?: unknown;
      };
      const vc = v.manifest?.versionCode;
      const fileName =
        typeof v.file?.name === "string"
          ? (v.file.name as string).replace(/^\//, "")
          : "";
      const size = v.file?.size;
      if (
        typeof vc !== "number" ||
        !fileName.endsWith(".apk") ||
        typeof size !== "number"
      )
        continue;
      rawVersions.push({
        versionName:
          typeof v.manifest?.versionName === "string"
            ? (v.manifest.versionName as string)
            : String(vc),
        versionCode: vc,
        fileName,
        size,
        added: typeof v.added === "number" ? v.added : 0,
        usesPermission: v.manifest?.usesPermission,
      });
    }
    rawVersions.sort((a, b) => b.versionCode - a.versionCode);
    const best = rawVersions[0];
    if (!best) continue;
    // Latest version ki permissions — manifest.usesPermission
    // [{name: "android.permission.INTERNET"}] se chhote naam.
    const permissions: string[] = [];
    if (Array.isArray(best.usesPermission)) {
      for (const p of best.usesPermission as unknown[]) {
        if (!p || typeof p !== "object") continue;
        const n = (p as { name?: unknown }).name;
        // Sirf Android system permissions — app ki apni custom
        // permissions (e.g. "org.videolan.vlc.permission.…") user ke
        // liye be-maani hain.
        if (typeof n !== "string" || !n.startsWith("android.permission."))
          continue;
        const short = n.replace(/^android\.permission\./, "");
        if (short && !permissions.includes(short)) permissions.push(short);
        if (permissions.length >= 12) break;
      }
    }
    const lastUpdated =
      metaLastUpdated > 0
        ? metaLastUpdated
        : Math.max(0, ...rawVersions.map((r) => r.added));
    const app: FdroidApp = {
      package: packageName,
      name: name ?? packageName,
      summary: summary ?? "",
      icon: iconPath ? `${FDROID_REPO}${iconPath}` : "",
      version: best.versionName,
      versionCode: best.versionCode,
      apk: best.fileName,
      size: best.size,
      screenshots: screenshotsOf(meta),
      categories,
      lastUpdated,
      permissions,
      versions: rawVersions.slice(0, 3).map((r) => ({
        version: r.versionName,
        versionCode: r.versionCode,
        size: r.size,
        added: r.added,
      })),
    };
    if (name && summary && iconPath) apps.push(app);
  }
  // Mashhoor apps pehle, baaki naam ke hisaab se — taake store khulte hi
  // pehchanne wali apps nazar aayen.
  const priority = new Set([
    "org.fdroid.fdroid",
    "org.videolan.vlc",
    "com.termux",
    "org.mozilla.fennec_fdroid",
    "org.schabi.newpipe",
    "net.osmand.plus",
    "org.kde.kdeconnect_tp",
    "com.nextcloud.client",
    "org.wikipedia",
    "com.fsck.k9",
    "eu.faircode.email",
    "com.ichi2.anki",
    "net.gsantner.markor",
    "org.localsend.localsend_app",
    "me.zhanghai.android.files",
    "com.simplemobiletools.gallery.pro",
  ]);
  apps.sort((a, b) => {
    const pa = priority.has(a.package) ? 0 : 1;
    const pb = priority.has(b.package) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
  return apps;
}

async function fetchLiveIndex(): Promise<FdroidApp[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(INDEX_URL, {
      signal: ctrl.signal,
      headers: { "User-Agent": "MABA-App-Store/1.0" },
      next: { revalidate: 21600 },
    });
    if (!res.ok) throw new Error(`F-Droid index HTTP ${res.status}`);
    const index: unknown = await res.json();
    const apps = trimIndex(index);
    if (apps.length < 10)
      throw new Error("F-Droid index mein apps nahi mileen");
    return apps;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Live index background mein refresh karo (response ko block kiye bagair).
 * `after()` response bhejne ke baad kaam ko zinda rakhta hai (Vercel par
 * waitUntil se). Agar live fetch fail ho jaye to cache jaisa hai waisa
 * rehta hai (snapshot ya stale live) — user ko kabhi error nahi milta.
 */
let refreshInFlight: Promise<void> | null = null;

async function refreshLiveIndex(): Promise<void> {
  try {
    const apps = await fetchLiveIndex();
    cache = { fetchedAt: Date.now(), apps, source: "live" };
  } catch (e) {
    console.error("[fdroid] live index refresh fail:", e);
  }
}

function scheduleRefresh(): void {
  if (refreshInFlight) return;
  const p = refreshLiveIndex();
  refreshInFlight = p;
  p.finally(() => {
    if (refreshInFlight === p) refreshInFlight = null;
  });
  try {
    // Response ke baad bhi refresh poora ho — request scope se bahar
    // ho to ye throw kar sakta hai, is liye try/catch mein hai.
    after(async () => {
      await p;
    });
  } catch {
    // after() na chale to bhi refresh best-effort chalta hai.
  }
}

/**
 * F-Droid apps ki list — hamesha foran jawab:
 * - Cache taaza ho to live list.
 * - Cache purana ho to stale list + background refresh.
 * - Cache khaali ho (cold start) to snapshot foran + background refresh.
 * Koi request kabhi 76 MB index download par nahi rukti.
 */
export async function getFdroidApps(): Promise<{
  apps: FdroidApp[];
  source: "live" | "snapshot";
  updatedAt: number;
}> {
  const now = Date.now();
  if (cache && now - cache.fetchedAt < CACHE_TTL_MS) {
    return {
      apps: cache.apps,
      source: cache.source,
      updatedAt: cache.fetchedAt,
    };
  }
  if (cache) {
    // Stale cache: purani list foran do, taaza data background mein lao.
    scheduleRefresh();
    return {
      apps: cache.apps,
      source: cache.source,
      updatedAt: cache.fetchedAt,
    };
  }
  // Cold start: snapshot foran do, live index background mein refresh karo.
  cache = { fetchedAt: now, apps: SNAPSHOT_APPS, source: "snapshot" };
  scheduleRefresh();
  return {
    apps: SNAPSHOT_APPS,
    source: "snapshot",
    updatedAt: now,
  };
}

/** Naam / package / summary mein search (case-insensitive). */
export function searchFdroidApps(apps: FdroidApp[], q: string): FdroidApp[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return apps;
  return apps.filter(
    (a) =>
      a.name.toLowerCase().includes(needle) ||
      a.package.toLowerCase().includes(needle) ||
      a.summary.toLowerCase().includes(needle),
  );
}

/** Category ke hisaab se filter (exact match, case-insensitive). */
export function filterByCategory(apps: FdroidApp[], category: string): FdroidApp[] {
  const needle = category.trim().toLowerCase();
  if (!needle) return apps;
  return apps.filter((a) =>
    (a.categories ?? []).some((c) => c.toLowerCase() === needle),
  );
}

export type FdroidSort = "name" | "newest" | "smallest" | "largest";

/** List sort karo: naam (A–Z), nayi pehle, chhoti pehle, bari pehle. */
export function sortFdroidApps(apps: FdroidApp[], sort: FdroidSort): FdroidApp[] {
  const list = [...apps];
  switch (sort) {
    case "newest":
      return list.sort((a, b) => (b.lastUpdated ?? 0) - (a.lastUpdated ?? 0));
    case "smallest":
      return list.sort((a, b) => a.size - b.size);
    case "largest":
      return list.sort((a, b) => b.size - a.size);
    case "name":
    default:
      return list.sort((a, b) =>
        a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
      );
  }
}

/** Poori catalog se categories + un mein apps ki tadaad. */
export function fdroidCategories(apps: FdroidApp[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const a of apps) {
    for (const c of a.categories ?? []) {
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

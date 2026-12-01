/**
 * F-Droid integration — SERVER SIDE ONLY.
 *
 * App list F-Droid ke official repo index (index-v2.json) se aati hai.
 * Browser F-Droid ko seedha call nahi karta — sab kuch is server se hota hai.
 * Live index 1 ghante ke liye memory mein cache hota hai; agar live fetch
 * fail ho jaye to repo ke saath ship hua snapshot (fdroid-snapshot.json)
 * fallback hai — snapshot bhi usi live index se banaya gaya hai.
 */
import snapshotData from "./fdroid-snapshot.json";

export type FdroidApp = {
  package: string;
  name: string;
  summary: string;
  icon: string;
  version: string;
  versionCode: number;
  apk: string;
  size: number;
};

export const FDROID_REPO = "https://f-droid.org/repo";
const INDEX_URL = `${FDROID_REPO}/index-v2.json`;
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 ghanta
const FETCH_TIMEOUT_MS = 45_000;

type CachedIndex = {
  fetchedAt: number;
  apps: FdroidApp[];
  source: "live" | "snapshot";
};

let cache: CachedIndex | null = null;

const SNAPSHOT_APPS = (snapshotData as { apps: FdroidApp[] }).apps;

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
    let best: FdroidApp | null = null;
    for (const ver of Object.values(pkg.versions ?? {})) {
      if (!ver || typeof ver !== "object") continue;
      const v = ver as {
        manifest?: Record<string, unknown>;
        file?: Record<string, unknown>;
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
      if (!best || vc > best.versionCode) {
        best = {
          package: packageName,
          name: name ?? packageName,
          summary: summary ?? "",
          icon: iconPath ? `${FDROID_REPO}${iconPath}` : "",
          version:
            typeof v.manifest?.versionName === "string"
              ? (v.manifest.versionName as string)
              : String(vc),
          versionCode: vc,
          apk: fileName,
          size,
        };
      }
    }
    if (best && name && summary && iconPath) apps.push(best);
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
      next: { revalidate: 3600 },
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
 * F-Droid apps ki list — live index (1 ghante ka cache),
 * warna snapshot fallback. Koi secret/key nahi chahiye.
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
  try {
    const apps = await fetchLiveIndex();
    cache = { fetchedAt: now, apps, source: "live" };
  } catch (e) {
    console.error("[fdroid] live index fail, snapshot fallback:", e);
    cache = { fetchedAt: now, apps: SNAPSHOT_APPS, source: "snapshot" };
  }
  return {
    apps: cache.apps,
    source: cache.source,
    updatedAt: cache.fetchedAt,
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

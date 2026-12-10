#!/usr/bin/env node
/**
 * F-Droid snapshot dobara banao — src/lib/fdroid-snapshot.json.
 *
 * Usage:
 *   npm run regen-snapshot                 (live index download kare)
 *   node scripts/regen-snapshot.mjs /tmp/index-v2.json   (pehle se download shuda file se)
 *
 * AHEM: ye script src/lib/fdroid.ts ke trimIndex() ka mirror hai.
 * Dono mein koi farq na aaye — agar fdroid.ts mein trim logic badle to
 * is script ko bhi waisa hi update karo (fields: categories,
 * lastUpdated, permissions, versions, screenshots, priority sort).
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FDROID_REPO = "https://f-droid.org/repo";
const INDEX_URL = `${FDROID_REPO}/index-v2.json`;
const SNAPSHOT_APPS = 100;

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "..", "src", "lib", "fdroid-snapshot.json");

function localized(value) {
  if (!value || typeof value !== "object") return null;
  for (const loc of ["en-US", "en-GB", "en"]) {
    if (typeof value[loc] === "string" && value[loc].trim()) return value[loc];
  }
  for (const v of Object.values(value)) {
    if (typeof v === "string" && v.trim()) return v;
  }
  return null;
}

function screenshotsOf(meta) {
  const shots = meta.screenshots;
  if (!shots || typeof shots !== "object") return [];
  const groups = ["phone", ...Object.keys(shots).filter((k) => k !== "phone")];
  for (const g of groups) {
    const group = shots[g];
    if (!group || typeof group !== "object") continue;
    for (const loc of ["en-US", "en-GB", "en"]) {
      const list = group[loc];
      if (!Array.isArray(list)) continue;
      const urls = [];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const name = item.name;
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

/** fdroid.ts trimIndex() ka mirror — wahan badlo to yahan bhi badlo. */
function trimIndex(index) {
  if (!index || typeof index !== "object") return [];
  const packages = index.packages;
  if (!packages || typeof packages !== "object") return [];
  const apps = [];
  for (const [packageName, raw] of Object.entries(packages)) {
    if (!raw || typeof raw !== "object") continue;
    const meta = raw.metadata ?? {};
    const name = localized(meta.name);
    const summary = localized(meta.summary);
    const iconObj = meta.icon;
    const iconEntry =
      iconObj?.["en-US"] ?? (iconObj ? Object.values(iconObj)[0] : undefined);
    const iconPath =
      typeof iconEntry?.name === "string" ? iconEntry.name : null;
    const categories = Array.isArray(meta.categories)
      ? meta.categories
          .filter((c) => typeof c === "string" && c.trim() !== "")
          .slice(0, 4)
      : [];
    const metaLastUpdated =
      typeof meta.lastUpdated === "number" ? meta.lastUpdated : 0;
    const rawVersions = [];
    for (const ver of Object.values(raw.versions ?? {})) {
      if (!ver || typeof ver !== "object") continue;
      const vc = ver.manifest?.versionCode;
      const fileName =
        typeof ver.file?.name === "string"
          ? ver.file.name.replace(/^\//, "")
          : "";
      const size = ver.file?.size;
      if (
        typeof vc !== "number" ||
        !fileName.endsWith(".apk") ||
        typeof size !== "number"
      )
        continue;
      rawVersions.push({
        versionName:
          typeof ver.manifest?.versionName === "string"
            ? ver.manifest.versionName
            : String(vc),
        versionCode: vc,
        fileName,
        size,
        added: typeof ver.added === "number" ? ver.added : 0,
        usesPermission: ver.manifest?.usesPermission,
      });
    }
    rawVersions.sort((a, b) => b.versionCode - a.versionCode);
    const best = rawVersions[0];
    if (!best) continue;
    const permissions = [];
    if (Array.isArray(best.usesPermission)) {
      for (const p of best.usesPermission) {
        if (!p || typeof p !== "object") continue;
        const n = p.name;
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
    const app = {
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

async function loadIndex() {
  const localPath = process.argv[2];
  if (localPath) {
    const { readFileSync } = await import("node:fs");
    console.log(`Local index parh raha hun: ${localPath}`);
    return JSON.parse(readFileSync(localPath, "utf-8"));
  }
  console.log(`Live index download ho raha hai: ${INDEX_URL}`);
  const res = await fetch(INDEX_URL, {
    headers: { "User-Agent": "MABA-App-Store/1.0" },
  });
  if (!res.ok) throw new Error(`F-Droid index HTTP ${res.status}`);
  return await res.json();
}

const index = await loadIndex();
const apps = trimIndex(index).slice(0, SNAPSHOT_APPS);
const generatedOn = new Date().toISOString().slice(0, 10);
const withScreenshots = apps.filter((a) => a.screenshots.length > 0).length;
const withCategories = apps.filter((a) => a.categories.length > 0).length;
writeFileSync(
  OUT,
  JSON.stringify(
    { apps, generatedFrom: INDEX_URL, generatedOn },
    null,
    2,
  ) + "\n",
);
console.log(
  `Snapshot likh di: ${apps.length} apps (${withScreenshots} screenshots wali, ${withCategories} categories wali), generatedOn ${generatedOn}`,
);

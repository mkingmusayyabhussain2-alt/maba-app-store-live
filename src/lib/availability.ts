/**
 * Availability — owner powers: live app band karna, F-Droid package
 * block karna, aur har app ke liye country allow-list (migration 0007).
 *
 * Fail open: visitor ka mulk maloom na ho (header nahi / ghalat) to app
 * har jagah available mani jati hai; package resolve na ho to bhi allow.
 * Sirf jab owner ne saaf mana kiya ho (block ya allow-list mein mulk
 * nahi) tab app chhupti hai.
 *
 * Keys: F-Droid apps ke liye package seedha key hai; submitted apps ke
 * liye package_name ho to wohi, warna app ki id (availabilityKeyForApp).
 */
import { getSql } from './db';
import { toStringArray } from './types';
import type { FdroidApp } from './fdroid';

/**
 * Visitor ka mulk — Vercel ka `x-vercel-ip-country` header (ISO alpha-2).
 * Sirf 2 uppercase letters qabool; missing/invalid = null (fail open).
 */
export function getVisitorCountry(req: Request): string | null {
  const raw = req.headers.get('x-vercel-ip-country');
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}


/**
 * Chhota in-memory cache (5 minute) — har catalog request par Neon se
 * blocked packages + allow-lists dobara na parhni paren (CPU bachat).
 * Owner band/allow-list badle to zyada se zyada 5 minute mein asar hoga.
 */
const AVAILABILITY_CACHE_MS = 60 * 60 * 1000;
let blockedCache: { at: number; value: Set<string> } | null = null;
let allowListsCache: { at: number; value: Map<string, string[]> } | null = null;

/** Band kiye gaye F-Droid packages (sirf package names). */
export async function getBlockedPackages(): Promise<Set<string>> {
  if (blockedCache && Date.now() - blockedCache.at < AVAILABILITY_CACHE_MS) {
    return blockedCache.value;
  }
  const sql = getSql();
  const rows = await sql`SELECT package FROM blocked_packages`;
  const value = new Set((rows as { package: string }[]).map((r) => r.package));
  blockedCache = { at: Date.now(), value };
  return value;
}

/**
 * Ek key ki allowed countries. null = koi pabandi nahi (row nahi, ya
 * list khaali = har mulk mein available).
 */
export async function getCountryAllowList(key: string): Promise<string[] | null> {
  const sql = getSql();
  const rows = await sql`
    SELECT allowed_countries FROM app_countries WHERE package = ${key} LIMIT 1
  `;
  if (rows.length === 0) return null;
  const list = toStringArray(
    (rows as { allowed_countries: unknown }[])[0].allowed_countries,
  );
  return list.length === 0 ? null : list;
}

/**
 * Saari country allow-lists aik hi query mein — list routes (public
 * listing, F-Droid catalog) ke liye, taake har app par alag query na ho.
 * Map mein sirf wohi keys hain jin ki row hai; khaali list = koi pabandi
 * nahi (getCountryAllowList jaisa).
 */
export async function getAllCountryAllowLists(): Promise<Map<string, string[]>> {
  if (
    allowListsCache &&
    Date.now() - allowListsCache.at < AVAILABILITY_CACHE_MS
  ) {
    return allowListsCache.value;
  }
  const sql = getSql();
  const rows = await sql`
    SELECT package, allowed_countries FROM app_countries
  `;
  const value = new Map(
    (rows as { package: string; allowed_countries: unknown }[]).map((r) => [
      r.package,
      toStringArray(r.allowed_countries),
    ]),
  );
  allowListsCache = { at: Date.now(), value };
  return value;
}

/**
 * Map se aik key check karo — getCountryAllowList ka hi jawab, bina
 * dobara query ke. true = is mulk mein available.
 */
export function isAllowedByAllowLists(
  allowLists: Map<string, string[]>,
  key: string,
  country: string | null,
): boolean {
  if (!country) return true;
  const list = allowLists.get(key);
  if (!list || list.length === 0) return true;
  return list.includes(country);
}

/** Aik key, aik mulk — single-app routes (detail/download) ke liye. */
export async function isAllowedInCountry(
  key: string,
  country: string | null,
): Promise<boolean> {
  if (!country) return true;
  const list = await getCountryAllowList(key);
  if (!list) return true;
  return list.includes(country);
}

/** Submitted app ki availability key: package_name ho to wohi, warna id. */
export function availabilityKeyForApp(row: {
  package_name?: string | null;
  id: string;
}): string {
  const pkg = row.package_name?.trim();
  return pkg ? pkg : row.id;
}

/**
 * F-Droid list se blocked packages aur visitor ke mulk mein na chalne
 * wali apps hatao. Country allow-lists aik hi query mein aati hain.
 */
export async function filterFdroidApps(
  apps: FdroidApp[],
  country: string | null,
): Promise<FdroidApp[]> {
  const [blocked, allowLists] = await Promise.all([
    getBlockedPackages(),
    country ? getAllCountryAllowLists() : Promise.resolve(null),
  ]);
  return apps.filter((app) => {
    if (blocked.has(app.package)) return false;
    if (!allowLists) return true;
    return isAllowedByAllowLists(allowLists, app.package, country);
  });
}

/**
 * APK file naam se F-Droid package dhoondho: pehle catalog mein app.apk
 * se match, na mile to `<package>_<digits>.apk` se package nikalo.
 * Na mile to null — caller fail open karta hai (allow).
 */
export function resolveFdroidPackageForApk(
  apkFile: string,
  apps: FdroidApp[],
): string | null {
  const found = apps.find((a) => a.apk === apkFile);
  if (found) return found.package;
  const m = /^(.+)_\d+\.apk$/.exec(apkFile);
  if (!m) return null;
  const pkg = m[1];
  return /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/.test(pkg) ? pkg : null;
}

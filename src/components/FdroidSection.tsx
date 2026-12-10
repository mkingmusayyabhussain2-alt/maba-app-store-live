"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { apiJson, formatSize, initialsOf } from "@/components/types";
import { ErrorBox, Spinner } from "@/components/ui";
import FdroidTile from "@/components/FdroidTile";
import WishlistButton, {
  useWishlistCount,
} from "@/components/WishlistButton";
import {
  getRecentlyViewed,
  getWishlist,
} from "@/lib/local-store";

export type FdroidVersion = {
  version: string;
  versionCode: number;
  size: number;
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
  screenshots: string[];
  categories?: string[];
  lastUpdated?: number;
  permissions?: string[];
  versions?: FdroidVersion[];
};

type FdroidResponse = {
  apps: FdroidApp[];
  total: number;
  source: "live" | "snapshot";
  updatedAt: string;
  categories?: { name: string; count: number }[];
};

type SortKey = "" | "name" | "newest" | "smallest" | "largest";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "", label: "MABA tartib" },
  { value: "name", label: "Naam (A–Z)" },
  { value: "newest", label: "Nayi pehle" },
  { value: "smallest", label: "Chhoti pehle" },
  { value: "largest", label: "Bari pehle" },
];

/** Mashhoor apps — Trending row ke liye (jo catalog mein hon). */
const POPULAR_PACKAGES = [
  "org.videolan.vlc",
  "org.schabi.newpipe",
  "com.ichi2.anki",
  "org.wikipedia",
  "com.termux",
  "net.osmand.plus",
  "org.localsend.localsend_app",
  "org.mozilla.fennec_fdroid",
  "com.fsck.k9",
  "eu.faircode.email",
  "com.nextcloud.client",
  "org.kde.kdeconnect_tp",
  "net.gsantner.markor",
  "me.zhanghai.android.files",
  "org.fdroid.fdroid",
];

/** Aaj ki tareekh se seed — roz aik jaisa, kal naya. */
function daySeed(): number {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/** Deterministic shuffle (mulberry32) — seed se hamesha aik hi tartib. */
function seededPick<T>(items: T[], seed: number, count: number): T[] {
  let s = seed;
  const rand = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
}

/**
 * F-Droid Apps section — free open-source apps, download isi store se.
 * Tile par tap karne se detail page (/fdroid/<package>) khulta hai;
 * wahan Install dabane par APK /api/fdroid-download se (apna domain)
 * gol progress ring ke saath download hoti hai — user kahin bahar
 * nahi jata. Icons F-Droid repo se images hain.
 *
 * Homepage sections (App of the Day, Trending, Nayi Apps, Haal hi mein
 * dekhi) sirf tab dikhte hain jab koi search/filter na ho.
 */
export default function FdroidSection() {
  const [apps, setApps] = useState<FdroidApp[]>([]);
  const [total, setTotal] = useState(0);
  const [source, setSource] = useState<"live" | "snapshot">("live");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [limit, setLimit] = useState(60);
  const [categories, setCategories] = useState<{ name: string; count: number }[]>([]);
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<SortKey>("");
  const [smallOnly, setSmallOnly] = useState(false);
  const [wishlistMode, setWishlistMode] = useState(false);
  const wishlistCount = useWishlistCount();
  const [newApps, setNewApps] = useState<FdroidApp[]>([]);
  const [recentApps, setRecentApps] = useState<FdroidApp[]>([]);
  // 15 second mein jawab na aaye to spinner ki jagah error + retry dikhao —
  // browser ka fetch khud kabhi timeout nahi karta, is liye ye zaroori hai.
  const FETCH_TIMEOUT_MS = 15_000;
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (wishlistMode) {
        const list = getWishlist();
        if (list.length === 0) {
          if (aliveRef.current) {
            setApps([]);
            setTotal(0);
            setLoading(false);
          }
          return;
        }
        params.set("packages", list.join(","));
      } else {
        if (debouncedSearch) params.set("q", debouncedSearch);
        if (category) params.set("category", category);
        if (sort) params.set("sort", sort);
        if (smallOnly) params.set("small", "1");
        params.set("limit", String(limit));
      }
      const data = await apiJson<FdroidResponse>(
        await fetch(`/api/fdroid?${params.toString()}`, {
          signal: ctrl.signal,
        }),
        "Apps load nahi ho sakein. Dobara try karo.",
      );
      if (!aliveRef.current) return;
      setApps(Array.isArray(data.apps) ? data.apps : []);
      setTotal(data.total ?? 0);
      setSource(data.source ?? "live");
      if (Array.isArray(data.categories)) setCategories(data.categories);
    } catch (e) {
      if (!aliveRef.current) return;
      setError(
        e instanceof DOMException && e.name === "AbortError"
          ? "Load mein zyada waqt lag gaya. Dobara try karo."
          : e instanceof Error
            ? e.message
            : "Apps load nahi ho sakein.",
      );
    } finally {
      clearTimeout(timer);
      if (aliveRef.current) setLoading(false);
    }
  }, [debouncedSearch, limit, category, sort, smallOnly, wishlistMode]);

  useEffect(() => {
    void load();
  }, [load]);

  // Nayi Apps — aik dafa load karo (sort=newest, 8 apps).
  useEffect(() => {
    let cancelled = false;
    async function loadNew() {
      try {
        const data = await apiJson<FdroidResponse>(
          await fetch("/api/fdroid?sort=newest&limit=8"),
          "Nayi apps load nahi ho sakein.",
        );
        if (!cancelled && Array.isArray(data.apps)) setNewApps(data.apps);
      } catch {
        // Nayi Apps row na dikhe to koi harj nahi — main list phir bhi hai.
      }
    }
    void loadNew();
    return () => {
      cancelled = true;
    };
  }, []);

  // Haal hi mein dekhi — localStorage se packages, phir un ki details.
  const loadRecent = useCallback(async () => {
    const list = getRecentlyViewed();
    if (list.length === 0) {
      setRecentApps([]);
      return;
    }
    try {
      const data = await apiJson<FdroidResponse>(
        await fetch(
          `/api/fdroid?packages=${list.map(encodeURIComponent).join(",")}`,
        ),
        "Haal hi mein dekhi apps load nahi ho sakein.",
      );
      if (Array.isArray(data.apps)) setRecentApps(data.apps);
    } catch {
      // Row chhupi rahegi.
    }
  }, []);

  useEffect(() => {
    void loadRecent();
    const sync = () => void loadRecent();
    window.addEventListener("maba:recent-changed", sync);
    return () => window.removeEventListener("maba:recent-changed", sync);
  }, [loadRecent]);

  const showSections =
    !debouncedSearch && !category && !sort && !smallOnly && !wishlistMode;

  // App of the Day — package naam ki tartib par seed, taake roz aik
  // app ho aur list ki limit badalne se na badle.
  const appOfTheDay = useMemo(() => {
    if (apps.length === 0) return null;
    const ordered = [...apps].sort((a, b) =>
      a.package.localeCompare(b.package),
    );
    return seededPick(ordered, daySeed(), 1)[0] ?? null;
  }, [apps]);

  // Aaj ki Trending — mashhoor apps mein se rozana 8 (seeded).
  const trending = useMemo(() => {
    if (apps.length === 0) return [];
    const byPackage = new Map(apps.map((a) => [a.package, a]));
    const popular = POPULAR_PACKAGES.map((p) => byPackage.get(p)).filter(
      (a): a is FdroidApp => Boolean(a),
    );
    if (popular.length >= 4) return seededPick(popular, daySeed(), 8);
    return seededPick(apps, daySeed() + 1, 8);
  }, [apps]);

  const pickCategory = (name: string) => {
    setWishlistMode(false);
    setCategory(name);
  };

  return (
    <section className="mt-10">
      {/* App of the Day */}
      {showSections && appOfTheDay ? (
        <div className="glass glow-green relative mt-4 overflow-hidden rounded-3xl p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
            Aaj ki App
          </p>
          <Link
            href={`/fdroid/${encodeURIComponent(appOfTheDay.package)}`}
            className="mt-3 flex items-start gap-4"
          >
            {appOfTheDay.icon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={appOfTheDay.icon}
                alt={`${appOfTheDay.name} ka icon`}
                className="h-20 w-20 shrink-0 rounded-3xl object-cover shadow-lg ring-1 ring-white/10"
              />
            ) : (
              <div
                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-3xl font-extrabold text-white shadow-lg ring-1 ring-white/10"
                aria-hidden
              >
                {initialsOf(appOfTheDay.name)}
              </div>
            )}
            <span className="min-w-0 text-left">
              <span className="block truncate text-lg font-extrabold text-emerald-50">
                {appOfTheDay.name}
              </span>
              <span className="mt-1 line-clamp-2 block text-sm leading-relaxed text-emerald-100/70">
                {appOfTheDay.summary}
              </span>
              <span className="mt-2 block text-xs text-emerald-100/45">
                v{appOfTheDay.version} • {formatSize(appOfTheDay.size)}
              </span>
            </span>
          </Link>
          <div className="mt-4 flex items-center gap-2">
            <Link
              href={`/fdroid/${encodeURIComponent(appOfTheDay.package)}`}
              className="btn-install inline-flex flex-1 items-center justify-center rounded-full bg-emerald-500 px-4 py-2.5 text-sm font-bold text-emerald-950"
            >
              Install karo
            </Link>
            <WishlistButton
              pkg={appOfTheDay.package}
              className="relative right-auto top-auto"
            />
          </div>
        </div>
      ) : null}

      {/* Aaj ki Trending */}
      {showSections && trending.length > 0 ? (
        <div className="mt-8">
          <h2 className="text-base font-extrabold text-emerald-50">
            Aaj ki Trending
          </h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
            {trending.map((app, i) => (
              <div key={app.package} className="w-40 shrink-0 sm:w-44">
                <FdroidTile app={app} index={i} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Nayi Apps */}
      {showSections && newApps.length > 0 ? (
        <div className="mt-8">
          <h2 className="text-base font-extrabold text-emerald-50">
            Nayi Apps
          </h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
            {newApps.map((app, i) => (
              <div key={app.package} className="w-40 shrink-0 sm:w-44">
                <FdroidTile app={app} index={i} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Haal hi mein dekhi */}
      {showSections && recentApps.length > 0 ? (
        <div className="mt-8">
          <h2 className="text-base font-extrabold text-emerald-50">
            Haal hi mein dekhi
          </h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
            {recentApps.map((app, i) => (
              <div key={app.package} className="w-40 shrink-0 sm:w-44">
                <FdroidTile app={app} index={i} />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Category chips */}
      <div className="mt-8 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Categories">
        <button
          type="button"
          onClick={() => pickCategory("")}
          aria-pressed={!wishlistMode && category === ""}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${
            !wishlistMode && category === ""
              ? "bg-emerald-500 text-emerald-950 shadow-[0_0_16px_rgba(34,197,94,0.4)]"
              : "bg-white/5 text-emerald-100/75 ring-1 ring-white/10 hover:bg-white/10"
          }`}
        >
          Sab
        </button>
        {categories.slice(0, 14).map((c) => (
          <button
            key={c.name}
            type="button"
            onClick={() => pickCategory(c.name)}
            aria-pressed={!wishlistMode && category === c.name}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${
              !wishlistMode && category === c.name
                ? "bg-emerald-500 text-emerald-950 shadow-[0_0_16px_rgba(34,197,94,0.4)]"
                : "bg-white/5 text-emerald-100/75 ring-1 ring-white/10 hover:bg-white/10"
            }`}
          >
            {c.name}
            <span className="ml-1.5 text-xs opacity-60">{c.count}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setCategory("");
            setWishlistMode((v) => !v);
          }}
          aria-pressed={wishlistMode}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition ${
            wishlistMode
              ? "bg-emerald-500 text-emerald-950 shadow-[0_0_16px_rgba(34,197,94,0.4)]"
              : "bg-white/5 text-emerald-100/75 ring-1 ring-white/10 hover:bg-white/10"
          }`}
        >
          <svg
            aria-hidden
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill={wishlistMode ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
          </svg>
          Meri Wishlist
          {wishlistCount > 0 ? (
            <span className="rounded-full bg-emerald-950/25 px-2 py-0.5 text-xs font-extrabold">
              {wishlistCount}
            </span>
          ) : null}
        </button>
      </div>

      {/* App search */}
      <div className="glass mt-4 flex items-center gap-2 rounded-full px-4 py-1.5">
        <svg
          aria-hidden
          className="h-5 w-5 shrink-0 text-emerald-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
        <label htmlFor="fdroid-search" className="sr-only">
          Apps search karo
        </label>
        <input
          id="fdroid-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Apps search karo…"
          className="w-full bg-transparent py-2 text-sm text-emerald-50 outline-none placeholder:text-emerald-100/40"
        />
        {search ? (
          <button
            type="button"
            onClick={() => setSearch("")}
            aria-label="Search saaf karo"
            className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold text-emerald-100/80 hover:bg-white/20"
          >
            ✕
          </button>
        ) : null}
      </div>

      {/* Sort + chhoti apps filter */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label htmlFor="fdroid-sort" className="sr-only">
          Apps ki tartib
        </label>
        <select
          id="fdroid-sort"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          className="rounded-full bg-white/5 px-4 py-2 text-sm font-bold text-emerald-100/80 ring-1 ring-white/10 outline-none"
        >
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value} className="bg-emerald-950">
              {o.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setSmallOnly((v) => !v)}
          aria-pressed={smallOnly}
          className={`rounded-full px-4 py-2 text-sm font-bold transition ${
            smallOnly
              ? "bg-emerald-500 text-emerald-950 shadow-[0_0_16px_rgba(34,197,94,0.4)]"
              : "bg-white/5 text-emerald-100/75 ring-1 ring-white/10 hover:bg-white/10"
          }`}
        >
          Chhoti apps (10 MB se kam)
        </button>
        {wishlistMode ? (
          <span className="text-xs font-semibold text-emerald-100/50">
            Wishlist mein {total} app{total === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>

      {loading ? (
        <Spinner label="Loading..." />
      ) : error ? (
        <div className="mt-6">
          <ErrorBox message={error} onRetry={() => void load()} />
        </div>
      ) : apps.length === 0 ? (
        <p className="glass mt-4 rounded-2xl px-4 py-5 text-center text-sm text-emerald-100/55">
          {wishlistMode
            ? "Wishlist khaali hai — kisi app par dil wale button se save karo."
            : "Is search mein koi app nahi mili."}
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {apps.map((app, i) => (
              <FdroidTile key={app.package} app={app} index={i} />
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-emerald-100/45">
            {apps.length} / {total} apps dikh rahi hain
            {source === "snapshot"
              ? " • Abhi snapshot list dikh rahi hai"
              : ""}
          </p>
          {!wishlistMode && total > apps.length && limit < 100 ? (
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => setLimit(100)}
                className="btn-install rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-bold text-emerald-950"
              >
                Aur apps dikhao
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

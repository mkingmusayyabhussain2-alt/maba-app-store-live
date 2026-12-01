"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiJson, formatSize, initialsOf } from "@/components/types";
import { ErrorBox, Spinner } from "@/components/ui";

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

type FdroidResponse = {
  apps: FdroidApp[];
  total: number;
  source: "live" | "snapshot";
  updatedAt: string;
};

/**
 * F-Droid Apps section — free open-source apps, download isi store se.
 * Tile par tap karne se detail page (/fdroid/<package>) khulta hai;
 * wahan Install dabane par APK /api/fdroid-download se (apna domain)
 * gol progress ring ke saath download hoti hai — user kahin bahar
 * nahi jata. Icons F-Droid repo se images hain.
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

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("q", debouncedSearch);
      params.set("limit", String(limit));
      const data = await apiJson<FdroidResponse>(
        await fetch(`/api/fdroid?${params.toString()}`),
        "F-Droid apps load nahi ho sakein. Dobara try karo.",
      );
      setApps(Array.isArray(data.apps) ? data.apps : []);
      setTotal(data.total ?? 0);
      setSource(data.source ?? "live");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "F-Droid apps load nahi ho sakein.",
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, limit]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (debouncedSearch) params.set("q", debouncedSearch);
        params.set("limit", String(limit));
        const data = await apiJson<FdroidResponse>(
          await fetch(`/api/fdroid?${params.toString()}`),
          "F-Droid apps load nahi ho sakein. Dobara try karo.",
        );
        if (cancelled) return;
        setApps(Array.isArray(data.apps) ? data.apps : []);
        setTotal(data.total ?? 0);
        setSource(data.source ?? "live");
      } catch (e) {
        if (!cancelled)
          setError(
            e instanceof Error
              ? e.message
              : "F-Droid apps load nahi ho sakein.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [debouncedSearch, limit]);

  return (
    <section className="mt-10">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-emerald-50">
            F-Droid Apps
          </h2>
          <p className="text-xs text-emerald-100/50">
            Free open-source apps — download isi store se hota hai
          </p>
        </div>
      </div>

      <p className="glass mt-3 rounded-2xl px-4 py-3 text-xs leading-relaxed text-emerald-100/70">
        Ye apps F-Droid ki free open-source library se hain. Install dabate hi
        APK isi MABA App Store se download hogi — aap store se bahar nahi
        jayenge.
      </p>

      {/* F-Droid search */}
      <div className="glass mt-4 flex items-center gap-2 rounded-full px-4 py-1.5">
        <span aria-hidden className="text-lg text-emerald-400">
          🔍
        </span>
        <label htmlFor="fdroid-search" className="sr-only">
          F-Droid apps search karo
        </label>
        <input
          id="fdroid-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="F-Droid apps search karo…"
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

      {loading ? (
        <Spinner label="F-Droid apps load ho rahi hain…" />
      ) : error ? (
        <div className="mt-6">
          <ErrorBox message={error} onRetry={() => void load()} />
        </div>
      ) : apps.length === 0 ? (
        <p className="glass mt-4 rounded-2xl px-4 py-5 text-center text-sm text-emerald-100/55">
          Is search mein koi F-Droid app nahi mili.
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {apps.map((app, i) => (
              <Link
                key={app.package}
                href={`/fdroid/${encodeURIComponent(app.package)}`}
                className="tile glass animate-fade-up flex flex-col items-center rounded-3xl p-4 text-center"
                style={{ animationDelay: `${Math.min(i, 11) * 55}ms` }}
              >
                {app.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={app.icon}
                    alt={`${app.name} ka icon`}
                    loading="lazy"
                    className="h-16 w-16 rounded-2xl object-cover shadow-lg ring-1 ring-white/10"
                  />
                ) : (
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-2xl font-extrabold text-white shadow-lg ring-1 ring-white/10"
                    aria-hidden
                  >
                    {initialsOf(app.name)}
                  </div>
                )}
                <p className="mt-3 w-full truncate text-sm font-bold text-emerald-50">
                  {app.name}
                </p>
                <p className="mt-0.5 w-full truncate text-xs text-emerald-100/55">
                  {app.summary}
                </p>
                <p className="mt-1 text-[11px] text-emerald-100/45">
                  v{app.version} • {formatSize(app.size)}
                </p>
                <span className="btn-install mt-3 inline-flex w-full items-center justify-center rounded-full bg-emerald-500 px-3 py-2 text-sm font-bold text-emerald-950">
                  Install
                </span>
              </Link>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-emerald-100/45">
            {apps.length} / {total} apps dikh rahi hain
            {source === "snapshot"
              ? " • Abhi snapshot list dikh rahi hai"
              : ""}
          </p>
          {total > apps.length && limit < 100 ? (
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

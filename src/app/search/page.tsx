"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { apiJson, formatSize, initialsOf } from "@/components/types";
import { ErrorBox, Spinner } from "@/components/ui";
import FdroidTile from "@/components/FdroidTile";
import type { FdroidApp } from "@/components/FdroidSection";
import { useLanguage } from "@/lib/i18n";
import {
  clearSearchHistory,
  getSearchHistory,
  pushSearchHistory,
} from "@/lib/local-store";

type FdroidResponse = {
  apps: FdroidApp[];
  total: number;
  source: "live" | "snapshot";
};

/**
 * Search page — bottom nav ke Search tab se khulta hai, taake kisi bhi
 * page se app dhoondhna asaan ho. Data bilkul homepage search wala hi
 * hai: GET /api/fdroid?q=<query>&limit=60 (catalog apps), 350ms
 * debounce, wahi search history + suggestions. Results naye list-row
 * system mein aate hain — card boxes nahi.
 */
export default function SearchPage() {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [apps, setApps] = useState<FdroidApp[]>([]);
  const [total, setTotal] = useState(0);
  const [source, setSource] = useState<"live" | "snapshot">("live");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(60);
  const inputRef = useRef<HTMLInputElement>(null);
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  // Page khulte hi search box par focus — foran type kar sako.
  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Search history — search mukammal hote hi save karo (homepage jesa).
  useEffect(() => {
    if (debouncedSearch) pushSearchHistory(debouncedSearch);
  }, [debouncedSearch]);

  useEffect(() => {
    setSearchHistory(getSearchHistory());
    const syncHistory = () => setSearchHistory(getSearchHistory());
    window.addEventListener("maba:search-history-changed", syncHistory);
    return () =>
      window.removeEventListener("maba:search-history-changed", syncHistory);
  }, []);

  const load = useCallback(async () => {
    if (!debouncedSearch) {
      setApps([]);
      setTotal(0);
      setLoading(false);
      setError(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15_000);
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("q", debouncedSearch);
      params.set("limit", String(limit));
      const data = await apiJson<FdroidResponse>(
        await fetch(`/api/fdroid?${params.toString()}`, {
          signal: ctrl.signal,
        }),
        t("search.loadFailedRetry"),
      );
      if (!aliveRef.current) return;
      setApps(Array.isArray(data.apps) ? data.apps : []);
      setTotal(data.total ?? 0);
      setSource(data.source ?? "live");
    } catch (e) {
      if (!aliveRef.current) return;
      setError(
        e instanceof DOMException && e.name === "AbortError"
          ? t("search.loadTimeout")
          : e instanceof Error
            ? e.message
            : t("search.loadFailed"),
      );
    } finally {
      clearTimeout(timer);
      if (aliveRef.current) setLoading(false);
    }
  }, [debouncedSearch, limit, t]);

  useEffect(() => {
    void load();
  }, [load]);

  // Search suggestions — type karte hi loaded list se 6 naam.
  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2) return [];
    return apps
      .filter((a) => a.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [search, apps]);

  const pending =
    search.trim().length > 0 && search.trim() !== debouncedSearch;

  return (
    <section className="animate-fade-in">
      {/* Dark indigo top — header se milta hua hissa: bara pill search
          andar, neeche wave se lavender surface. */}
      <div className="dark-panel relative left-1/2 -mt-11 w-[100vw] -translate-x-1/2">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-14 top-0 overflow-hidden"
        >
          <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-violet/20 blur-3xl" />
          <div className="absolute -left-20 top-10 h-44 w-44 rounded-full bg-primary/30 blur-3xl" />
        </div>
        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pt-1">
          <h1 className="text-xl font-extrabold tracking-tight text-white">
            {t("search.title")}
          </h1>
          <p className="mt-0.5 text-xs text-white/60">
            {t("search.subtitle")}
          </p>

          <div className="relative z-30 mt-3">
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                setDebouncedSearch(search.trim());
              }}
              className="snow-cap flex items-center gap-2 rounded-full bg-white px-4 py-1.5 shadow-[0_12px_28px_rgba(8,8,32,0.4)] ring-2 ring-sky-200/70"
            >
              <svg
                aria-hidden
                className="h-5 w-5 shrink-0 text-primary"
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
              <label htmlFor="store-search" className="sr-only">
                {t("search.title")}
              </label>
              <input
                ref={inputRef}
                id="store-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() =>
                  setTimeout(() => setSearchFocused(false), 150)
                }
                placeholder={t("search.placeholder")}
                autoComplete="off"
                className="w-full bg-transparent py-2 text-sm text-ink outline-none placeholder:text-ink/40"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    inputRef.current?.focus({ preventScroll: true });
                  }}
                  aria-label={t("search.clearSearch")}
                  className="rounded-full bg-lavender px-2.5 py-1 text-xs font-bold text-ink/80 hover:bg-lavender-soft"
                >
                  ✕
                </button>
              ) : null}
            </form>

            {/* Search suggestions — type karte hi naam ki list */}
            {searchFocused &&
            search.trim().length >= 2 &&
            suggestions.length > 0 ? (
              <div
                className="glass-strong absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-[2rem]"
                onMouseDown={(e) => e.preventDefault()}
              >
                {suggestions.map((a) => (
                  <Link
                    key={a.package}
                    href={`/fdroid/${encodeURIComponent(a.package)}`}
                    className="flex items-center gap-3 px-4 py-2.5 text-left transition hover:bg-lavender"
                  >
                    {a.icon ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={a.icon}
                        alt=""
                        aria-hidden
                        className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-line"
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-navy-deep text-sm font-extrabold text-white"
                      >
                        {initialsOf(a.name)}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-ink">
                        {a.name}
                      </span>
                      <span className="block truncate text-xs text-ink/50">
                        v{a.version} • {formatSize(a.size)}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            ) : null}

            {/* Search history — khaali search par pichli searches */}
            {search === "" && searchHistory.length > 0 ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 px-1">
                <span className="text-xs font-semibold text-white/60">
                  {t("search.recent")}
                </span>
                {searchHistory.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setSearch(q);
                      inputRef.current?.focus({ preventScroll: true });
                    }}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20"
                  >
                    {q}
                  </button>
                ))}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => clearSearchHistory()}
                  className="rounded-full px-3 py-1.5 text-xs font-bold text-violet-soft transition hover:text-white"
                >
                  {t("search.clear")}
                </button>
              </div>
            ) : null}
          </div>
        </div>
        <svg
          aria-hidden
          className="wave-divider relative z-0 mt-6 h-14"
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
        >
          <path
            d="M0,80 L0,46 C240,78 480,8 720,26 C960,44 1200,76 1440,38 L1440,80 Z"
            fill="#e9ebf7"
          />
          <path d="M0,52 C240,84 480,14 720,32 C960,50 1200,82 1440,44 L1440,30 C1200,68 960,36 720,18 C480,0 240,70 0,38 Z" fill="rgba(255,255,255,0.96)" />
        </svg>
      </div>

      {/* Results — naye list-row system mein, card boxes nahi */}
      <div className="mt-2 px-1">
        {!debouncedSearch && !pending ? (
          <div className="px-4 py-12 text-center">
            <div className="neo-inset mx-auto flex h-16 w-16 items-center justify-center rounded-full text-primary">
              <svg
                aria-hidden
                className="h-8 w-8"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4.3-4.3" />
              </svg>
            </div>
            <p className="mt-4 text-base font-bold text-ink">
              {t("search.emptyTitle")}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-ink/55">
              {t("search.emptyHint")}
            </p>
          </div>
        ) : (loading || pending) && apps.length === 0 ? (
          <Spinner label={t("search.searching")} />
        ) : error ? (
          <div className="mt-6">
            <ErrorBox message={error} onRetry={() => void load()} />
          </div>
        ) : apps.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-ink/55">
            {t("search.noResults")}
          </p>
        ) : (
          <>
            <p className="pt-3 text-xs font-semibold text-ink/50">
              {t(
                total === 1
                  ? "search.resultsCountOne"
                  : "search.resultsCountMany",
                { count: total },
              )}
              {source === "snapshot"
                ? ` • ${t("search.snapshotNote")}`
                : ""}
            </p>
            <div className="flex flex-col">
              {apps.map((app, i) => (
                <FdroidTile
                  key={app.package}
                  app={app}
                  index={i}
                  layout="list"
                />
              ))}
            </div>
            <p className="mt-3 text-center text-xs text-ink/45">
              {t("search.showingCount", {
                shown: apps.length,
                total,
              })}
            </p>
            {total > apps.length && limit < 100 ? (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => setLimit(100)}
                  className="btn-install rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
                >
                  {t("search.showMore")}
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

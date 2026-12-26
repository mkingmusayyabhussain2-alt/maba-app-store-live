"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import Link from "next/link";
import InstallButton, { type InstallState } from "@/components/InstallButton";
import FdroidTile from "@/components/FdroidTile";
import WishlistButton from "@/components/WishlistButton";
import AppBadges from "@/components/AppBadges";
import { ErrorBox, Spinner } from "@/components/ui";
import { apiJson, formatDate, formatSize, initialsOf } from "@/components/types";
import { permissionLabel } from "@/lib/permissions";
import { pushDownloadHistory, pushRecentlyViewed } from "@/lib/local-store";
import type { FdroidApp, FdroidVersion } from "@/components/FdroidSection";

/** Share button — gol safed icon button; Web Share API ho to wahi, warna link copy karo. */
function ShareButton({ app }: { app: FdroidApp }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        const url =
          typeof window !== "undefined"
            ? window.location.href
            : `https://maba-app-store-live.vercel.app/fdroid/${encodeURIComponent(app.package)}`;
        const text = t("detail.shareText", { name: app.name });
        try {
          if (
            typeof navigator !== "undefined" &&
            typeof navigator.share === "function"
          ) {
            await navigator.share({ title: app.name, text, url });
            return;
          }
          throw new Error("share nahi hai");
        } catch {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            // Clipboard blocked ho to kuch na karo.
          }
        }
      }}
      aria-label={copied ? t("detail.linkCopied") : t("detail.share")}
      title={copied ? t("detail.linkCopied") : t("detail.share")}
      className="neo-icon flex h-11 w-11 items-center justify-center rounded-full text-ink transition hover:text-primary"
    >
      {copied ? (
        <svg
          aria-hidden
          className="h-5 w-5 text-primary"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 6L9 17l-5-5" />
        </svg>
      ) : (
        <svg
          aria-hidden
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="M8.6 10.6l6.8-4.2" />
          <path d="M8.6 13.4l6.8 4.2" />
        </svg>
      )}
    </button>
  );
}

/**
 * F-Droid app detail page (client) — /fdroid/<package>.
 * Tile par tap karne se ye page khulta hai; Install dabane par gol
 * progress ring ke saath download hoti hai (apne domain se).
 * Server wrapper (page.tsx) SEO metadata deta hai.
 */
export default function FdroidDetailClient({ pkg }: { pkg: string }) {
  const { t } = useLanguage();
  const tRef = useRef(t);
  tRef.current = t;
  const [app, setApp] = useState<FdroidApp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [similar, setSimilar] = useState<FdroidApp[]>([]);
  /** Version selector — chuni hui version ki details dikhata hai. */
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  /** Download ki haalat — icon ke gird Play Store jesa ring dikhane ke liye. */
  const [downloadState, setDownloadState] = useState<InstallState>({
    status: "idle",
    progress: null,
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await apiJson<{ app: FdroidApp }>(
          await fetch(`/api/fdroid?package=${encodeURIComponent(pkg)}`),
          tRef.current("detail.loadDetailsFailed"),
        );
        if (!cancelled) {
          setApp(data.app ?? null);
          if (data.app) pushRecentlyViewed(data.app.package);
        }
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : tRef.current("detail.loadFailed"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [pkg]);

  // Is jaisi aur apps — pehli category se.
  useEffect(() => {
    if (!app) {
      setSimilar([]);
      return;
    }
    const currentApp = app;
    const firstCategory = currentApp.categories?.[0];
    if (!firstCategory) {
      setSimilar([]);
      return;
    }
    const similarUrl = `/api/fdroid?category=${encodeURIComponent(firstCategory)}&limit=12`;
    let cancelled = false;
    async function loadSimilar() {
      try {
        const data = await apiJson<{ apps: FdroidApp[] }>(
          await fetch(similarUrl),
          tRef.current("detail.similarLoadFailed"),
        );
        if (!cancelled && Array.isArray(data.apps)) {
          setSimilar(
            data.apps
              .filter((a) => a.package !== currentApp.package)
              .slice(0, 8),
          );
        }
      } catch {
        // Section chhupa rahega.
      }
    }
    void loadSimilar();
    return () => {
      cancelled = true;
    };
  }, [app]);

  if (loading) return <Spinner label={t("detail.loadingApp")} />;
  if (error) return <ErrorBox message={error} />;
  if (!app) {
    return (
      <div className="animate-pop-in px-6 py-16 text-center">
        <p className="text-lg font-bold text-ink">{t("detail.notFoundTitle")}</p>
        <p className="mt-2 text-sm text-ink/60">{t("detail.notFoundBody")}</p>
        <Link
          href="/"
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >
          {t("detail.backToStore")}
        </Link>
      </div>
    );
  }

  // Versions ek hi label ke saath kai dafa aa sakti hain (ABI variants,
  // masalan v2.25.3 teen dafa) — har label ki sab se nayi (sab se bara
  // versionCode) rakho, baaki hata do. Ek hi label bache to selector
  // aur history dono chhupa do.
  const uniqueVersions: FdroidVersion[] = (() => {
    if (!app.versions) return [];
    const byLabel = new Map<string, FdroidVersion>();
    for (const v of app.versions) {
      const current = byLabel.get(v.version);
      if (!current || v.versionCode > current.versionCode) {
        byLabel.set(v.version, v);
      }
    }
    return [...byLabel.values()].sort(
      (a, b) => b.versionCode - a.versionCode,
    );
  })();

  // Chuni hui version (default: latest) — selector ke neeche details.
  const selectedVersionInfo =
    uniqueVersions.find((v) => v.versionCode === selectedVersion) ??
    uniqueVersions[0] ??
    null;

  const downloading = downloadState.status === "downloading";
  const ringPct = downloadState.progress;
  const RING_R = 46;
  const RING_C = 2 * Math.PI * RING_R;

  return (
    <div className="animate-fade-up">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          aria-label={t("detail.backToStoreAria")}
          className="neo-icon flex h-11 w-11 items-center justify-center rounded-full text-ink transition hover:text-primary"
        >
          <svg
            aria-hidden
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <ShareButton app={app} />
      </div>

      <div className="mt-2 px-1">
        {/* Bara icon — naram lavender inset panel par gol icon.
            Download ke waqt icon chhota ho kar Play Store jesa gol
            progress ring us ke gird asli % dikhata hai. */}
        <div className="flex items-center justify-center py-4">
          <div className="neo-icon relative flex h-24 w-24 items-center justify-center rounded-full">
            {app.icon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={app.icon}
                alt={t("detail.iconAlt", { name: app.name })}
                className={`rounded-full object-cover shadow-lg ring-4 ring-white transition-all duration-300 ${
                  downloading ? "h-16 w-16" : "h-20 w-20"
                }`}
              />
            ) : (
              <div
                className={`flex items-center justify-center rounded-full bg-gradient-to-br from-violet to-primary font-extrabold text-white shadow-lg ring-4 ring-white transition-all duration-300 ${
                  downloading ? "h-16 w-16 text-2xl" : "h-20 w-20 text-3xl"
                }`}
                aria-hidden
              >
                {initialsOf(app.name)}
              </div>
            )}
            {downloading ? (
              <svg
                className="absolute inset-0 h-full w-full -rotate-90"
                viewBox="0 0 100 100"
                aria-hidden
              >
                <circle
                  cx="50"
                  cy="50"
                  r={RING_R}
                  fill="none"
                  strokeWidth="5"
                  className="stroke-primary/25"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={RING_R}
                  fill="none"
                  strokeWidth="5"
                  strokeLinecap="round"
                  className={
                    ringPct === null
                      ? "animate-spin stroke-primary [transform-origin:center]"
                      : "stroke-primary transition-[stroke-dashoffset] duration-200"
                  }
                  strokeDasharray={RING_C}
                  strokeDashoffset={
                    ringPct === null
                      ? RING_C * 0.75
                      : RING_C * (1 - ringPct / 100)
                  }
                />
              </svg>
            ) : null}
          </div>
        </div>

        <h1 className="mt-4 text-2xl font-black tracking-tight text-ink sm:text-3xl">
          {app.name}
        </h1>
        <p className="mt-0.5 text-sm text-ink/60">
          {app.categories?.[0] ?? t("detail.app")}
        </p>
        <p className="mt-2 text-2xl font-extrabold text-primary">
          {formatSize(app.size)}{" "}
          <span className="text-sm font-bold text-ink/45">
            {t("detail.versionFree", { version: app.version })}
          </span>
        </p>
        <AppBadges align="left" />

        {/* Version chuno — size selector jesi pills (asli versions) */}
        {uniqueVersions.length > 1 ? (
          <div className="mt-5">
            <p className="text-sm font-bold text-ink">{t("detail.chooseVersion")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {uniqueVersions.map((v) => {
                const active =
                  selectedVersionInfo?.versionCode === v.versionCode;
                return (
                  <button
                    key={v.versionCode}
                    type="button"
                    onClick={() => setSelectedVersion(v.versionCode)}
                    aria-pressed={active}
                    className={`rounded-full px-4 py-2 text-sm font-bold transition ${
                      active
                        ? "bg-gradient-to-br from-violet to-primary text-white shadow-[0_6px_16px_rgba(47,47,126,0.35)]"
                        : "neo-chip text-ink/75 hover:text-ink"
                    }`}
                  >
                    v{v.version}
                  </button>
                );
              })}
            </div>
            {selectedVersionInfo ? (
              <p className="mt-2 text-xs text-ink/55">
                v{selectedVersionInfo.version} •{" "}
                {formatSize(selectedVersionInfo.size)}
                {selectedVersionInfo.added
                  ? ` • ${formatDate(new Date(selectedVersionInfo.added).toISOString())}`
                  : ""}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Install + wishlist — screenshot ke Add to Cart row jesa */}
        <div className="mt-6 flex items-center gap-2.5">
          <WishlistButton
            pkg={app.package}
            className="relative right-auto top-auto h-[3.25rem] w-[3.25rem] shrink-0"
            label={t("detail.wishlistSave")}
          />
          <InstallButton
            downloadUrl={`/api/fdroid-download?apk=${encodeURIComponent(app.apk)}`}
            fileName={app.apk}
            expectedSize={app.size}
            trackPackage={app.package}
            onInstallStart={() => pushDownloadHistory(app.package, app.name)}
            onStateChange={setDownloadState}
            className="min-w-0 flex-1"
          />
        </div>
        <p className="mt-3 text-center text-xs leading-relaxed text-ink/55">
          {t("detail.installNote")}
        </p>
      </div>

      <div className="frost-frame mt-6 grid grid-cols-4 divide-x divide-sky-200 border-y-2 py-4">
        <div className="px-2 text-center">
          <p className="text-base font-extrabold tracking-tight text-ink">
            {app.version}
          </p>
          <p className="mt-0.5 text-[11px] text-ink/50">{t("detail.statVersion")}</p>
        </div>
        <div className="px-2 text-center">
          <p className="text-base font-extrabold tracking-tight text-ink">
            {formatSize(app.size)}
          </p>
          <p className="mt-0.5 text-[11px] text-ink/50">{t("detail.statSize")}</p>
        </div>
        <div className="px-2 text-center">
          <p className="truncate text-base font-extrabold tracking-tight text-ink">
            {app.lastUpdated
              ? formatDate(new Date(app.lastUpdated).toISOString())
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink/50">
            {t("detail.statLastUpdate")}
          </p>
        </div>
        <div className="px-2 text-center">
          <p className="text-base font-extrabold tracking-tight text-ink">
            {t("detail.free")}
          </p>
          <p className="mt-0.5 text-[11px] text-ink/50">
            {t("detail.openSource")}
          </p>
        </div>
      </div>

      {app.screenshots && app.screenshots.length > 0 ? (
        <div className="mt-8 px-1">
          <h2 className="snow-heading text-base font-extrabold tracking-tight">
            {t("detail.screenshots")}
          </h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
            {app.screenshots.map((src, i) => (
              <a
                key={src}
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("detail.screenshotView", { n: i + 1 })}
                className="frost-frame shrink-0 overflow-hidden rounded-[1.5rem] shadow-[6px_6px_16px_rgba(163,168,205,0.45)] ring-2 ring-sky-200"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={t("detail.screenshotAlt", { name: app.name, n: i + 1 })}
                  loading="lazy"
                  className="object-cover" style={{ height: 220, width: "auto", maxWidth: "46vw" }}
                />
              </a>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-8 px-1">
        <h2 className="snow-heading text-base font-extrabold tracking-tight">
          {t("detail.about")}
        </h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/75">
          {app.summary?.trim() || t("detail.noDescription")}
        </p>
        <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-ink/50">{t("detail.package")}</dt>
            <dd className="text-right font-semibold text-ink break-all">
              {app.package}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink/50">{t("detail.versionCode")}</dt>
            <dd className="text-right font-semibold text-ink">
              {app.versionCode}
            </dd>
          </div>
          {app.categories && app.categories.length > 0 ? (
            <div className="flex justify-between gap-4">
              <dt className="text-ink/50">{t("detail.category")}</dt>
              <dd className="text-right font-semibold text-ink">
                {app.categories.join(" • ")}
              </dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-4">
            <dt className="text-ink/50">{t("detail.statLastUpdate")}</dt>
            <dd className="text-right font-semibold text-ink">
              {app.lastUpdated
                ? formatDate(new Date(app.lastUpdated).toISOString())
                : "—"}
            </dd>
          </div>
        </dl>
      </div>

      {app.permissions && app.permissions.length > 0 ? (
        <div className="mt-8 px-1">
          <h2 className="snow-heading text-base font-extrabold tracking-tight">
            {t("detail.permissions")}
          </h2>
          <p className="mt-1 text-xs text-ink/50">
            {t("detail.permissionsNote")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {app.permissions.map((p) => (
              <span
                key={p}
                className="neo-chip rounded-full px-3.5 py-1.5 text-xs font-semibold text-ink/80"
              >
                {permissionLabel(p, t)}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {uniqueVersions.length > 1 ? (
        <div className="mt-8 px-1">
          <h2 className="snow-heading text-base font-extrabold tracking-tight">
            {t("detail.versionHistory")}
          </h2>
          <ul className="mt-3 space-y-2">
            {uniqueVersions.map((v, i) => (
              <li
                key={v.versionCode}
                className="flex items-center justify-between gap-3 border-b border-line/70 px-1 py-2.5 text-sm last:border-b-0"
              >
                <span className="font-bold text-ink">
                  v{v.version}
                  {i === 0 ? (
                    <span className="ml-2 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                      {t("detail.latest")}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-xs text-ink/55">
                  {formatSize(v.size)}
                  {v.added
                    ? ` • ${formatDate(new Date(v.added).toISOString())}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {similar.length > 0 ? (
        <div className="mt-8">
          <h2 className="snow-heading text-base font-extrabold tracking-tight">
            {t("detail.similarApps")}
          </h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
            {similar.map((a, i) => (
              <div key={a.package} className="w-24 shrink-0 sm:w-28">
                <FdroidTile app={a} index={i} />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

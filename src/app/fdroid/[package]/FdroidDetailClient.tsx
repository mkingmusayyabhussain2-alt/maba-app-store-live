"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import InstallButton from "@/components/InstallButton";
import FdroidTile from "@/components/FdroidTile";
import WishlistButton from "@/components/WishlistButton";
import AppBadges from "@/components/AppBadges";
import { ErrorBox, Spinner } from "@/components/ui";
import { apiJson, formatDate, formatSize, initialsOf } from "@/components/types";
import { permissionLabel } from "@/lib/permissions";
import { pushDownloadHistory, pushRecentlyViewed } from "@/lib/local-store";
import type { FdroidApp } from "@/components/FdroidSection";

/** Share button — Web Share API ho to wahi, warna link copy karo. */
function ShareButton({ app }: { app: FdroidApp }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        const url =
          typeof window !== "undefined"
            ? window.location.href
            : `https://maba-app-store-live.vercel.app/fdroid/${encodeURIComponent(app.package)}`;
        const text = `${app.name} — MABA App Store se free download karo`;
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
      className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-4 py-2.5 text-sm font-bold text-emerald-100/85 ring-1 ring-white/10 transition hover:bg-white/10"
    >
      <svg
        aria-hidden
        className="h-4 w-4"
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
      {copied ? "Link copied" : "Share karo"}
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
  const [app, setApp] = useState<FdroidApp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [similar, setSimilar] = useState<FdroidApp[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await apiJson<{ app: FdroidApp }>(
          await fetch(`/api/fdroid?package=${encodeURIComponent(pkg)}`),
          "App ki details load nahi ho sakein.",
        );
        if (!cancelled) {
          setApp(data.app ?? null);
          if (data.app) pushRecentlyViewed(data.app.package);
        }
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "App load nahi ho saki.");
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
          "Is jaisi apps load nahi ho sakein.",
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

  if (loading) return <Spinner label="App load ho rahi hai…" />;
  if (error) return <ErrorBox message={error} />;
  if (!app) {
    return (
      <div className="glass animate-pop-in rounded-3xl px-6 py-12 text-center">
        <p className="text-lg font-bold text-emerald-50">App nahi mili</p>
        <p className="mt-2 text-sm text-emerald-100/60">
          Ye app shayad hata di gayi hai ya link ghalat hai.
        </p>
        <Link
          href="/"
          className="btn-install mt-6 inline-flex rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-bold text-emerald-950"
        >
          Store par wapas jao
        </Link>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-300/80 hover:text-emerald-300"
      >
        ← Store par wapas
      </Link>

      <div className="glass glow-green mt-4 rounded-3xl p-5 sm:p-6">
        <div className="flex items-start gap-4">
          {app.icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={app.icon}
              alt={`${app.name} ka icon`}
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
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold text-emerald-50 sm:text-2xl">
              {app.name}
            </h1>
            <p className="mt-0.5 truncate text-sm text-emerald-100/60">
              {app.package}
            </p>
            <p className="mt-1 text-xs text-emerald-100/45">
              Version {app.version} • {formatSize(app.size)}
            </p>
            <AppBadges align="left" />
          </div>
        </div>

        <div className="mt-6">
          <InstallButton
            downloadUrl={`/api/fdroid-download?apk=${encodeURIComponent(app.apk)}`}
            fileName={app.apk}
            label="Install karo"
            expectedSize={app.size}
            onInstallStart={() => pushDownloadHistory(app.package, app.name)}
          />
        </div>
        <div className="mt-3 flex items-center justify-center gap-2">
          <WishlistButton
            pkg={app.package}
            className="relative right-auto top-auto h-10 w-10"
            label="Wishlist mein save karo"
          />
          <ShareButton app={app} />
        </div>
        <p className="mt-3 text-center text-xs leading-relaxed text-emerald-100/55">
          APK download hogi, phir Android install ki permission mangega —
          auto-install nahi hai.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="glass rounded-2xl px-3 py-4 text-center">
          <p className="text-base font-extrabold text-emerald-50">
            {app.version}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-100/50">Version</p>
        </div>
        <div className="glass rounded-2xl px-3 py-4 text-center">
          <p className="text-base font-extrabold text-emerald-50">
            {formatSize(app.size)}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-100/50">Size</p>
        </div>
        <div className="glass rounded-2xl px-3 py-4 text-center">
          <p className="truncate text-base font-extrabold text-emerald-50">
            {app.lastUpdated
              ? formatDate(new Date(app.lastUpdated).toISOString())
              : "—"}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-100/50">
            Aakhri update
          </p>
        </div>
        <div className="glass rounded-2xl px-3 py-4 text-center">
          <p className="text-base font-extrabold text-emerald-50">
            Free
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-100/50">
            Open-source
          </p>
        </div>
      </div>

      {app.screenshots && app.screenshots.length > 0 ? (
        <div className="glass mt-4 rounded-3xl p-5">
          <h2 className="text-base font-extrabold text-emerald-50">
            Screenshots
          </h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
            {app.screenshots.map((src, i) => (
              <a
                key={src}
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Screenshot ${i + 1} bari mein dekho`}
                className="shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/10"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`${app.name} screenshot ${i + 1}`}
                  loading="lazy"
                  className="h-64 w-auto object-cover"
                />
              </a>
            ))}
          </div>
        </div>
      ) : null}

      <div className="glass mt-4 rounded-3xl p-5">
        <h2 className="text-base font-extrabold text-emerald-50">
          App ke baare mein
        </h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-emerald-100/75">
          {app.summary?.trim() ||
            "Is app ki koi description nahi di gayi."}
        </p>
        <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-emerald-100/50">Package</dt>
            <dd className="text-right font-semibold text-emerald-50 break-all">
              {app.package}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-emerald-100/50">Version code</dt>
            <dd className="text-right font-semibold text-emerald-50">
              {app.versionCode}
            </dd>
          </div>
          {app.categories && app.categories.length > 0 ? (
            <div className="flex justify-between gap-4">
              <dt className="text-emerald-100/50">Category</dt>
              <dd className="text-right font-semibold text-emerald-50">
                {app.categories.join(" • ")}
              </dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-4">
            <dt className="text-emerald-100/50">Aakhri update</dt>
            <dd className="text-right font-semibold text-emerald-50">
              {app.lastUpdated
                ? formatDate(new Date(app.lastUpdated).toISOString())
                : "—"}
            </dd>
          </div>
        </dl>
      </div>

      {app.permissions && app.permissions.length > 0 ? (
        <div className="glass mt-4 rounded-3xl p-5">
          <h2 className="text-base font-extrabold text-emerald-50">
            Permissions
          </h2>
          <p className="mt-1 text-xs text-emerald-100/50">
            Ye app install ke baad in cheezon ki ijazat mang sakti hai:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {app.permissions.map((p) => (
              <span
                key={p}
                className="rounded-full bg-white/5 px-3 py-1.5 text-xs font-semibold text-emerald-100/80 ring-1 ring-white/10"
              >
                {permissionLabel(p)}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {app.versions && app.versions.length > 1 ? (
        <div className="glass mt-4 rounded-3xl p-5">
          <h2 className="text-base font-extrabold text-emerald-50">
            Version history
          </h2>
          <ul className="mt-3 space-y-2">
            {app.versions.map((v, i) => (
              <li
                key={v.versionCode}
                className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 py-2.5 text-sm ring-1 ring-white/5"
              >
                <span className="font-bold text-emerald-50">
                  v{v.version}
                  {i === 0 ? (
                    <span className="ml-2 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                      Latest
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-xs text-emerald-100/55">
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
          <h2 className="text-base font-extrabold text-emerald-50">
            Is jaisi aur apps
          </h2>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
            {similar.map((a, i) => (
              <div key={a.package} className="w-40 shrink-0 sm:w-44">
                <FdroidTile app={a} index={i} />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import InstallButton from "@/components/InstallButton";
import { ErrorBox, Spinner } from "@/components/ui";
import { apiJson, formatSize, initialsOf } from "@/components/types";
import type { FdroidApp } from "@/components/FdroidSection";

/**
 * F-Droid app detail page — /fdroid/<package>.
 * Tile par tap karne se ye page khulta hai; Install dabane par gol
 * progress ring ke saath download hoti hai (apne domain se).
 */
export default function FdroidDetailPage({
  params,
}: {
  params: Promise<{ package: string }>;
}) {
  const { package: pkg } = use(params);
  const [app, setApp] = useState<FdroidApp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
        if (!cancelled) setApp(data.app ?? null);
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
          </div>
        </div>

        <div className="mt-6">
          <InstallButton
            downloadUrl={`/api/fdroid-download?apk=${encodeURIComponent(app.apk)}`}
            fileName={app.apk}
            label="Install karo"
            expectedSize={app.size}
          />
        </div>
        <p className="mt-3 text-center text-xs leading-relaxed text-emerald-100/55">
          APK download hogi, phir Android install ki permission mangega —
          auto-install nahi hai.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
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
        </dl>
      </div>
    </div>
  );
}

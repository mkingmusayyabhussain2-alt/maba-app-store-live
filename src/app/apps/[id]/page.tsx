"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import InstallButton from "@/components/InstallButton";
import { AppIcon } from "@/components/AppTile";
import { ErrorBox, Spinner } from "@/components/ui";
import {
  apiJson,
  formatDate,
  formatDownloads,
  formatSize,
  type AppItem,
} from "@/components/types";

export default function AppDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [app, setApp] = useState<AppItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await apiJson<{ app: AppItem }>(
          await fetch(`/api/apps/${encodeURIComponent(id)}`, {
            credentials: "same-origin",
          }),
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
  }, [id]);

  if (loading) return <Spinner label="App load ho rahi hai…" />;
  if (error) return <ErrorBox message={error} />;
  if (!app) {
    return (
      <div className="animate-pop-in px-6 py-16 text-center">
        <p className="text-lg font-bold text-ink">App nahi mili</p>
        <p className="mt-2 text-sm text-ink/60">
          Ye app shayad hata di gayi hai ya link ghalat hai.
        </p>
        <Link
          href="/"
          className="btn-install mt-6 inline-flex rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >
          Store par wapas jao
        </Link>
      </div>
    );
  }

  const stats = [
    { label: "Downloads", value: formatDownloads(app.downloads) },
    { label: "Size", value: formatSize(app.apk_size) },
    { label: "Version", value: app.version || "—" },
    { label: "Category", value: app.category || "—" },
    { label: "Developer", value: app.developer || "—" },
    { label: "Added", value: formatDate(app.created_at) },
  ];

  return (
    <div className="animate-fade-up">
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-sm font-semibold text-primary/80 hover:text-primary"
      >
        ← Store par wapas
      </Link>

      <div className="mt-2 px-1">
        <div className="flex items-center justify-center py-4">
          <span className="neo-icon flex items-center justify-center rounded-full p-2">
            <AppIcon app={app} size="xl" />
          </span>
        </div>
        <h1 className="mt-4 text-2xl font-black tracking-tight text-ink">{app.name}</h1>
        <p className="mt-0.5 text-sm text-ink/60">
          {app.category || "App"} • {app.developer}
        </p>
        <p className="mt-2 text-2xl font-extrabold text-primary">
          {formatSize(app.apk_size)}{" "}
          <span className="text-sm font-bold text-ink/45">
            v{app.version || "—"}
          </span>
        </p>

        <div className="mt-6">
          <InstallButton
            downloadUrl={`/api/apps/${encodeURIComponent(app.id)}/download`}
            fileName={`${app.name || "app"}.apk`}
            label="Install karo"
            expectedSize={app.apk_size ?? undefined}
            trackPackage={app.package_name ?? app.id}
            className="w-full"
          />
        </div>
        <p className="mt-3 text-center text-xs leading-relaxed text-ink/55">
          APK download hogi, phir Android install ki permission mangega —
          auto-install nahi hai.
        </p>
      </div>

      {app.screenshots && app.screenshots.length > 0 ? (
        <div className="mt-8 px-1">
          <h2 className="snow-heading text-base font-extrabold tracking-tight">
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
                className="frost-frame shrink-0 overflow-hidden rounded-[1.5rem] shadow-[6px_6px_16px_rgba(163,168,205,0.45)] ring-2 ring-sky-200"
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

      <div className="mt-6 grid grid-cols-3 divide-x divide-line border-y border-line py-4">
        {stats.slice(0, 3).map((s) => (
          <div key={s.label} className="px-2 text-center">
            <p className="text-base font-extrabold tracking-tight text-ink">{s.value}</p>
            <p className="mt-0.5 text-[11px] text-ink/50">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 px-1">
        <h2 className="snow-heading text-base font-extrabold tracking-tight">
          App ke baare mein
        </h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/75">
          {app.description?.trim() || "Is app ki koi description nahi di gayi."}
        </p>
        <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
          {stats.slice(3).map((s) => (
            <div key={s.label} className="flex justify-between gap-4">
              <dt className="text-ink/50">{s.label}</dt>
              <dd className="text-right font-semibold text-ink">
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

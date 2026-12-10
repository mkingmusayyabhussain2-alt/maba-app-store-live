"use client";

import Link from "next/link";
import { formatSize, initialsOf } from "@/components/types";
import AppBadges from "@/components/AppBadges";
import WishlistButton from "@/components/WishlistButton";
import type { FdroidApp } from "@/components/FdroidSection";

/**
 * F-Droid app tile — grid, rows aur similar apps mein aik jaisa dikhta hai.
 * Poora tile detail page ka link hai; dil (wishlist) alag button hai
 * taake us par tap karne se page na khule.
 * `layout="list"` par compact horizontal row banti hai (list view ke liye).
 */
export default function FdroidTile({
  app,
  index = 0,
  showHeart = true,
  layout = "grid",
}: {
  app: FdroidApp;
  index?: number;
  showHeart?: boolean;
  layout?: "grid" | "list";
}) {
  if (layout === "list") {
    return (
      <div
        className="tile glass animate-fade-up relative flex items-center gap-3 rounded-3xl p-3"
        style={{ animationDelay: `${Math.min(index, 11) * 55}ms` }}
      >
        <Link
          href={`/fdroid/${encodeURIComponent(app.package)}`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          {app.icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={app.icon}
              alt={`${app.name} ka icon`}
              loading="lazy"
              className="h-12 w-12 shrink-0 rounded-xl object-cover shadow-lg ring-1 ring-white/10"
            />
          ) : (
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-lg font-extrabold text-white shadow-lg ring-1 ring-white/10"
              aria-hidden
            >
              {initialsOf(app.name)}
            </div>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-emerald-50">
              {app.name}
            </span>
            <span className="mt-0.5 block truncate text-xs text-emerald-100/55">
              {app.summary}
            </span>
            <span className="mt-0.5 block text-[11px] text-emerald-100/45">
              v{app.version} • {formatSize(app.size)}
            </span>
            <AppBadges align="left" />
          </span>
          <span className="btn-install inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-500 px-4 py-2 text-sm font-bold text-emerald-950">
            Install
          </span>
        </Link>
        {showHeart ? (
          <WishlistButton
            pkg={app.package}
            className="relative right-auto top-auto shrink-0"
          />
        ) : null}
      </div>
    );
  }

  return (
    <div
      className="tile glass animate-fade-up relative rounded-3xl"
      style={{ animationDelay: `${Math.min(index, 11) * 55}ms` }}
    >
      <Link
        href={`/fdroid/${encodeURIComponent(app.package)}`}
        className="flex flex-col items-center rounded-3xl p-4 text-center"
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
        <AppBadges />
        <span className="btn-install mt-3 inline-flex w-full items-center justify-center rounded-full bg-emerald-500 px-3 py-2 text-sm font-bold text-emerald-950">
          Install
        </span>
      </Link>
      {showHeart ? (
        <WishlistButton pkg={app.package} className="absolute right-2 top-2" />
      ) : null}
    </div>
  );
}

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
 * Rating stars nahi dikhate — catalog mein koi rating/review data nahi
 * hota, is liye fake number banana ghalat hoga.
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
  const category = app.categories?.[0] ?? app.summary;

  if (layout === "list") {
    return (
      <div
        className="tile glass animate-fade-up relative flex items-center gap-3 rounded-[2rem] p-3"
        style={{ animationDelay: `${Math.min(index, 11) * 55}ms` }}
      >
        <Link
          href={`/fdroid/${encodeURIComponent(app.package)}`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="neo-inset flex h-14 w-14 shrink-0 items-center justify-center rounded-full">
            {app.icon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={app.icon}
                alt={`${app.name} ka icon`}
                loading="lazy"
                className="h-12 w-12 rounded-full object-cover shadow-sm ring-2 ring-white"
              />
            ) : (
              <div
                className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-violet to-primary text-lg font-extrabold text-white shadow-sm ring-2 ring-white"
                aria-hidden
              >
                {initialsOf(app.name)}
              </div>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-ink">
              {app.name}
            </span>
            <span className="mt-0.5 block truncate text-xs text-ink/55">
              {category}
            </span>
            <span className="mt-0.5 block text-[11px] text-ink/45">
              v{app.version} • {formatSize(app.size)}
            </span>
            <AppBadges align="left" />
          </span>
          <span className="btn-install inline-flex shrink-0 items-center justify-center rounded-full bg-primary px-4 py-2 text-sm font-bold text-white">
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
      className="tile glass animate-fade-up relative rounded-[2rem] p-3.5"
      style={{ animationDelay: `${Math.min(index, 11) * 55}ms` }}
    >
      <Link
        href={`/fdroid/${encodeURIComponent(app.package)}`}
        className="block rounded-[1.75rem] text-left"
      >
        {/* Icon panel — naram lavender inset, gol icon */}
        <span className="neo-inset flex items-center justify-center rounded-[1.75rem] px-3 py-4">
          {app.icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={app.icon}
              alt={`${app.name} ka icon`}
              loading="lazy"
              className="h-20 w-20 rounded-full object-cover shadow-md ring-4 ring-white"
            />
          ) : (
            <div
              className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-violet to-primary text-2xl font-extrabold text-white shadow-md ring-4 ring-white"
              aria-hidden
            >
              {initialsOf(app.name)}
            </div>
          )}
        </span>
        <span className="block px-1 pt-3">
          <span className="block truncate text-sm font-extrabold text-ink">
            {app.name}
          </span>
          <span className="mt-0.5 block truncate text-xs text-ink/55">
            {category}
          </span>
          <AppBadges align="left" />
          <span className="mt-2.5 flex items-end justify-between gap-2">
            <span className="min-w-0">
              <span className="block text-base font-extrabold leading-none text-primary">
                {formatSize(app.size)}
              </span>
              <span className="mt-1 block text-[11px] text-ink/45">
                v{app.version}
              </span>
            </span>
            <span
              aria-hidden
              className="btn-install flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold leading-none text-white"
            >
              +
            </span>
          </span>
        </span>
      </Link>
      {showHeart ? (
        <WishlistButton pkg={app.package} className="absolute right-2 top-2" />
      ) : null}
    </div>
  );
}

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
        className="tile glass animate-fade-up relative flex items-center gap-3 rounded-3xl p-3"
        style={{ animationDelay: `${Math.min(index, 11) * 55}ms` }}
      >
        <Link
          href={`/fdroid/${encodeURIComponent(app.package)}`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-mint">
            {app.icon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={app.icon}
                alt={`${app.name} ka icon`}
                loading="lazy"
                className="h-12 w-12 rounded-lg object-cover shadow-sm ring-1 ring-line"
              />
            ) : (
              <div
                className="flex h-12 w-12 items-center justify-center rounded-lg bg-gradient-to-br from-leaf to-leaf-deep text-lg font-extrabold text-white shadow-sm ring-1 ring-line"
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
          <span className="btn-install inline-flex shrink-0 items-center justify-center rounded-full bg-leaf px-4 py-2 text-sm font-bold text-white">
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
      className="tile glass animate-fade-up relative rounded-[1.75rem] p-3"
      style={{ animationDelay: `${Math.min(index, 11) * 55}ms` }}
    >
      <Link
        href={`/fdroid/${encodeURIComponent(app.package)}`}
        className="block rounded-[1.5rem] text-left"
      >
        {/* Icon panel — screenshot ki shoe wali mint background jesa */}
        <span className="flex items-center justify-center rounded-2xl bg-mint px-3 py-4">
          {app.icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={app.icon}
              alt={`${app.name} ka icon`}
              loading="lazy"
              className="h-20 w-20 rounded-2xl object-cover shadow-md ring-1 ring-line"
            />
          ) : (
            <div
              className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-leaf to-leaf-deep text-2xl font-extrabold text-white shadow-md ring-1 ring-line"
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
              <span className="block text-base font-extrabold leading-none text-leaf">
                {formatSize(app.size)}
              </span>
              <span className="mt-1 block text-[11px] text-ink/45">
                v{app.version}
              </span>
            </span>
            <span
              aria-hidden
              className="btn-install flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-leaf text-xl font-bold leading-none text-white shadow-[0_4px_12px_rgba(11,107,63,0.35)]"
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

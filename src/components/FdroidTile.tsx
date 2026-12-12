"use client";

import Link from "next/link";
import { formatSize, initialsOf } from "@/components/types";
import AppBadges from "@/components/AppBadges";
import WishlistButton from "@/components/WishlistButton";
import type { FdroidApp } from "@/components/FdroidSection";
import { useLanguage } from "@/lib/i18n";

/**
 * Catalog app item — card-box system khatam: naram gol icon tile,
 * neeche naam aur size, seedha lavender background par (reference
 * design jesa). Poora item detail page ka link hai; dil (wishlist)
 * alag button hai taake us par tap karne se page na khule.
 * `layout="list"` par saaf list row banti hai — icon left, naam +
 * category/size, right par + button, neeche halki hairline.
 * Rating stars nahi dikhate — catalog mein koi rating/review data
 * nahi hota, is liye fake number banana ghalat hoga.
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
  const { t } = useLanguage();
  const category = app.categories?.[0] ?? app.summary;
  const delay = { animationDelay: `${Math.min(index, 11) * 55}ms` };

  const icon = (sizeClass: string, textClass: string) =>
    app.icon ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={app.icon}
        alt={t("tile.iconAlt", { name: app.name })}
        loading="lazy"
        className={`${sizeClass} rounded-full object-cover shadow-md ring-4 ring-white`}
      />
    ) : (
      <span
        className={`${sizeClass} ${textClass} flex items-center justify-center rounded-full bg-gradient-to-br from-violet to-primary font-extrabold text-white shadow-md ring-4 ring-white`}
        aria-hidden
      >
        {initialsOf(app.name)}
      </span>
    );

  if (layout === "list") {
    return (
      <div
        className="snow-row animate-fade-up relative flex items-center gap-3 border-b border-line/70 py-3 last:border-b-0"
        style={delay}
      >
        <Link
          href={`/fdroid/${encodeURIComponent(app.package)}`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="neo-icon flex shrink-0 items-center justify-center rounded-full p-1.5">
            {icon("h-12 w-12", "text-lg")}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-ink">
              {app.name}
            </span>
            <span className="mt-0.5 block truncate text-xs text-ink/55">
              {category} • {formatSize(app.size)}
            </span>
            <span className="mt-0.5 block text-[11px] text-ink/45">
              {t("tile.versionFree", { version: app.version })}
            </span>
            <AppBadges align="left" />
          </span>
          <span
            aria-hidden
            className="btn-install flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold leading-none text-white"
          >
            +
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
    <div className="animate-fade-up relative" style={delay}>
      <Link
        href={`/fdroid/${encodeURIComponent(app.package)}`}
        className="flex flex-col items-center px-1 py-2 text-center"
      >
        <span className="neo-icon flex items-center justify-center rounded-full p-2">
          {icon("h-[4.5rem] w-[4.5rem]", "text-2xl")}
        </span>
        <span className="mt-2.5 block w-full truncate text-[13px] font-extrabold leading-tight text-ink">
          {app.name}
        </span>
        <span className="mt-0.5 block w-full truncate text-[11px] text-ink/55">
          {category}
        </span>
        <span className="mt-1 block text-[13px] font-extrabold leading-none text-primary">
          {formatSize(app.size)}
        </span>
        <span className="mt-1 block text-[11px] text-ink/45">
          v{app.version}
        </span>
      </Link>
      {showHeart ? (
        <WishlistButton pkg={app.package} className="absolute right-0 top-0" />
      ) : null}
    </div>
  );
}

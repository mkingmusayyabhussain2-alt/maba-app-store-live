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
  const ROW_GRADIENTS = [
    "linear-gradient(135deg,#f472b6,#db2777)",
    "linear-gradient(135deg,#4ade80,#16a34a)",
    "linear-gradient(135deg,#fb923c,#ea580c)",
    "linear-gradient(135deg,#38bdf8,#2563eb)",
    "linear-gradient(135deg,#a855f7,#7c3aed)",
  ];

  const icon = (sizeClass: string, textClass: string) =>
    app.icon ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={app.icon}
        alt={t("tile.iconAlt", { name: app.name })}
        loading="lazy"
        className={`${sizeClass} rounded-[1.15rem] object-cover shadow-md ring-1 ring-violet-100`}
      />
    ) : (
      <span
        className={`${sizeClass} ${textClass} flex items-center justify-center rounded-[1.15rem] bg-gradient-to-br from-violet-500 to-pink-500 font-extrabold text-white shadow-md`}
        aria-hidden
      >
        {initialsOf(app.name)}
      </span>
    );

  if (layout === "list") {
    return (
      <div
        className="animate-fade-up relative flex h-[5.25rem] items-center gap-3 rounded-[1.4rem] bg-white px-3.5 shadow-[0_10px_24px_rgba(124,58,237,.08)] ring-1 ring-violet-50"
        style={delay}
      >
        <Link
          href={`/fdroid/${encodeURIComponent(app.package)}`}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="flex shrink-0 items-center justify-center">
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
            className="rang-install w-[5.5rem] shrink-0 rounded-full px-2 py-2 text-center text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(124,58,237,.3)]"
            style={{ background: ROW_GRADIENTS[index % ROW_GRADIENTS.length] }}
          >
            {t("home.installShort")}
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
    <div className="animate-fade-up relative h-full" style={delay}>
      <Link
        href={`/fdroid/${encodeURIComponent(app.package)}`}
        className="flex h-full min-h-[11.5rem] flex-col items-center rounded-[1.6rem] bg-white px-2 pb-3 pt-4 text-center shadow-[0_10px_24px_rgba(124,58,237,.08)] ring-1 ring-violet-50"
      >
        {icon("h-[4.5rem] w-[4.5rem]", "text-2xl")}
        <span className="mt-3 line-clamp-2 block h-9 w-full text-[13px] font-extrabold leading-tight text-ink">
          {app.name}
        </span>
        <span className="mt-1 block text-[13px] font-extrabold leading-none text-primary">
          {formatSize(app.size)}
        </span>
        <span
          aria-hidden
          className="rang-install mt-auto w-[5.5rem] rounded-full px-2 py-1.5 text-center text-[11px] font-extrabold text-white shadow-[0_8px_18px_rgba(124,58,237,.3)]"
          style={{ background: ROW_GRADIENTS[index % ROW_GRADIENTS.length] }}
        >
          {t("home.installShort")}
        </span>
      </Link>
      {showHeart ? (
        <WishlistButton pkg={app.package} className="absolute right-1.5 top-1.5" />
      ) : null}
    </div>
  );
}

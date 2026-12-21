"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/i18n";

/** Desktop top nav — purane routes (Release/Admin समेत). */
const TOP_NAV = [
  { href: "/", labelKey: "nav.store" },
  { href: "/release", labelKey: "nav.release" },
  { href: "/account", labelKey: "nav.account" },
  { href: "/search", labelKey: "common.search" },
  { href: "/admin", labelKey: "nav.admin" },
] as const;

/** Mobile bottom nav — Home, Apps, Release, Search, Profile. Release beech mein saaf.
 * Har icon apne rang mein, label neeche, active wala highlighted. */
const BOTTOM_NAV = [
  { href: "/", labelKey: "nav.home", icon: "home", color: "#2563eb", bg: "#dbeafe" },
  { href: "/#sab-apps", labelKey: "nav.apps", icon: "grid", color: "#ea580c", bg: "#ffedd5" },
  { href: "/release", labelKey: "nav.release", icon: "upload", color: "#7c3aed", bg: "#ede9fe" },
  { href: "/search", labelKey: "common.search", icon: "search", color: "#db2777", bg: "#fce7f3" },
  { href: "/account", labelKey: "nav.profile", icon: "user", color: "#16a34a", bg: "#dcfce7" },
] as const;

type IconName = (typeof BOTTOM_NAV)[number]["icon"];

function NavIcon({ name }: { name: IconName }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-6 w-6",
    "aria-hidden": true,
  };
  if (name === "home") {
    return (
      <svg {...common}>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5" />
        <path d="M9.5 21v-6h5v6" />
      </svg>
    );
  }
  if (name === "grid") {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (name === "game") {
    return (
      <svg {...common}>
        <path d="M17.3 5H6.7a4.7 4.7 0 0 0-4.6 5.6l1 5A3.5 3.5 0 0 0 6.5 19h11a3.5 3.5 0 0 0 3.4-3.4l1-5A4.7 4.7 0 0 0 17.3 5Z" />
        <path d="M6 12h4M8 10v4M15 13h.01M18 11h.01" />
      </svg>
    );
  }
  if (name === "upload") {
    return (
      <svg {...common}>
        <path d="M12 16V4" />
        <path d="m6 10 6-6 6 6" />
        <path d="M4 20h16" />
      </svg>
    );
  }
  if (name === "search") {
    return (
      <svg {...common}>
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-4.3-4.3" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}

export function TopNav() {
  const pathname = usePathname();
  const { t } = useLanguage();
  return (
    <nav className="hidden items-center gap-1 lg:flex" aria-label={t("nav.mainAria")}>
      {TOP_NAV.map((item) => {
        const active =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              active
                ? "bg-gradient-to-r from-violet-600 to-pink-500 text-white shadow-[0_8px_20px_rgba(192,38,211,.35)]"
                : "text-slate-600 hover:bg-white hover:text-slate-900"
            }`}
          >
            {t(item.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href.startsWith("/#")) return false;
    return pathname.startsWith(href);
  };
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-50 md:hidden"
      aria-label={t("nav.bottomAria")}
    >
      <div className="grid grid-cols-5 border-t border-violet-100 bg-white/95 px-1 pb-[max(0.55rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-10px_30px_rgba(124,58,237,.14)] backdrop-blur">
        {BOTTOM_NAV.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.labelKey}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className="flex min-w-0 flex-col items-center gap-0.5 text-[11px] font-bold"
              style={{ color: active ? item.color : "#64748b" }}
            >
              <span
                aria-hidden
                className="flex h-9 w-14 items-center justify-center rounded-full transition"
                style={{
                  color: item.color,
                  background: active ? item.bg : "transparent",
                }}
              >
                <NavIcon name={item.icon} />
              </span>
              {t(item.labelKey)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

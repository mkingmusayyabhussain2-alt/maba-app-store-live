"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/i18n";

const NAV = [
  { href: "/", labelKey: "nav.store", icon: "store" },
  { href: "/release", labelKey: "nav.release", icon: "upload" },
  { href: "/account", labelKey: "nav.account", icon: "user" },
  { href: "/search", labelKey: "common.search", icon: "search" },
  { href: "/admin", labelKey: "nav.admin", icon: "shield" },
] as const;

type IconName = (typeof NAV)[number]["icon"];

/** Asli vector icons — emoji ki jagah, Play Store jesa saaf look. */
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
  if (name === "store") {
    return (
      <svg {...common}>
        <path d="M4 7l1.2-4h13.6L20 7" />
        <path d="M4 7h16v13H4z" />
        <path d="M9 20v-6h6v6" />
      </svg>
    );
  }
  if (name === "upload") {
    return (
      <svg {...common}>
        <path d="M12 16V4" />
        <path d="M6 10l6-6 6 6" />
        <path d="M4 20h16" />
      </svg>
    );
  }
  if (name === "user") {
    return (
      <svg {...common}>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0116 0" />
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
      <path d="M12 3l7 3v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function TopNav() {
  const pathname = usePathname();
  const { t } = useLanguage();
  return (
    <nav className="hidden items-center gap-1 md:flex" aria-label={t("nav.mainAria")}>
      {NAV.map((item) => {
        const active =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              active
                ? "bg-white text-navy shadow-[0_6px_16px_rgba(8,8,32,0.35)]"
                : "text-white/70 hover:bg-white/10 hover:text-white"
            }`}
          >
            {t(item.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Mobile bottom bar — halki soft floating bar, beech mein utha hua
 * gol Store button (reference design jesa). Release/Account left,
 * Search/Admin right — paanch barabar slots, Store bilkul center mein.
 */
export function BottomNav() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
  const side = NAV.filter((item) => item.href !== "/");
  const store = NAV[0];

  const sideLink = (item: (typeof NAV)[number]) => {
    const active = isActive(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex min-w-0 flex-col items-center gap-0.5 text-[11px] font-semibold transition ${
          active ? "text-white" : "text-[#bae6fd] hover:text-[#f0f9ff]"
        }`}
      >
        <span
          aria-hidden
          className={`snow-cap-sm flex h-10 w-10 items-center justify-center rounded-full leading-none transition ${
            active ? "bg-[rgba(186,230,253,0.25)] text-[#2563eb]" : "text-white/55"
          }`}
        >
          <NavIcon name={item.icon} />
        </span>
        {t(item.labelKey)}
      </Link>
    );
  };

  const storeActive = isActive(store.href);
  return (
    <nav
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 md:hidden"
      aria-label={t("nav.bottomAria")}
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-end rounded-[2rem] bg-white/95 px-2 pb-2.5 pt-3 shadow-[0_18px_36px_rgba(183,110,79,0.3)]">
        {sideLink(side[0])}
        {sideLink(side[1])}
        <Link
          href={store.href}
          aria-current={storeActive ? "page" : undefined}
          className={`flex flex-col items-center gap-1 text-[11px] font-bold transition ${
            storeActive ? "text-[#2563eb]" : "text-[#bae6fd] hover:text-[#f0f9ff]"
          }`}
        >
          <span
            aria-hidden
            className={`snow-cap-sm -mt-9 flex h-16 w-16 items-center justify-center rounded-full leading-none ring-[6px] ring-[#f7faf8] transition ${
              storeActive
                ? "bg-gradient-to-br from-violet to-primary text-white shadow-[0_10px_24px_rgba(47,47,126,0.45)]"
                : "neo-icon text-primary"
            }`}
          >
            <NavIcon name={store.icon} />
          </span>
          {t(store.labelKey)}
        </Link>
        {sideLink(side[2])}
        {sideLink(side[3])}
      </div>
    </nav>
  );
}

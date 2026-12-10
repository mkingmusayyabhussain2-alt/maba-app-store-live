"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Store", icon: "store" },
  { href: "/release", label: "Release", icon: "upload" },
  { href: "/account", label: "Account", icon: "user" },
  { href: "/admin", label: "Admin", icon: "shield" },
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
  return (
    <svg {...common}>
      <path d="M12 3l7 3v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function TopNav() {
  const pathname = usePathname();
  return (
    <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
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
                ? "bg-leaf/20 text-leaf shadow-[0_0_16px_rgba(11,107,63,0.18)]"
                : "text-ink/70 hover:bg-white hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="glass-strong fixed inset-x-0 bottom-0 z-50 border-t border-line md:hidden"
      aria-label="Bottom navigation"
    >
      <div className="mx-auto grid max-w-md grid-cols-4">
        {NAV.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
                active
                  ? "text-leaf"
                  : "text-ink/55 hover:text-ink"
              }`}
            >
              <span
                aria-hidden
                className={`flex h-9 w-9 items-center justify-center rounded-full leading-none transition ${
                  active
                    ? "bg-leaf text-white shadow-[0_4px_12px_rgba(11,107,63,0.35)]"
                    : "text-ink/55"
                }`}
              >
                <NavIcon name={item.icon} />
              </span>
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

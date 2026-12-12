"use client";

import { useLanguage } from "@/lib/i18n";

/**
 * Verified + Open Source badges — F-Droid catalog ki apps ke liye.
 * Ye sach hai: catalog ki har app open source hai aur review ke baad
 * shamil hoti hai. Tile aur detail page dono mein aik jaisa dikhta hai.
 */
export default function AppBadges({
  align = "center",
}: {
  align?: "center" | "left";
}) {
  const { t } = useLanguage();
  return (
    <span
      className={`mt-1.5 flex flex-wrap gap-1 ${
        align === "center" ? "justify-center" : "justify-start"
      }`}
    >
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary shadow-[inset_2px_2px_5px_rgba(163,168,205,0.35),inset_-2px_-2px_5px_rgba(255,255,255,0.9)]">
        <svg
          aria-hidden
          className="h-3 w-3"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 6L9 17l-5-5" />
        </svg>
        {t("badges.verified")}
      </span>
      <span className="neo-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold text-ink/70">
        <svg
          aria-hidden
          className="h-3 w-3"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M8 6l-5 6 5 6" />
          <path d="M16 6l5 6-5 6" />
        </svg>
        {t("badges.openSource")}
      </span>
    </span>
  );
}

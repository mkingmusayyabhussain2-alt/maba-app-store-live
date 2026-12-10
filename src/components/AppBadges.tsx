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
  return (
    <span
      className={`mt-1.5 flex flex-wrap gap-1 ${
        align === "center" ? "justify-center" : "justify-start"
      }`}
    >
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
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
        Verified
      </span>
      <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold text-emerald-100/70 ring-1 ring-white/10">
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
        Open Source
      </span>
    </span>
  );
}

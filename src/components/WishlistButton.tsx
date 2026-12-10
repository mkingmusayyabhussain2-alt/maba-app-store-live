"use client";

import { useEffect, useState } from "react";
import {
  getWishlist,
  isWishlisted,
  toggleWishlist,
} from "@/lib/local-store";

/**
 * Wishlist heart button — dil bhar jaye to app save hai.
 * Dusri jagah se badle to "maba:wishlist-changed" event se update ho.
 */
export default function WishlistButton({
  pkg,
  className = "",
  label,
}: {
  pkg: string;
  className?: string;
  label?: string;
}) {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSaved(isWishlisted(pkg));
    const sync = () => setSaved(isWishlisted(pkg));
    window.addEventListener("maba:wishlist-changed", sync);
    return () => window.removeEventListener("maba:wishlist-changed", sync);
  }, [pkg]);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setSaved(toggleWishlist(pkg));
      }}
      aria-label={saved ? "Wishlist se hatao" : "Wishlist mein save karo"}
      aria-pressed={saved}
      title={label ?? (saved ? "Wishlist se hatao" : "Wishlist mein save karo")}
      className={`flex h-8 w-8 items-center justify-center rounded-full shadow-lg ring-1 transition ${
        saved
          ? "bg-emerald-500 text-emerald-950 ring-emerald-400"
          : "bg-black/50 text-emerald-100/80 ring-white/15 backdrop-blur hover:bg-black/70 hover:text-emerald-300"
      } ${className}`}
    >
      <svg
        aria-hidden
        className="h-4.5 w-4.5"
        viewBox="0 0 24 24"
        fill={saved ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      </svg>
    </button>
  );
}

/** Wishlist mein kitni apps hain — count badge ke liye hook. */
export function useWishlistCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const sync = () => setCount(getWishlist().length);
    sync();
    window.addEventListener("maba:wishlist-changed", sync);
    return () => window.removeEventListener("maba:wishlist-changed", sync);
  }, []);
  return count;
}

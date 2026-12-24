"use client";

/**
 * AdSlot — MABA App Store ka sirf AIK chhota banner ad (320x50).
 *
 * Musayyab ka order (2026-12-23): ads bohat kam hon — poori store
 * mein sirf ye aik jagah hai (homepage, Popular Apps ke neeche).
 * Koi popup, koi interstitial, koi doosra banner nahi.
 *
 * Network: Adsterra publisher account "mabaappstore", website
 * maba-app-store-live.vercel.app (Approved), ad unit 320x50_1.
 * Code 2026-12-24 ko Adsterra dashboard se liya gaya.
 */
import { useEffect, useRef } from "react";

export default function AdSlot() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || el.dataset.loaded) return;
    el.dataset.loaded = "1";

    const opts = document.createElement("script");
    opts.text =
      "atOptions = {'key':'7dc93223457a3565ce0a79a12580e605','format':'iframe','height':50,'width':320,'params':{}};";
    el.appendChild(opts);

    const invoke = document.createElement("script");
    invoke.setAttribute("data-cfasync", "false");
    invoke.src =
      "https://bellnewyork.org/22/7dc93223457a3565ce0a79a12580e605";
    el.appendChild(invoke);
  }, []);

  return (
    <div
      aria-label="Advertisement"
      className="mt-5 flex min-h-[50px] items-center justify-center overflow-hidden"
    >
      <div ref={ref} style={{ width: 320, height: 50 }} />
    </div>
  );
}

"use client";

import { useEffect } from "react";
import { getOrCreateDeviceId } from "@/lib/device-id";

/**
 * Active ping — store khulne par session mein aik dafa
 * /api/track-active ko anonymous ping jata hai taake owner ko
 * pata chale kitne log app par active hain.
 *
 * Sirf random device UUID + platform (apk/browser) jata hai —
 * koi naam, email ya IP nahi. Koi UI nahi, fail ho to khamoshi.
 */
export default function ActivePing() {
  useEffect(() => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      if (window.localStorage.getItem("maba-active-pinged") === today) return;
      const deviceId = getOrCreateDeviceId();
      if (!deviceId) return;
      const inApp =
        navigator.userAgent.includes("MABAAppStore") ||
        "MabaApp" in window;
      window.localStorage.setItem("maba-active-pinged", today);
      void fetch("/api/track-active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId,
          platform: inApp ? "apk" : "browser",
        }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Hisaab na bhi bane to store wese hi chalta rahe.
    }
  }, []);

  return null;
}

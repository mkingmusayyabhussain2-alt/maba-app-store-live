"use client";

import { useEffect, useState } from "react";
import { SnowflakeIcon } from "@/components/Snowfall";
import { useLanguage } from "@/lib/i18n";

/**
 * Offline support:
 *  - Service Worker register karta hai (public/sw.js) taake internet
 *    na ho tab bhi store khule aur aakhri dekhi hui apps nazar aayen.
 *  - Internet band ho to upar chhoti si winter pill dikhata hai:
 *    "Internet nahi hai — purani list dikha raha hun".
 *  - Internet wapas aaye to browsing pages (home/search/detail) khud
 *    refresh ho jate hain taake taaza list aa jaye. Form walay pages
 *    (account/release/admin) refresh NAHI hote — likha hua na ude.
 */
export default function OfflineSupport() {
  const { t } = useLanguage();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          // Har khulne par naya SW check karo (deploy ke baad purana na phanse).
          reg.update().catch(() => {});
        })
        .catch(() => {
          // SW na lage to store online wese hi chalta rahe ga.
        });
    }

    let wasOffline = !navigator.onLine;
    setOffline(wasOffline);

    const goOffline = () => {
      wasOffline = true;
      setOffline(true);
    };
    const goOnline = () => {
      setOffline(false);
      if (!wasOffline) return;
      wasOffline = false;
      const path = window.location.pathname;
      const browsing =
        path === "/" || path === "/search" || path.startsWith("/fdroid/");
      if (browsing) {
        // Taaza list ke liye aik dafa refresh.
        window.location.reload();
      }
    };

    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="pointer-events-none fixed left-1/2 top-3 z-[60] -translate-x-1/2"
    >
      <div className="flex items-center gap-2 whitespace-nowrap rounded-full bg-[#141433]/95 px-4 py-2 text-[12px] font-bold text-sky-100 shadow-[0_10px_30px_rgba(8,8,32,0.5),inset_0_3px_0_rgba(255,255,255,0.85)] ring-1 ring-sky-200/40 backdrop-blur">
        <SnowflakeIcon className="h-3.5 w-3.5 shrink-0 text-sky-200" />
        {t("offline.banner")}
      </div>
    </div>
  );
}

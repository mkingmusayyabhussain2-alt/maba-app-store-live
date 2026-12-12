"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { getOrCreateDeviceId } from "@/lib/device-id";

type Status = "idle" | "downloading" | "done" | "error";

/**
 * Download kis raaste se ho rahi hai:
 *  - browser: aam browser — fetch se asli % ke saath.
 *  - bridge:  MABA App v1.4.0+ — app asli %/haalat CustomEvents se
 *             bhejta hai, page aur neeche wali bar ek hi baat kehte hain.
 *  - legacy:  purani MABA App (bridge nahi) — page ko asli haalat maloom
 *             nahi, is liye jhoota "Download ho gaya" kabhi nahi dikhata.
 */
type Mode = "browser" | "bridge" | "legacy";

/** Detail page ko icon ring ke liye download ki haalat. */
export type InstallState = { status: Status; progress: number | null };

declare global {
  interface Window {
    /** MABA App (v1.4.0+) ka bridge — purani app mein nahi hota. */
    MabaApp?: {
      cancelDownload: () => void;
      installDownloaded: () => void;
    };
  }
}

const RING_R = 24;
const RING_C = 2 * Math.PI * RING_R;

/**
 * Play Store jesa Install button — gol progress ring ke saath.
 * Download HAMARE domain se hota hai (downloadUrl hamesha apna API route
 * hona chahiye, koi bahar ka link nahi).
 *
 * Browser mein asli progress Content-Length se milti hai; Vercel streaming
 * par Content-Length hata deta hai, is liye detail page se maloom APK size
 * `expectedSize` ke tor par diya jata hai aur wohi % ka total banta hai.
 * Length bilkul na mile to indeterminate spinner + seedha anchor download;
 * network/CORS fail ho to bhi anchor fallback; HTTP error (404 waghera)
 * par error + retry.
 *
 * MABA App ke andar blob download kaam nahi karta — seedha real URL anchor
 * download hota hai aur app ka DownloadManager use pakarta hai. Nayi app
 * (bridge wali) asli % aur mukammal/nakaam/cancel ki khabar CustomEvents
 * se deti hai: ring asli % dikhata hai, Cancel button download rokta hai,
 * aur "Download ho gaya" sirf tab aata hai jab download waqai mukammal ho
 * — phir wahi se Install bhi ho jata hai. Purani app mein bridge nahi,
 * is liye page sirf sach batata hai: download neeche ho rahi hai.
 */
export default function InstallButton({
  downloadUrl,
  fileName,
  label,
  expectedSize,
  trackPackage,
  className = "",
  onInstallStart,
  onStateChange,
}: {
  downloadUrl: string;
  fileName: string;
  label?: string;
  /** APK ka maloom size (bytes) — Content-Length na mile to % isi se. */
  expectedSize?: number;
  /**
   * Hisaab ke liye app ka package name — download mukammal hone par
   * /api/track-download ko aik ping jata hai (owner ka hisaab).
   */
  trackPackage?: string;
  className?: string;
  /** Install dabate hi call hota hai — download flow ko nahi chherta. */
  onInstallStart?: () => void;
  /** Haalat badalte hi call hota hai — detail page icon ring ke liye. */
  onStateChange?: (state: InstallState) => void;
}) {
  const { t } = useLanguage();
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [paused, setPaused] = useState(false);
  /** Bridge flow: pehle bytes aane tak Play Store jesa "Pending…". */
  const [pending, setPending] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  /**
   * Is button ne app wali download shuru ki hai — sirf tabhi app ke
   * events par react karo (page par doosra button ho to woh na hile).
   * Cancel par band hota hai; mukammal/nakaam ke baad bhi rehta hai taake
   * bar se retry ya band karne par page bhi saath badle.
   */
  const nativeSessionRef = useRef(false);
  /** Mukammal hone par install prompt khud khule — sirf ek dafa. */
  const autoInstallFiredRef = useRef(false);
  /** Complete aa chuka hai — der se aaya progress event haalat na bigaare. */
  const completedRef = useRef(false);
  const expectedSizeRef = useRef(expectedSize);
  const onStateChangeRef = useRef(onStateChange);
  const trackPackageRef = useRef(trackPackage);
  /** Hisaab ping is download ke liye ja chuka hai — dobara nahi. */
  const trackedRef = useRef(false);

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  }, [onStateChange]);

  useEffect(() => {
    expectedSizeRef.current = expectedSize;
  }, [expectedSize]);

  useEffect(() => {
    trackPackageRef.current = trackPackage;
  }, [trackPackage]);

  /**
   * Download mukammal hone par owner ke hisaab ke liye aik ping.
   * Fire-and-forget: fail ho jaye to download/install par koi asar
   * nahi. Aik download par sirf aik dafa (trackedRef guard).
   */
  function pingDownloadHisaab() {
    if (trackedRef.current) return;
    trackedRef.current = true;
    try {
      void fetch("/api/track-download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "store-install",
          package: trackPackageRef.current,
          deviceId: getOrCreateDeviceId(),
        }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Hisaab na bhi bane to koi baat nahi.
    }
  }

  useEffect(() => {
    onStateChangeRef.current?.({ status, progress });
  }, [status, progress]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  // MABA App ke download events — haalat ka asal sach yahi hai.
  useEffect(() => {
    function onProgress(e: Event) {
      if (!nativeSessionRef.current || completedRef.current) return;
      // App raw bytes bhejta hai: server Content-Length nahi deta, is
      // liye total aksar -1 hota hai aur % maloom size (expectedSize)
      // se nikaalte hain. Purani app sirf pct bhejti thi — woh bhi chale.
      const detail = (
        e as CustomEvent<{
          pct?: number;
          downloaded?: number;
          total?: number;
        }>
      ).detail;
      const downloaded =
        typeof detail?.downloaded === "number" ? detail.downloaded : null;
      const total =
        typeof detail?.total === "number" && detail.total > 0
          ? detail.total
          : (expectedSizeRef.current ?? 0);
      let pct: number | null = null;
      if (downloaded !== null && downloaded > 0 && total > 0) {
        pct = Math.floor((downloaded / total) * 100);
      } else if (typeof detail?.pct === "number" && detail.pct >= 0) {
        pct = detail.pct;
      }
      setPaused(false);
      setError(null);
      setStatus("downloading");
      if (downloaded !== null && downloaded > 0) {
        setPending(false);
      }
      if (pct !== null) {
        setPending(false);
        // 100 sirf complete event par — us se pehle zyada se zyada 99.
        setProgress(Math.min(99, Math.max(0, pct)));
      }
    }
    function onComplete() {
      if (!nativeSessionRef.current) return;
      completedRef.current = true;
      pingDownloadHisaab();
      setPaused(false);
      setPending(false);
      setError(null);
      setProgress(100);
      setStatus("done");
      // Play Store ki tarah install prompt khud khul jaye — ek hi dafa.
      // Band kar de to "Install karo" button wahi maujood hai.
      if (!autoInstallFiredRef.current) {
        autoInstallFiredRef.current = true;
        try {
          window.MabaApp?.installDownloaded();
        } catch {
          // Prompt na khule to button se ho jayega.
        }
      }
    }
    function onFailed() {
      if (!nativeSessionRef.current) return;
      setPaused(false);
      setPending(false);
      setError(t("install.failed"));
      setStatus("error");
    }
    function onCancelled() {
      if (!nativeSessionRef.current) return;
      nativeSessionRef.current = false;
      completedRef.current = false;
      autoInstallFiredRef.current = false;
      trackedRef.current = false;
      setPaused(false);
      setPending(false);
      setProgress(null);
      setError(null);
      setStatus("idle");
    }
    function onPaused() {
      if (!nativeSessionRef.current) return;
      setPaused(true);
    }
    window.addEventListener("maba-download-progress", onProgress);
    window.addEventListener("maba-download-complete", onComplete);
    window.addEventListener("maba-download-failed", onFailed);
    window.addEventListener("maba-download-cancelled", onCancelled);
    window.addEventListener("maba-download-paused", onPaused);
    return () => {
      window.removeEventListener("maba-download-progress", onProgress);
      window.removeEventListener("maba-download-complete", onComplete);
      window.removeEventListener("maba-download-failed", onFailed);
      window.removeEventListener("maba-download-cancelled", onCancelled);
      window.removeEventListener("maba-download-paused", onPaused);
    };
  }, [t]);

  /** Anchor download ke baad ring thori der dikhao, phir "done" karo. */
  function finishViaAnchor() {
    timerRef.current = window.setTimeout(() => {
      pingDownloadHisaab();
      setStatus("done");
    }, 1500);
  }

  function triggerBrowserDownload(href: string, name: string) {
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /** App wali download roko — haalat cancelled event se reset hogi. */
  function cancelNative() {
    try {
      window.MabaApp?.cancelDownload();
    } catch {
      // Bridge na chale to bar se band ho jayegi.
    }
  }

  /** Download ho chuki APK ka install prompt kholo. */
  function installNative() {
    try {
      window.MabaApp?.installDownloaded();
    } catch {
      // Install prompt na khule to neeche wali bar se ho jayega.
    }
  }

  async function start() {
    // Double-tap se do downloads na shuru hon.
    if (status === "downloading") return;
    // Offline ho to sach batao — download internet ke bagair nahi hoga,
    // khamoshi se fail bhi na ho.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError(t("install.offline"));
      setStatus("error");
      return;
    }
    setError(null);
    setPaused(false);
    setPending(false);
    completedRef.current = false;
    autoInstallFiredRef.current = false;
    trackedRef.current = false;
    try {
      onInstallStart?.();
    } catch {
      // Recording fail ho to download phir bhi chale.
    }
    // MABA App (Android WebView) mein blob download kaam nahi karta — is
    // liye seedha real URL anchor download karo; app ka DownloadManager
    // use pakar kar APK download + install prompt dikhata hai.
    if (
      typeof navigator !== "undefined" &&
      navigator.userAgent.includes("MABAAppStore")
    ) {
      const bridge =
        typeof window !== "undefined" ? window.MabaApp : undefined;
      setProgress(null);
      setStatus("downloading");
      if (bridge) {
        // Nayi app: pehle "Pending…", phir asli bytes se % aayega,
        // aur mukammal hote hi install prompt khud khul jayega.
        setMode("bridge");
        setPending(true);
        nativeSessionRef.current = true;
      } else {
        // Purani app: page ko asli haalat maloom nahi — sach batao,
        // "Download ho gaya" kabhi mat kaho.
        setMode("legacy");
      }
      triggerBrowserDownload(downloadUrl, fileName);
      return;
    }
    setMode("browser");
    setStatus("downloading");
    setProgress(null);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let responded = false;
    try {
      const res = await fetch(downloadUrl, {
        signal: ctrl.signal,
        credentials: "same-origin",
      });
      responded = true;
      if (!res.ok) {
        throw new Error(t("install.startFailed"));
      }
      if (!res.body) {
        // Body nahi mili — seedha anchor download.
        triggerBrowserDownload(downloadUrl, fileName);
        finishViaAnchor();
        return;
      }
      const headerLen = Number(res.headers.get("content-length") || 0);
      const total = headerLen || expectedSize || 0;
      if (!total) {
        // Length kahin se nahi mili — indeterminate spinner + anchor download.
        triggerBrowserDownload(downloadUrl, fileName);
        finishViaAnchor();
        return;
      }
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.length;
          setProgress(Math.min(100, Math.round((received / total) * 100)));
        }
      }
      const blob = new Blob(chunks as BlobPart[], {
        type: "application/vnd.android.package-archive",
      });
      const url = URL.createObjectURL(blob);
      triggerBrowserDownload(url, fileName);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      pingDownloadHisaab();
      setProgress(100);
      setStatus("done");
    } catch (e) {
      if ((e as Error)?.name === "AbortError") {
        setStatus("idle");
        return;
      }
      if (!responded) {
        // Network/CORS ki wajah se fetch hi nahi hua — seedha anchor
        // download (browser khud download karega).
        triggerBrowserDownload(downloadUrl, fileName);
        finishViaAnchor();
        return;
      }
      setError(
        e instanceof Error ? e.message : t("install.downloadFailed"),
      );
      setStatus("error");
    }
  }

  if (status === "downloading") {
    const pct = progress ?? 0;
    return (
      <div className={`flex flex-col items-center gap-2 py-2 ${className}`}>
        <div className="relative h-16 w-16">
          <svg
            className="h-16 w-16 -rotate-90"
            viewBox="0 0 56 56"
            aria-hidden
          >
            <circle
              cx="28"
              cy="28"
              r={RING_R}
              fill="none"
              strokeWidth="5"
              className="stroke-primary/25"
            />
            <circle
              cx="28"
              cy="28"
              r={RING_R}
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              className={
                progress === null
                  ? "animate-spin stroke-primary [transform-origin:center]"
                  : "stroke-primary transition-[stroke-dashoffset] duration-200"
              }
              strokeDasharray={RING_C}
              strokeDashoffset={
                progress === null ? RING_C * 0.75 : RING_C * (1 - pct / 100)
              }
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-ink">
            {progress === null ? "…" : `${pct}%`}
          </span>
        </div>
        <p className="text-center text-sm font-bold text-ink/80">
          {paused
            ? t("install.paused")
            : pending
              ? t("install.pending")
              : mode === "legacy"
                ? t("install.legacyDownloading")
                : t("install.downloading")}
        </p>
        {mode === "bridge" ? (
          <button
            type="button"
            onClick={cancelNative}
            className="rounded-full bg-white px-5 py-2 text-sm font-bold text-ink/75 ring-1 ring-line transition hover:bg-lavender-soft"
          >
            {t("install.cancel")}
          </button>
        ) : null}
        {mode === "legacy" ? (
          <button
            type="button"
            onClick={() => {
              setMode(null);
              setStatus("idle");
            }}
            className="text-xs font-bold text-primary underline-offset-2 hover:underline"
          >
            {t("common.retry")}
          </button>
        ) : null}
      </div>
    );
  }

  if (status === "done") {
    return (
      <div className={`flex flex-col items-center gap-2 py-2 ${className}`}>
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-xl font-black text-white">
          ✓
        </span>
        <p className="text-sm font-extrabold text-ink">{t("install.done")}</p>
        <p className="text-xs font-bold text-ink/60">
          {t("install.completePercent", { pct: 100 })}
        </p>
        {mode === "bridge" ? (
          <button
            type="button"
            onClick={installNative}
            className="btn-install flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-base font-extrabold text-white"
          >
            <svg
              aria-hidden
              className="h-5 w-5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 4v12" />
              <path d="M6 10l6 6 6-6" />
              <path d="M4 20h16" />
            </svg>
            {t("install.installNow")}
          </button>
        ) : null}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className={`flex flex-col items-center gap-2 py-2 ${className}`}>
        <p className="text-center text-sm font-semibold text-red-700">
          {error ?? t("install.downloadFailed")}
        </p>
        <button
          type="button"
          onClick={() => void start()}
          className="btn-install rounded-full bg-primary px-6 py-2.5 text-sm font-bold text-white"
        >
          {t("common.retry")}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void start()}
      className={`btn-install flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3.5 text-base font-extrabold text-white ${className}`}
    >
      <svg
        aria-hidden
        className="h-5 w-5 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 4v12" />
        <path d="M6 10l6 6 6-6" />
        <path d="M4 20h16" />
      </svg>
      {label ?? t("install.installNow")}
    </button>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";

type Status = "idle" | "downloading" | "done" | "error";

const RING_R = 24;
const RING_C = 2 * Math.PI * RING_R;

/**
 * Play Store jesa Install button — gol progress ring ke saath.
 * Download HAMARE domain se hota hai (downloadUrl hamesha apna API route
 * hona chahiye, koi bahar ka link nahi). Asli progress Content-Length se
 * milti hai; Vercel streaming par Content-Length hata deta hai, is liye
 * detail page se maloom APK size `expectedSize` ke tor par diya jata hai
 * aur wohi % ka total banta hai. Length bilkul na mile to indeterminate
 * spinner + seedha anchor download; network/CORS fail ho to bhi anchor
 * fallback; HTTP error (404 waghera) par error + retry.
 */
export default function InstallButton({
  downloadUrl,
  fileName,
  label = "Install karo",
  expectedSize,
  className = "",
  onInstallStart,
}: {
  downloadUrl: string;
  fileName: string;
  label?: string;
  /** APK ka maloom size (bytes) — Content-Length na mile to % isi se. */
  expectedSize?: number;
  className?: string;
  /** Install dabate hi call hota hai — download flow ko nahi chherta. */
  onInstallStart?: () => void;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  /** Anchor download ke baad ring thori der dikhao, phir "done" karo. */
  function finishViaAnchor() {
    timerRef.current = window.setTimeout(() => setStatus("done"), 1500);
  }

  function triggerBrowserDownload(href: string, name: string) {
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function start() {
    setError(null);
    setStatus("downloading");
    setProgress(null);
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
      triggerBrowserDownload(downloadUrl, fileName);
      finishViaAnchor();
      return;
    }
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
        throw new Error("Download shuru nahi ho saki. Dobara try karo.");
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
        e instanceof Error ? e.message : "Download fail ho gaya.",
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
              className="stroke-emerald-500/25"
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
                  ? "animate-spin stroke-emerald-400 [transform-origin:center]"
                  : "stroke-emerald-400 transition-[stroke-dashoffset] duration-200"
              }
              strokeDasharray={RING_C}
              strokeDashoffset={
                progress === null ? RING_C * 0.75 : RING_C * (1 - pct / 100)
              }
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-emerald-50">
            {progress === null ? "…" : `${pct}%`}
          </span>
        </div>
        <p className="text-sm font-bold text-emerald-100/80">
          Download ho raha hai…
        </p>
      </div>
    );
  }

  if (status === "done") {
    return (
      <div className={`flex flex-col items-center gap-2 py-2 ${className}`}>
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-xl font-black text-emerald-950">
          ✓
        </span>
        <p className="text-sm font-extrabold text-emerald-50">
          Download ho gaya
        </p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className={`flex flex-col items-center gap-2 py-2 ${className}`}>
        <p className="text-center text-sm font-semibold text-red-200">
          {error ?? "Download fail ho gaya."}
        </p>
        <button
          type="button"
          onClick={() => void start()}
          className="btn-install rounded-full bg-emerald-500 px-6 py-2.5 text-sm font-bold text-emerald-950"
        >
          Dobara try karo
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void start()}
      className={`btn-install flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 px-6 py-3.5 text-base font-extrabold text-emerald-950 ${className}`}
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
      {label}
    </button>
  );
}

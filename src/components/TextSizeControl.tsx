"use client";

import { useEffect, useState } from "react";

/**
 * Text size setting — Chhota / Normal / Bara.
 * Sirf is phone/browser mein (localStorage `maba-text-size`).
 * Root <html> par class lagti hai; Tailwind rem use karta hai, is liye
 * poori site ka text scale ho jata hai.
 */

export type TextSize = "small" | "normal" | "large";

const TEXT_SIZE_KEY = "maba-text-size";

const TEXT_SIZE_CLASS: Record<TextSize, string> = {
  small: "text-size-small",
  normal: "",
  large: "text-size-large",
};

export function getTextSize(): TextSize {
  try {
    if (typeof window === "undefined") return "normal";
    const raw = window.localStorage.getItem(TEXT_SIZE_KEY);
    if (raw === "small" || raw === "large") return raw;
    return "normal";
  } catch {
    return "normal";
  }
}

export function applyTextSize(size: TextSize): void {
  try {
    const root = document.documentElement;
    root.classList.remove("text-size-small", "text-size-large");
    const cls = TEXT_SIZE_CLASS[size];
    if (cls) root.classList.add(cls);
  } catch {
    // ignore
  }
}

function setTextSize(size: TextSize): void {
  try {
    window.localStorage.setItem(TEXT_SIZE_KEY, size);
  } catch {
    // Storage blocked ho to sirf is session ke liye apply karo.
  }
  applyTextSize(size);
}

/** Har page load par saved size lagao — layout mein mount hota hai. */
export function TextSizeInit() {
  useEffect(() => {
    applyTextSize(getTextSize());
  }, []);
  return null;
}

const OPTIONS: { value: TextSize; label: string }[] = [
  { value: "small", label: "Chhota" },
  { value: "normal", label: "Normal" },
  { value: "large", label: "Bara" },
];

/** Text size chunne wala segmented control. */
export default function TextSizeControl() {
  const [size, setSize] = useState<TextSize>("normal");

  useEffect(() => {
    setSize(getTextSize());
  }, []);

  return (
    <div
      className="inline-flex rounded-full bg-white/5 p-1 ring-1 ring-white/10"
      role="group"
      aria-label="Text size"
    >
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => {
            setSize(o.value);
            setTextSize(o.value);
          }}
          aria-pressed={size === o.value}
          className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
            size === o.value
              ? "bg-emerald-500 text-emerald-950 shadow-[0_0_16px_rgba(34,197,94,0.4)]"
              : "text-emerald-100/75 hover:bg-white/10"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

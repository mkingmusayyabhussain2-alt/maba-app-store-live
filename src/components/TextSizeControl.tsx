"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";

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

const OPTIONS: { value: TextSize; labelKey: string }[] = [
  { value: "small", labelKey: "textsize.small" },
  { value: "normal", labelKey: "textsize.normal" },
  { value: "large", labelKey: "textsize.large" },
];

/** Text size chunne wala segmented control. */
export default function TextSizeControl() {
  const { t } = useLanguage();
  const [size, setSize] = useState<TextSize>("normal");

  useEffect(() => {
    setSize(getTextSize());
  }, []);

  return (
    <div
      className="neo-inset inline-flex rounded-full p-1"
      role="group"
      aria-label={t("textsize.aria")}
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
              ? "bg-gradient-to-br from-violet to-primary text-white shadow-[0_6px_16px_rgba(47,47,126,0.35)]"
              : "text-ink/60 hover:text-ink"
          }`}
        >
          {t(o.labelKey)}
        </button>
      ))}
    </div>
  );
}

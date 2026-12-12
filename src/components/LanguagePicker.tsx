"use client";

// Language picker — header mein globe button, Account page mein poori list.
// Flags emoji hain, is liye sirf zuban ka naam + code.

import { useEffect, useRef, useState } from "react";
import { LANGUAGES, useLanguage, type LangCode } from "@/lib/i18n";

function GlobeIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
      aria-hidden
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function LanguageRows({ onPick }: { onPick?: () => void }) {
  const { lang, setLang } = useLanguage();
  return (
    <ul className="divide-y divide-line/70">
      {LANGUAGES.map((l) => {
        const active = l.code === lang;
        return (
          <li key={l.code}>
            <button
              type="button"
              onClick={() => {
                setLang(l.code as LangCode);
                onPick?.();
              }}
              className={`flex w-full items-center gap-3 px-4 py-3 text-start transition hover:bg-lavender/60 ${
                active ? "font-bold text-primary" : "text-ink"
              }`}
              aria-pressed={active}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px]">{l.native}</span>
                <span className="block text-xs font-normal text-ink/50">
                  {l.english} · {l.code}
                </span>
              </span>
              {active ? <CheckIcon /> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Account page wali poori list, winter panel ke andar. */
export function LanguageList() {
  const { t } = useLanguage();
  return (
    <section className="glass snow-cap overflow-hidden rounded-[2rem]">
      <div className="flex items-center gap-2 px-4 pb-1 pt-4">
        <GlobeIcon className="h-5 w-5 text-primary" />
        <h2 className="text-base font-extrabold text-ink">
          {t("lang.title")}
        </h2>
      </div>
      <p className="px-4 pb-2 text-xs text-ink/55">{t("lang.hint")}</p>
      <LanguageRows />
    </section>
  );
}

/** Header globe button + dropdown. */
export function LanguageButton() {
  const { t, lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = LANGUAGES.find((l) => l.code === lang);

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("lang.title")}
        className="snow-cap-sm flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/25 backdrop-blur transition hover:bg-white/20"
      >
        <GlobeIcon className="h-4 w-4" />
        <span className="max-w-24 truncate">{current?.native}</span>
      </button>
      {open ? (
        <div
          role="listbox"
          aria-label={t("lang.title")}
          className="glass animate-pop-in absolute end-0 top-full z-50 mt-2 max-h-[70vh] w-64 overflow-y-auto rounded-[1.5rem] py-1 shadow-xl"
        >
          <LanguageRows onPick={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

/** Header tagline (layout server component hai, is liye alag client hissa). */
export function HeaderTagline() {
  const { t } = useLanguage();
  return <span className="truncate">{t("header.tagline")}</span>;
}

export function FooterText() {
  const { t } = useLanguage();
  return <>{t("footer.note")}</>;
}

export function WinterLabel() {
  const { t } = useLanguage();
  return <>{t("header.winter")}</>;
}

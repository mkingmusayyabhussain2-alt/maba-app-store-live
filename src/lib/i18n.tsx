"use client";

// MABA App Store i18n — language provider + t().
// Pehli dafa: country (PK → Roman Urdu, taake maujooda experience na badle),
// phir browser language, phir country map, warna English.
// User ki pasand localStorage "maba-lang" mein save hoti hai.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  COUNTRY_LANG,
  LANGUAGES,
  RTL_LANGS,
  type Dict,
  type LangCode,
} from "./i18n/languages";
import urRoman from "./i18n/ur-roman";
import ur from "./i18n/ur";
import en from "./i18n/en";
import hi from "./i18n/hi";
import ar from "./i18n/ar";
import bn from "./i18n/bn";
import ps from "./i18n/ps";
import tr from "./i18n/tr";
import id from "./i18n/id";
import es from "./i18n/es";
import pt from "./i18n/pt";
import ru from "./i18n/ru";
import fr from "./i18n/fr";
import de from "./i18n/de";

export type { LangCode };
export { LANGUAGES };

const DICTS: Record<LangCode, Dict> = {
  "ur-roman": urRoman,
  ur,
  en,
  hi,
  ar,
  bn,
  ps,
  tr,
  id,
  es,
  pt,
  ru,
  fr,
  de,
};

const STORAGE_KEY = "maba-lang";
const VALID = new Set<string>(LANGUAGES.map((l) => l.code));

function isLang(v: string | null): v is LangCode {
  return !!v && VALID.has(v);
}

// Browser language → hamari language. Urdu browser = Roman Urdu
// (site ki asal zuban), taake PK users ka experience waisa hi rahe.
function fromBrowserTag(tag: string): LangCode | null {
  const t = tag.toLowerCase();
  if (t.startsWith("ur")) return "ur-roman";
  const base = t.split("-")[0];
  if (base === "ms") return "id";
  return isLang(base) ? (base as LangCode) : null;
}

type Ctx = {
  lang: LangCode;
  dir: "ltr" | "rtl";
  setLang: (l: LangCode) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
};

const LanguageContext = createContext<Ctx>({
  lang: "ur-roman",
  dir: "ltr",
  setLang: () => {},
  t: (k) => k,
});

export function useLanguage(): Ctx {
  return useContext(LanguageContext);
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LangCode>("ur-roman");

  const apply = useCallback((l: LangCode, save: boolean) => {
    setLangState(l);
    if (save) {
      try {
        localStorage.setItem(STORAGE_KEY, l);
      } catch {
        /* ignore */
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (isLang(saved)) {
        apply(saved, false);
        return;
      }
    } catch {
      /* ignore */
    }
    // Auto-detect: country signal (/api/geo, koi tracking nahi) +
    // browser languages. PK → Roman Urdu pehle (experience unchanged),
    // phir browser match, phir country map, warna English.
    (async () => {
      let country: string | null = null;
      try {
        const r = await fetch("/api/geo", { cache: "no-store" });
        if (r.ok) {
          const j = (await r.json()) as { country?: string | null };
          country = j.country ?? null;
        }
      } catch {
        /* offline — browser language se kaam chalega */
      }
      if (cancelled) return;
      // User ne is doran khud chun liya ho to usi ko rakho.
      try {
        if (isLang(localStorage.getItem(STORAGE_KEY))) return;
      } catch {
        /* ignore */
      }
      if (country === "PK") {
        apply("ur-roman", false);
        return;
      }
      for (const tag of navigator.languages ?? [navigator.language]) {
        const m = fromBrowserTag(tag);
        if (m) {
          apply(m, false);
          return;
        }
      }
      if (country && COUNTRY_LANG[country]) {
        apply(COUNTRY_LANG[country], false);
        return;
      }
      apply("en", false);
    })();
    return () => {
      cancelled = true;
    };
  }, [apply]);

  const dir: "ltr" | "rtl" = RTL_LANGS.includes(lang) ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.lang = lang === "ur-roman" ? "ur" : lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let s =
        DICTS[lang][key] ?? DICTS.en[key] ?? DICTS["ur-roman"][key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          s = s.split(`{${k}}`).join(String(v));
        }
      }
      return s;
    },
    [lang],
  );

  const value = useMemo<Ctx>(
    () => ({ lang, dir, setLang: (l) => apply(l, true), t }),
    [lang, dir, apply, t],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

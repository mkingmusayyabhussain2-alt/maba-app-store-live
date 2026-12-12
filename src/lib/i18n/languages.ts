// Language registry — har zuban ka code, asli naam, English naam, direction.
export type LangCode =
  | "ur-roman"
  | "ur"
  | "en"
  | "hi"
  | "ar"
  | "bn"
  | "ps"
  | "tr"
  | "id"
  | "es"
  | "pt"
  | "ru"
  | "fr"
  | "de";

export type LangInfo = {
  code: LangCode;
  native: string;
  english: string;
  rtl?: boolean;
};

export const LANGUAGES: LangInfo[] = [
  { code: "ur-roman", native: "Roman Urdu", english: "Roman Urdu" },
  { code: "ur", native: "اردو", english: "Urdu", rtl: true },
  { code: "en", native: "English", english: "English" },
  { code: "hi", native: "हिन्दी", english: "Hindi" },
  { code: "ar", native: "العربية", english: "Arabic", rtl: true },
  { code: "bn", native: "বাংলা", english: "Bengali" },
  { code: "ps", native: "پښتو", english: "Pashto", rtl: true },
  { code: "tr", native: "Türkçe", english: "Turkish" },
  { code: "id", native: "Bahasa Indonesia", english: "Indonesian" },
  { code: "es", native: "Español", english: "Spanish" },
  { code: "pt", native: "Português", english: "Portuguese" },
  { code: "ru", native: "Русский", english: "Russian" },
  { code: "fr", native: "Français", english: "French" },
  { code: "de", native: "Deutsch", english: "German" },
];

export const RTL_LANGS: LangCode[] = ["ur", "ar", "ps"];

// Country (ISO) → default language, jab browser language match na ho.
export const COUNTRY_LANG: Record<string, LangCode> = {
  PK: "ur-roman",
  IN: "hi",
  SA: "ar",
  AE: "ar",
  EG: "ar",
  QA: "ar",
  KW: "ar",
  IQ: "ar",
  JO: "ar",
  MA: "ar",
  DZ: "ar",
  BD: "bn",
  AF: "ps",
  TR: "tr",
  ID: "id",
  MY: "id",
  ES: "es",
  MX: "es",
  AR: "es",
  CO: "es",
  PE: "es",
  CL: "es",
  BR: "pt",
  PT: "pt",
  RU: "ru",
  BY: "ru",
  KZ: "ru",
  FR: "fr",
  BE: "fr",
  DE: "de",
  AT: "de",
  CH: "de",
};

export type Dict = Record<string, string>;

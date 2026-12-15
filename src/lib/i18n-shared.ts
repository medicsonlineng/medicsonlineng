export type LocaleCode = "en" | "ar" | "de" | "el" | "es" | "fr";

export type TranslationDictionary = Record<string, Record<string, string>>;

export const AVAILABLE_LOCALES: Record<LocaleCode, { title: string; dir: "ltr" | "rtl"; flag: string }> = {
  en: { title: "English (EN)", dir: "ltr", flag: "/flags/en.png" },
  ar: { title: "العربية (AR)", dir: "rtl", flag: "/flags/ar.png" },
  de: { title: "Deutsch (DE)", dir: "ltr", flag: "/flags/de.png" },
  el: { title: "Ελληνικά (EL)", dir: "ltr", flag: "/flags/el.png" },
  es: { title: "Español (ES)", dir: "ltr", flag: "/flags/es.png" },
  fr: { title: "Français (FR)", dir: "ltr", flag: "/flags/fr.png" },
};

export function normalizeLocale(locale?: string | null): LocaleCode {
  const code = (locale || "en").toLowerCase().slice(0, 2) as LocaleCode;
  return code in AVAILABLE_LOCALES ? code : "en";
}

export function isRtlLocale(locale?: string | null): boolean {
  return AVAILABLE_LOCALES[normalizeLocale(locale)].dir === "rtl";
}

export function translateFromDictionary(
  dict: TranslationDictionary | undefined,
  fallbackDict: TranslationDictionary | undefined,
  key: string,
  replacements?: Record<string, string | number>,
  fallback?: string
): string {
  const d = dict || fallbackDict || {};
  const fb = fallbackDict || d;

  let value: string | undefined;
  const dotIdx = key.indexOf(".");
  if (dotIdx > 0) {
    const ns = key.slice(0, dotIdx);
    const k = key.slice(dotIdx + 1);
    value = d[ns]?.[k] ?? fb[ns]?.[k];
  } else {
    value = d.messages?.[key] ?? fb.messages?.[key];
  }

  let out = value ?? fallback ?? key;
  if (replacements) {
    for (const [rk, rv] of Object.entries(replacements)) {
      out = out.replace(new RegExp(`:${rk}`, "g"), String(rv));
    }
  }
  return out;
}

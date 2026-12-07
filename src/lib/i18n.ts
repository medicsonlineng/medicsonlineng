import { DICTIONARIES } from "@/i18n/dictionaries";

export type LocaleCode = "en" | "ar" | "de" | "el" | "es" | "fr";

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

export function getMessagesForLocale(
  locale?: string | null,
  overrides?: Record<string, Record<string, string>>
): Record<string, Record<string, string>> {
  const loc = normalizeLocale(locale);
  const base = DICTIONARIES[loc] || DICTIONARIES.en;
  if (!overrides || Object.keys(overrides).length === 0) return base;
  const merged: Record<string, Record<string, string>> = { ...base };
  for (const [ns, kv] of Object.entries(overrides)) {
    merged[ns] = { ...(merged[ns] || {}), ...kv };
  }
  return merged;
}

export function translate(
  locale: string | null | undefined,
  key: string,
  replacements?: Record<string, string | number>,
  fallback?: string
): string {
  const loc = normalizeLocale(locale);
  const dict = DICTIONARIES[loc] || DICTIONARIES.en;
  const enDict = DICTIONARIES.en;

  let value: string | undefined;
  const dotIdx = key.indexOf(".");
  if (dotIdx > 0) {
    const ns = key.slice(0, dotIdx);
    const k = key.slice(dotIdx + 1);
    value = dict[ns]?.[k] ?? enDict[ns]?.[k];
  } else {
    value = dict.messages?.[key] ?? enDict.messages?.[key];
  }

  let out = value ?? fallback ?? key;
  if (replacements) {
    for (const [rk, rv] of Object.entries(replacements)) {
      out = out.replace(new RegExp(`:${rk}`, "g"), String(rv));
    }
  }
  return out;
}

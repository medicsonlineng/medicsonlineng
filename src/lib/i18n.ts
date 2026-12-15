import {
  AVAILABLE_LOCALES,
  isRtlLocale,
  normalizeLocale,
  translateFromDictionary,
  type LocaleCode,
  type TranslationDictionary,
} from "@/lib/i18n-shared";

export {
  AVAILABLE_LOCALES,
  isRtlLocale,
  normalizeLocale,
  translateFromDictionary,
  type LocaleCode,
  type TranslationDictionary,
};

const CLIENT_MESSAGE_KEYS = [
  "remember_me",
  "forgot_password",
  "sign_in",
  "secure_login_google2fa",
  "not_a_member",
  "register_now",
  "admin_login",
  "incidence",
  "search",
  "dashboard",
  "logout",
  "profile",
  "settings",
  "save",
  "cancel",
  "submit",
  "delete",
  "edit",
  "view",
  "back",
  "next",
  "previous",
  "close",
];

const fullDictCache = new Map<LocaleCode, TranslationDictionary>();
const clientDictCache = new Map<LocaleCode, TranslationDictionary>();

async function loadRawDictionary(locale: LocaleCode): Promise<TranslationDictionary> {
  const cached = fullDictCache.get(locale);
  if (cached) return cached;

  let mod: { default: unknown };
  switch (locale) {
    case "ar":
      mod = await import("@/i18n/messages/ar.json");
      break;
    case "de":
      mod = await import("@/i18n/messages/de.json");
      break;
    case "el":
      mod = await import("@/i18n/messages/el.json");
      break;
    case "es":
      mod = await import("@/i18n/messages/es.json");
      break;
    case "fr":
      mod = await import("@/i18n/messages/fr.json");
      break;
    case "en":
    default:
      mod = await import("@/i18n/messages/en.json");
      break;
  }

  const dict = (mod.default || {}) as TranslationDictionary;
  fullDictCache.set(locale, dict);
  return dict;
}

export async function getMessagesForLocale(
  locale?: string | null,
  overrides?: TranslationDictionary
): Promise<TranslationDictionary> {
  const loc = normalizeLocale(locale);
  const base = await loadRawDictionary(loc);
  if (!overrides || Object.keys(overrides).length === 0) return base;
  const merged: TranslationDictionary = { ...base };
  for (const [ns, kv] of Object.entries(overrides)) {
    merged[ns] = { ...(merged[ns] || {}), ...kv };
  }
  return merged;
}

export async function getClientMessages(locale?: string | null): Promise<{
  dict: TranslationDictionary;
  fallbackDict?: TranslationDictionary;
}> {
  const loc = normalizeLocale(locale);

  const pickCompact = async (code: LocaleCode): Promise<TranslationDictionary> => {
    const hit = clientDictCache.get(code);
    if (hit) return hit;
    const raw = await loadRawDictionary(code);
    const messagesSlice: Record<string, string> = {};
    const rawMsgs = raw.messages || {};
    for (const k of CLIENT_MESSAGE_KEYS) {
      if (rawMsgs[k] !== undefined) messagesSlice[k] = rawMsgs[k];
    }
    const compact: TranslationDictionary = {
      frontend: raw.frontend ? { ...raw.frontend } : {},
      messages: messagesSlice,
    };
    clientDictCache.set(code, compact);
    return compact;
  };

  if (loc === "en") {
    return { dict: await pickCompact("en") };
  }
  const [dict, fallbackDict] = await Promise.all([pickCompact(loc), pickCompact("en")]);
  return { dict, fallbackDict };
}

export async function translate(
  locale: string | null | undefined,
  key: string,
  replacements?: Record<string, string | number>,
  fallback?: string
): Promise<string> {
  const loc = normalizeLocale(locale);
  const dict = await loadRawDictionary(loc);
  const enDict = loc === "en" ? dict : await loadRawDictionary("en");
  return translateFromDictionary(dict, enDict, key, replacements, fallback);
}

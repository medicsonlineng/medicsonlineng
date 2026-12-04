import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { cookies } from "next/headers";
import { connectDB } from "@/lib/db/mongoose";
import { Translation } from "@/lib/models";
import { getActiveLanguages, getSiteSnapshot } from "@/lib/data/site-data";
import { DEFAULT_LANGUAGES } from "@/lib/data/defaults";

export interface LocaleState {
  code: string;
  dir: "ltr" | "rtl";
}

type CachedLangItem = {
  _id?: string;
  code: string;
  name: string;
  dir: "ltr" | "rtl";
  status: boolean;
};

export const getAllLanguages = cache(async (): Promise<CachedLangItem[]> => {
  return getActiveLanguages();
});

export const getActiveLocale = cache(async (): Promise<LocaleState> => {
  const cookieStore = await cookies();
  const cookieCode = cookieStore.get("dh_locale")?.value?.toLowerCase().trim();
  const dirCookie = cookieStore.get("dh_dir")?.value;
  const languages = await getAllLanguages();

  if (cookieCode) {
    const matched = languages.find(
      (l) => String(l.code).toLowerCase() === cookieCode
    );
    const dir: "ltr" | "rtl" =
      dirCookie === "rtl" || dirCookie === "ltr"
        ? dirCookie
        : matched?.dir === "rtl" || cookieCode === "ar"
        ? "rtl"
        : "ltr";
    return { code: cookieCode, dir };
  }

  // Fallback to DB default language (`status: true`), then English ("en")
  const defaultLang =
    languages.find((l) => Boolean(l.status)) ||
    languages.find((l) => l.code === "en") ||
    DEFAULT_LANGUAGES[0];

  const code = String(defaultLang?.code || "en").toLowerCase();
  const dir: "ltr" | "rtl" =
    dirCookie === "rtl" || dirCookie === "ltr"
      ? dirCookie
      : defaultLang?.dir === "rtl"
      ? "rtl"
      : "ltr";

  return { code, dir };
});

export function readLangJsonFile(code: string): Record<string, string> {
  const safeCode = code.replace(/[^a-z0-9_-]/gi, "").toLowerCase();
  if (!safeCode) return {};
  const filePath = path.join(process.cwd(), "data", "lang", `${safeCode}.json`);
  if (!fs.existsSync(filePath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

export function writeLangJsonFile(
  code: string,
  messages: Record<string, string>
): boolean {
  const safeCode = code.replace(/[^a-z0-9_-]/gi, "").toLowerCase();
  if (!safeCode) return false;
  try {
    const dirPath = path.join(process.cwd(), "data", "lang");
    if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
    fs.writeFileSync(
      path.join(dirPath, `${safeCode}.json`),
      JSON.stringify(messages, null, 2),
      "utf8"
    );
    return true;
  } catch {
    // Read-only filesystem (e.g. Vercel serverless): MongoDB holds the source of truth
    return false;
  }
}

export function getPredefinedKeys(): string[] {
  const filePath = path.join(
    process.cwd(),
    "data",
    "lang",
    "predefined_keys.json"
  );
  if (!fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

const getTranslationsMapByCode = cache(
  async (code: string): Promise<Record<string, string>> => {
    noStore();
    const safeCode = code.toLowerCase();
    const snap = await getSiteSnapshot();
    if (snap?.translations.has(safeCode)) {
      return snap.translations.get(safeCode)!;
    }

    const fileMessages = readLangJsonFile(safeCode);
    let dbMessages: Record<string, string> = {};
    let dbOk = false;
    try {
      await connectDB();
      const doc = await Translation.findOne({ code: safeCode }).lean();
      dbOk = true;
      if (doc?.messages && typeof doc.messages === "object") {
        dbMessages = doc.messages as Record<string, string>;
      }
    } catch {
      // Fallback to local JSON file
    }
    const merged = { ...fileMessages, ...dbMessages };
    if (snap && dbOk) {
      snap.translations.set(safeCode, merged);
    }
    return merged;
  }
);

export const getTranslationsMap = cache(async (code: string) =>
  getTranslationsMapByCode(code.toLowerCase())
);

export function buildClientMessages(
  messages: Record<string, string>
): Record<string, string> {
  const compact: Record<string, string> = {};
  for (const [key, val] of Object.entries(messages)) {
    if (typeof val === "string" && val.trim().length > 0 && val !== key) {
      compact[key] = val;
    }
  }
  return compact;
}

export function translate(
  messages: Record<string, string>,
  key: string
): string {
  const val = messages[key];
  return val && val.trim().length > 0 ? val : key;
}

export const getTranslator = cache(async (explicitCode?: string) => {
  const locale = await getActiveLocale();
  const code = explicitCode || locale.code;
  const messages = await getTranslationsMap(code);
  return {
    locale: { code, dir: locale.dir },
    messages,
    clientMessages: buildClientMessages(messages),
    t: (key: string) => translate(messages, key),
  };
});

export function resolveLangField(
  obj: unknown,
  field: string,
  lang: string,
  fallbackLang = "en"
): string {
  if (!obj || typeof obj !== "object") return "";
  const root = obj as Record<string, unknown>;
  const langContainer =
    (root.language as Record<string, Record<string, unknown>> | undefined) ||
    (root as Record<string, Record<string, unknown>>);

  if (!langContainer || typeof langContainer !== "object") return "";

  const current = langContainer[lang]?.[field];
  if (typeof current === "string" && current.trim()) return current;

  const fb = langContainer[fallbackLang]?.[field];
  if (typeof fb === "string" && fb.trim()) return fb;

  // Fallback to first available language key
  for (const key of Object.keys(langContainer)) {
    const val = langContainer[key]?.[field];
    if (typeof val === "string" && val.trim()) return val;
  }
  return "";
}

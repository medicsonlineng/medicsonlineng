import { cache } from "react";
import { unstable_noStore as noStore } from "next/cache";
import { connectDB } from "@/lib/db/mongoose";
import {
  AppSettings,
  BasicSettings,
  Currency,
  Extension,
  Language,
  SetupPage,
  SetupSeo,
  SiteSection,
  SystemMaintenance,
  UsefulLink,
} from "@/lib/models";
import {
  DEFAULT_BASIC_SETTINGS,
  DEFAULT_LANGUAGES,
  DEFAULT_SETUP_PAGES,
  DEFAULT_SITE_SECTIONS,
  DEFAULT_USEFUL_LINKS,
} from "./defaults";
import { ExtensionConst, GlobalConst } from "@/lib/constants";

function toPlain<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export const getBasicSettings = cache(async () => {
  noStore();
  try {
    await connectDB();
    const doc = await BasicSettings.findOne().lean();
    if (doc) return toPlain({ ...DEFAULT_BASIC_SETTINGS, ...doc });
  } catch {
    // Graceful fallback when DB is unavailable
  }
  return DEFAULT_BASIC_SETTINGS;
});

export const getSetupSeo = cache(async () => {
  noStore();
  try {
    await connectDB();
    const doc = await SetupSeo.findOne().lean();
    if (doc) return toPlain(doc);
  } catch {
    // Fallback
  }
  return null;
});

export const getDefaultCurrency = cache(async () => {
  noStore();
  try {
    await connectDB();
    const cur =
      (await Currency.findOne({ default: true, status: true }).lean()) ||
      (await Currency.findOne({ status: true }).lean());
    if (cur) return toPlain(cur);
  } catch {
    // Fallback
  }
  return {
    _id: "default-ngn",
    country: "Nigeria",
    name: "Nigerian Naira",
    code: "NGN",
    symbol: "₦",
    type: "FIAT" as const,
    rate: 1,
    default: true,
    status: true,
  };
});

export const getSetupPages = cache(async () => {
  noStore();
  try {
    await connectDB();
    const total = await SetupPage.countDocuments();
    if (total > 0) {
      const pages = await SetupPage.find({ status: true })
        .sort({ createdAt: 1 })
        .lean();
      return toPlain(pages);
    }
  } catch {
    // Fallback
  }
  return DEFAULT_SETUP_PAGES;
});

export const getSiteSection = cache(
  async (key: string): Promise<Record<string, unknown>> => {
    noStore();
    try {
      await connectDB();
      const doc = await SiteSection.findOne({ key }).lean();
      if (doc?.value && Object.keys(doc.value).length > 0) {
        return toPlain(doc.value as Record<string, unknown>);
      }
    } catch {
      // Fallback
    }
    return DEFAULT_SITE_SECTIONS[key] || {};
  }
);

const getMultipleSiteSectionsImpl = cache(async (sortedKeysKey: string) => {
  noStore();
  const keys = sortedKeysKey.split("|").filter(Boolean);
  const map: Record<string, Record<string, unknown>> = {};
  for (const k of keys) {
    map[k] = DEFAULT_SITE_SECTIONS[k] || {};
  }
  try {
    await connectDB();
    const docs = await SiteSection.find({ key: { $in: keys } }).lean();
    for (const d of docs) {
      if (d.value && Object.keys(d.value).length > 0) {
        map[d.key] = toPlain(d.value as Record<string, unknown>);
      }
    }
  } catch {
    // Fallback already populated
  }
  return map;
});

export const getMultipleSiteSections = cache(async (keys: string[]) =>
  getMultipleSiteSectionsImpl([...keys].sort().join("|"))
);

export const getUsefulLinks = cache(async () => {
  noStore();
  try {
    await connectDB();
    const total = await UsefulLink.countDocuments();
    if (total > 0) {
      const docs = await UsefulLink.find({ status: true })
        .sort({ createdAt: 1 })
        .lean();
      return toPlain(docs);
    }
  } catch {
    // Fallback
  }
  return DEFAULT_USEFUL_LINKS;
});

export const getActiveLanguages = cache(async () => {
  noStore();
  try {
    await connectDB();
    const langs = await Language.find().sort({ createdAt: 1 }).lean();
    if (langs.length > 0) return toPlain(langs);
  } catch {
    // Fallback
  }
  return DEFAULT_LANGUAGES;
});

export const getTawkExtension = cache(async () => {
  noStore();
  try {
    await connectDB();
    const ext = await Extension.findOne({
      slug: ExtensionConst.TAWK_TO_SLUG,
      status: 1,
    }).lean();
    return ext ? toPlain(ext) : null;
  } catch {
    return null;
  }
});

export const getSystemMaintenance = cache(async () => {
  noStore();
  try {
    await connectDB();
    const doc = await SystemMaintenance.findOne({
      slug: GlobalConst.SYSTEM_MAINTENANCE,
    }).lean();
    return doc ? toPlain(doc) : { status: false, title: "", details: "" };
  } catch {
    return { status: false, title: "", details: "" };
  }
});

export const getAppSettings = cache(async () => {
  noStore();
  try {
    await connectDB();
    const doc = await AppSettings.findOne().lean();
    return doc
      ? toPlain(doc)
      : {
          version: "1.0.1",
          hospital_version: "1.0.1",
          url_title: "",
          android_url: "",
          iso_url: "",
        };
  } catch {
    return {
      version: "1.0.1",
      hospital_version: "1.0.1",
      url_title: "",
      android_url: "",
      iso_url: "",
    };
  }
});

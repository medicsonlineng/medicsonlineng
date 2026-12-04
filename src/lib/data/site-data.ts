import { cache } from "react";
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db/mongoose";
import {
  AppSettings,
  BasicSettings,
  Currency,
  Extension,
  Language,
  SetupPage,
  SiteSection,
  SystemMaintenance,
  UsefulLink,
} from "@/lib/models";
import {
  DEFAULT_BASIC_SETTINGS,
  DEFAULT_LANGUAGES,
  DEFAULT_SETUP_PAGES,
  DEFAULT_SITE_SECTIONS,
} from "./defaults";
import { ExtensionConst, GlobalConst } from "@/lib/constants";

function toPlain<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

const getCachedBasicSettings = unstable_cache(
  async () => {
    try {
      await connectDB();
      const doc = await BasicSettings.findOne().lean();
      if (doc) return toPlain({ ...DEFAULT_BASIC_SETTINGS, ...doc });
    } catch {
      // Graceful fallback when DB is not yet running
    }
    return DEFAULT_BASIC_SETTINGS;
  },
  ["basic-settings"],
  { tags: ["site-data"], revalidate: 60 }
);

export const getBasicSettings = cache(async () => getCachedBasicSettings());

const getCachedDefaultCurrency = unstable_cache(
  async () => {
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
  },
  ["default-currency"],
  { tags: ["site-data"], revalidate: 60 }
);

export const getDefaultCurrency = cache(async () => getCachedDefaultCurrency());

const getCachedSetupPages = unstable_cache(
  async () => {
    try {
      await connectDB();
      const pages = await SetupPage.find({ status: true }).lean();
      if (pages.length > 0) return toPlain(pages);
    } catch {
      // Fallback
    }
    return DEFAULT_SETUP_PAGES;
  },
  ["setup-pages"],
  { tags: ["site-data"], revalidate: 60 }
);

export const getSetupPages = cache(async () => getCachedSetupPages());

function mergeLangTree(
  defNode: Record<string, unknown>,
  dbNode: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...defNode, ...dbNode };
  if (
    defNode.language &&
    typeof defNode.language === "object" &&
    dbNode.language &&
    typeof dbNode.language === "object"
  ) {
    out.language = {
      ...(defNode.language as Record<string, unknown>),
      ...(dbNode.language as Record<string, unknown>),
    };
  }
  if (
    defNode.contact &&
    typeof defNode.contact === "object" &&
    dbNode.contact &&
    typeof dbNode.contact === "object"
  ) {
    out.contact = mergeLangTree(
      defNode.contact as Record<string, unknown>,
      dbNode.contact as Record<string, unknown>
    );
  }
  if (
    defNode.items &&
    typeof defNode.items === "object" &&
    dbNode.items &&
    typeof dbNode.items === "object"
  ) {
    const defItems = defNode.items as Record<string, Record<string, unknown>>;
    const dbItems = dbNode.items as Record<string, Record<string, unknown>>;
    const mergedItems: Record<string, Record<string, unknown>> = {};
    for (const [itemKey, itemVal] of Object.entries(dbItems)) {
      mergedItems[itemKey] = defItems[itemKey]
        ? mergeLangTree(defItems[itemKey], itemVal)
        : itemVal;
    }
    out.items = mergedItems;
  }
  if (
    defNode.detailsItem &&
    typeof defNode.detailsItem === "object" &&
    dbNode.detailsItem &&
    typeof dbNode.detailsItem === "object"
  ) {
    const defD = defNode.detailsItem as Record<string, Record<string, unknown>>;
    const dbD = dbNode.detailsItem as Record<string, Record<string, unknown>>;
    const mergedD: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(dbD)) {
      mergedD[k] = defD[k] ? mergeLangTree(defD[k], v) : v;
    }
    out.detailsItem = mergedD;
  }
  return out;
}

const getCachedSiteSection = unstable_cache(
  async (key: string): Promise<Record<string, unknown>> => {
    const def = DEFAULT_SITE_SECTIONS[key] || {};
    try {
      await connectDB();
      const doc = await SiteSection.findOne({ key }).lean();
      if (doc?.value && Object.keys(doc.value).length > 0) {
        return toPlain(mergeLangTree(def, doc.value as Record<string, unknown>));
      }
    } catch {
      // Fallback
    }
    return def;
  },
  ["site-section"],
  { tags: ["site-data"], revalidate: 60 }
);

export const getSiteSection = cache(async (key: string) => getCachedSiteSection(key));

const getCachedMultipleSiteSections = unstable_cache(
  async (sortedKeysKey: string) => {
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
          map[d.key] = toPlain(
            mergeLangTree(map[d.key] || {}, d.value as Record<string, unknown>)
          );
        }
      }
    } catch {
      // Fallback already populated
    }
    return map;
  },
  ["multiple-site-sections"],
  { tags: ["site-data"], revalidate: 60 }
);

export const getMultipleSiteSections = cache(async (keys: string[]) =>
  getCachedMultipleSiteSections([...keys].sort().join("|"))
);

const getCachedUsefulLinks = unstable_cache(
  async () => {
    try {
      await connectDB();
      const docs = await UsefulLink.find({ status: true }).lean();
      if (docs.length > 0) return toPlain(docs);
    } catch {
      // Fallback
    }
    return [
      {
        slug: "privacy-policy",
        url: "privacy-policy",
        type: GlobalConst.USEFUL_LINK_PRIVACY_POLICY,
        title: {
          language: {
            en: { title: "Privacy Policy" },
            ar: { title: "سياسة الخصوصية" },
            fr: { title: "Politique de confidentialité" },
            es: { title: "Política de privacidad" },
          },
        },
      },
      {
        slug: "refund-policy",
        url: "refund-policy",
        type: GlobalConst.UNKNOWN,
        title: {
          language: {
            en: { title: "Refund Policy" },
            ar: { title: "سياسة الاسترداد" },
            fr: { title: "Politique de remboursement" },
            es: { title: "Política de reembolso" },
          },
        },
      },
    ];
  },
  ["useful-links"],
  { tags: ["site-data"], revalidate: 60 }
);

export const getUsefulLinks = cache(async () => getCachedUsefulLinks());

const getCachedActiveLanguages = unstable_cache(
  async () => {
    try {
      await connectDB();
      const langs = await Language.find().sort({ createdAt: 1 }).lean();
      if (langs.length > 0) return toPlain(langs);
    } catch {
      // Fallback
    }
    return DEFAULT_LANGUAGES;
  },
  ["active-languages"],
  { tags: ["site-data", "i18n"], revalidate: 60 }
);

export const getActiveLanguages = cache(async () => getCachedActiveLanguages());

const getCachedTawkExtension = unstable_cache(
  async () => {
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
  },
  ["tawk-extension"],
  { tags: ["site-data"], revalidate: 60 }
);

export const getTawkExtension = cache(async () => getCachedTawkExtension());

const getCachedSystemMaintenance = unstable_cache(
  async () => {
    try {
      await connectDB();
      const doc = await SystemMaintenance.findOne({
        slug: GlobalConst.SYSTEM_MAINTENANCE,
      }).lean();
      return doc ? toPlain(doc) : { status: false, title: "", details: "" };
    } catch {
      return { status: false, title: "", details: "" };
    }
  },
  ["system-maintenance"],
  { tags: ["site-data"], revalidate: 60 }
);

export const getSystemMaintenance = cache(async () => getCachedSystemMaintenance());

const getCachedAppSettings = unstable_cache(
  async () => {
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
  },
  ["app-settings"],
  { tags: ["site-data"], revalidate: 60 }
);

export const getAppSettings = cache(async () => getCachedAppSettings());

import { connectDB } from "@/lib/db/mongoose";
import {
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

export async function getBasicSettings() {
  try {
    await connectDB();
    const doc = await BasicSettings.findOne().lean();
    if (doc) return { ...DEFAULT_BASIC_SETTINGS, ...doc };
  } catch {
    // Graceful fallback when DB is not yet running
  }
  return DEFAULT_BASIC_SETTINGS;
}

export async function getDefaultCurrency() {
  try {
    await connectDB();
    const cur =
      (await Currency.findOne({ default: true, status: true }).lean()) ||
      (await Currency.findOne({ status: true }).lean());
    if (cur) return cur;
  } catch {
    // Fallback
  }
  return {
    _id: "default-usd",
    country: "United States",
    name: "United States dollar",
    code: "USD",
    symbol: "$",
    type: "FIAT" as const,
    rate: 1,
    default: true,
    status: true,
  };
}

export async function getSetupPages() {
  try {
    await connectDB();
    const pages = await SetupPage.find({ status: true }).lean();
    if (pages.length > 0) return pages;
  } catch {
    // Fallback
  }
  return DEFAULT_SETUP_PAGES;
}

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

export async function getSiteSection(key: string): Promise<Record<string, unknown>> {
  const def = DEFAULT_SITE_SECTIONS[key] || {};
  try {
    await connectDB();
    const doc = await SiteSection.findOne({ key }).lean();
    if (doc?.value && Object.keys(doc.value).length > 0) {
      return mergeLangTree(def, doc.value as Record<string, unknown>);
    }
  } catch {
    // Fallback
  }
  return def;
}

export async function getMultipleSiteSections(keys: string[]) {
  const map: Record<string, Record<string, unknown>> = {};
  for (const k of keys) {
    map[k] = DEFAULT_SITE_SECTIONS[k] || {};
  }
  try {
    await connectDB();
    const docs = await SiteSection.find({ key: { $in: keys } }).lean();
    for (const d of docs) {
      if (d.value && Object.keys(d.value).length > 0) {
        map[d.key] = mergeLangTree(map[d.key] || {}, d.value as Record<string, unknown>);
      }
    }
  } catch {
    // Fallback already populated
  }
  return map;
}

export async function getUsefulLinks() {
  try {
    await connectDB();
    const docs = await UsefulLink.find({ status: true }).lean();
    if (docs.length > 0) return docs;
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
}

export async function getActiveLanguages() {
  try {
    await connectDB();
    const langs = await Language.find().lean();
    if (langs.length > 0) return langs;
  } catch {
    // Fallback
  }
  return DEFAULT_LANGUAGES;
}

export async function getTawkExtension() {
  try {
    await connectDB();
    const ext = await Extension.findOne({
      slug: ExtensionConst.TAWK_TO_SLUG,
      status: 1,
    }).lean();
    return ext || null;
  } catch {
    return null;
  }
}

export async function getSystemMaintenance() {
  try {
    await connectDB();
    const doc = await SystemMaintenance.findOne({
      slug: GlobalConst.SYSTEM_MAINTENANCE,
    }).lean();
    return doc || { status: false, title: "", details: "" };
  } catch {
    return { status: false, title: "", details: "" };
  }
}

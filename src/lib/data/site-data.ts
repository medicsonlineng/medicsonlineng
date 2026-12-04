import { cache } from "react";
import { unstable_noStore as noStore } from "next/cache";
import mongoose from "mongoose";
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

const FALLBACK_CURRENCY = {
  _id: "default-ngn",
  country: "Nigeria",
  name: "Nigerian Naira",
  code: "NGN",
  symbol: "₦",
  type: "FIAT" as "FIAT" | "CRYPTO",
  rate: 1,
  default: true,
  status: true,
};

type BasicSettingsPlain = Omit<
  typeof DEFAULT_BASIC_SETTINGS,
  | "site_logo_dark"
  | "site_logo"
  | "site_fav_dark"
  | "site_fav"
  | "hospital_site_logo_dark"
  | "hospital_site_logo"
  | "hospital_site_fav_dark"
  | "hospital_site_fav"
> & {
  site_logo_dark?: string | null;
  site_logo?: string | null;
  site_fav_dark?: string | null;
  site_fav?: string | null;
  hospital_site_logo_dark?: string | null;
  hospital_site_logo?: string | null;
  hospital_site_fav_dark?: string | null;
  hospital_site_fav?: string | null;
  [key: string]: unknown;
};
type SetupSeoPlain = {
  title?: string;
  desc?: string;
  tags?: string[];
  image?: string | null;
} | null;
type CurrencyPlain = typeof FALLBACK_CURRENCY & Record<string, unknown>;
type SetupPagePlain = { _id?: string; slug: string; title: string; url: string; status: boolean };
type UsefulLinkSlimPlain = { _id?: string; slug: string; url?: string; title: unknown; status?: boolean };
type LanguagePlain = { _id?: string; code: string; name: string; dir: "ltr" | "rtl"; status: boolean };

interface CmsBundle {
  basicSettings: BasicSettingsPlain;
  setupSeo: SetupSeoPlain;
  defaultCurrency: CurrencyPlain;
  setupPages: SetupPagePlain[];
  usefulLinks: UsefulLinkSlimPlain[];
  siteSections: Record<string, Record<string, unknown>>;
  languages: LanguagePlain[];
  tawkExtension: Record<string, unknown> | null;
  systemMaintenance: { status: boolean; title: string; details: string };
  appSettings: Record<string, unknown>;
}

export interface CmsSnapshotEnvelope {
  rev: number;
  bundle: CmsBundle;
  translations: Map<string, Record<string, string>>;
  usefulLinksFull: Map<string, Record<string, unknown> | null>;
}

declare global {
  // eslint-disable-next-line no-var
  var _cmsSnapshot: CmsSnapshotEnvelope | undefined;
  // eslint-disable-next-line no-var
  var _cmsSnapshotPromise: { rev: number; promise: Promise<CmsSnapshotEnvelope> } | undefined;
}

export function clearSiteSnapshotCache(): void {
  global._cmsSnapshot = undefined;
  global._cmsSnapshotPromise = undefined;
}

export async function bumpCmsRevision(): Promise<void> {
  clearSiteSnapshotCache();
  try {
    await connectDB();
    const db = mongoose.connection.db;
    if (!db) return;
    await db
      .collection<{ _id: string; rev: number }>("cms_meta")
      .findOneAndUpdate(
        { _id: "site_rev" },
        { $inc: { rev: 1 } },
        { upsert: true }
      );
  } catch {
    // Cache was already cleared locally
  }
}

async function fetchFullBundleFromDb(): Promise<CmsBundle> {
  const [
    basicDoc,
    seoDoc,
    currencies,
    allSetupPages,
    usefulLinksTotal,
    activeUsefulLinksSlim,
    allSiteSections,
    allLangs,
    tawkDoc,
    maintDoc,
    appDoc,
  ] = await Promise.all([
    BasicSettings.findOne().lean(),
    SetupSeo.findOne().lean(),
    Currency.find({ status: true }).lean(),
    SetupPage.find().sort({ createdAt: 1 }).lean(),
    UsefulLink.countDocuments(),
    UsefulLink.find({ status: true })
      .select("slug title url status")
      .sort({ createdAt: 1 })
      .lean(),
    SiteSection.find().lean(),
    Language.find().sort({ createdAt: 1 }).lean(),
    Extension.findOne({ slug: ExtensionConst.TAWK_TO_SLUG, status: 1 }).lean(),
    SystemMaintenance.findOne({ slug: GlobalConst.SYSTEM_MAINTENANCE }).lean(),
    AppSettings.findOne().lean(),
  ]);

  const defaultCurDoc =
    currencies.find((c) => c.default) || currencies[0] || null;

  const setupPages =
    allSetupPages.length > 0
      ? toPlain(allSetupPages.filter((p) => p.status))
      : DEFAULT_SETUP_PAGES;

  const usefulLinks =
    usefulLinksTotal > 0
      ? toPlain(activeUsefulLinksSlim)
      : (DEFAULT_USEFUL_LINKS as unknown as UsefulLinkSlimPlain[]);

  const siteSections: Record<string, Record<string, unknown>> = {};
  for (const s of allSiteSections) {
    if (s.value && Object.keys(s.value).length > 0) {
      siteSections[s.key] = toPlain(s.value as Record<string, unknown>);
    }
  }

  return {
    basicSettings: basicDoc
      ? (toPlain({ ...DEFAULT_BASIC_SETTINGS, ...basicDoc }) as unknown as BasicSettingsPlain)
      : (DEFAULT_BASIC_SETTINGS as BasicSettingsPlain),
    setupSeo: seoDoc ? (toPlain(seoDoc) as unknown as SetupSeoPlain) : null,
    defaultCurrency: defaultCurDoc
      ? (toPlain(defaultCurDoc) as unknown as CurrencyPlain)
      : FALLBACK_CURRENCY,
    setupPages: setupPages as SetupPagePlain[],
    usefulLinks: usefulLinks as UsefulLinkSlimPlain[],
    siteSections,
    languages:
      allLangs.length > 0
        ? (toPlain(allLangs) as unknown as LanguagePlain[])
        : DEFAULT_LANGUAGES,
    tawkExtension: tawkDoc ? toPlain(tawkDoc as Record<string, unknown>) : null,
    systemMaintenance: maintDoc
      ? (toPlain(maintDoc) as { status: boolean; title: string; details: string })
      : { status: false, title: "", details: "" },
    appSettings: appDoc
      ? toPlain(appDoc as Record<string, unknown>)
      : {
          version: "1.0.1",
          hospital_version: "1.0.1",
          url_title: "",
          android_url: "",
          iso_url: "",
        },
  };
}

export const getSiteSnapshot = cache(
  async (): Promise<CmsSnapshotEnvelope | null> => {
    noStore();
    try {
      await connectDB();
      const db = mongoose.connection.db;
      if (!db) return null;
      const meta = await db
        .collection<{ _id: string; rev?: number }>("cms_meta")
        .findOne({ _id: "site_rev" });
      const dbRev = Number(meta?.rev ?? 0);

      if (global._cmsSnapshot && global._cmsSnapshot.rev === dbRev) {
        return global._cmsSnapshot;
      }

      if (
        !global._cmsSnapshotPromise ||
        global._cmsSnapshotPromise.rev !== dbRev
      ) {
        const loadPromise = fetchFullBundleFromDb().then((bundle) => {
          const env: CmsSnapshotEnvelope = {
            rev: dbRev,
            bundle,
            translations: new Map(),
            usefulLinksFull: new Map(),
          };
          if (
            !global._cmsSnapshotPromise ||
            global._cmsSnapshotPromise.rev === dbRev
          ) {
            global._cmsSnapshot = env;
          }
          return env;
        });
        global._cmsSnapshotPromise = { rev: dbRev, promise: loadPromise };
        try {
          return await loadPromise;
        } finally {
          if (global._cmsSnapshotPromise?.promise === loadPromise) {
            global._cmsSnapshotPromise = undefined;
          }
        }
      }

      return await global._cmsSnapshotPromise.promise;
    } catch {
      return null;
    }
  }
);

export const getBasicSettings = cache(async () => {
  const snap = await getSiteSnapshot();
  return snap ? snap.bundle.basicSettings : DEFAULT_BASIC_SETTINGS;
});

export const getSetupSeo = cache(async () => {
  const snap = await getSiteSnapshot();
  return snap ? snap.bundle.setupSeo : null;
});

export const getDefaultCurrency = cache(async () => {
  const snap = await getSiteSnapshot();
  return snap ? snap.bundle.defaultCurrency : FALLBACK_CURRENCY;
});

export const getSetupPages = cache(async () => {
  const snap = await getSiteSnapshot();
  return snap ? snap.bundle.setupPages : DEFAULT_SETUP_PAGES;
});

export const getSiteSection = cache(
  async (key: string): Promise<Record<string, unknown>> => {
    const snap = await getSiteSnapshot();
    return snap?.bundle.siteSections[key] || DEFAULT_SITE_SECTIONS[key] || {};
  }
);

export const getMultipleSiteSections = cache(async (keys: string[]) => {
  const snap = await getSiteSnapshot();
  const map: Record<string, Record<string, unknown>> = {};
  for (const k of keys) {
    map[k] = snap?.bundle.siteSections[k] || DEFAULT_SITE_SECTIONS[k] || {};
  }
  return map;
});

export const getUsefulLinks = cache(async () => {
  const snap = await getSiteSnapshot();
  return snap ? snap.bundle.usefulLinks : DEFAULT_USEFUL_LINKS;
});

export const getUsefulLinkFullBySlug = cache(
  async (
    slug: string
  ): Promise<{
    hasAnyDbLinks: boolean;
    doc: { slug: string; title: unknown; content: unknown; status?: boolean } | null;
  }> => {
    noStore();
    try {
      const snap = await getSiteSnapshot();
      const hasAnyDbLinks = Boolean(snap && snap.bundle.usefulLinks.length > 0) ||
        (await UsefulLink.countDocuments()) > 0;
      if (snap && snap.usefulLinksFull.has(slug)) {
        return {
          hasAnyDbLinks,
          doc: snap.usefulLinksFull.get(slug) as {
            slug: string;
            title: unknown;
            content: unknown;
            status?: boolean;
          } | null,
        };
      }
      await connectDB();
      const doc = await UsefulLink.findOne({ slug }).lean();
      const plain = doc ? toPlain(doc) : null;
      if (snap) {
        snap.usefulLinksFull.set(slug, plain as Record<string, unknown> | null);
      }
      return {
        hasAnyDbLinks,
        doc: plain as {
          slug: string;
          title: unknown;
          content: unknown;
          status?: boolean;
        } | null,
      };
    } catch {
      return { hasAnyDbLinks: false, doc: null };
    }
  }
);

export const getActiveLanguages = cache(async () => {
  const snap = await getSiteSnapshot();
  return snap ? snap.bundle.languages : DEFAULT_LANGUAGES;
});

export const getTawkExtension = cache(async () => {
  const snap = await getSiteSnapshot();
  return snap ? snap.bundle.tawkExtension : null;
});

export const getSystemMaintenance = cache(async () => {
  const snap = await getSiteSnapshot();
  return snap
    ? snap.bundle.systemMaintenance
    : { status: false, title: "", details: "" };
});

export const getAppSettings = cache(async () => {
  const snap = await getSiteSnapshot();
  return snap
    ? snap.bundle.appSettings
    : {
        version: "1.0.1",
        hospital_version: "1.0.1",
        url_title: "",
        android_url: "",
        iso_url: "",
      };
});

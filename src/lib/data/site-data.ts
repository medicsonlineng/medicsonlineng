import { cache } from "react";
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db/mongoose";
import {
  AppSettings,
  BasicSettings,
  Blog,
  BlogCategory,
  Branch,
  Currency,
  Doctor,
  Extension,
  HealthPackage,
  Hospital,
  Investigation,
  InvestigationCategory,
  Language,
  SetupPage,
  SetupSeo,
  SiteSection,
  SystemMaintenance,
  UsefulLink,
} from "@/lib/models";
import {
  DEFAULT_BASIC_SETTINGS,
  DEFAULT_BLOGS,
  DEFAULT_BLOG_CATEGORIES,
  DEFAULT_BRANCHES,
  DEFAULT_DOCTORS,
  DEFAULT_HEALTH_PACKAGES,
  DEFAULT_INVESTIGATIONS,
  DEFAULT_LANGUAGES,
  DEFAULT_SEARCH_HOSPITALS,
  DEFAULT_SETUP_PAGES,
  DEFAULT_SITE_SECTIONS,
  DEFAULT_USEFUL_LINKS,
} from "./defaults";
import { ExtensionConst, GlobalConst } from "@/lib/constants";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { v4 as uuidv4 } from "uuid";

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

export interface CmsBundle {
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

async function fetchFullBundleFromDb(): Promise<CmsBundle> {
  await connectDB();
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

  const defaultCurDoc = currencies.find((c) => c.default) || currencies[0] || null;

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

// Throws on DB error so unstable_cache NEVER caches fallback defaults
const getCachedBundle = unstable_cache(
  async () => fetchFullBundleFromDb(),
  ["cms-bundle-v3"],
  { tags: ["site-data"], revalidate: 300 }
);

export const getSiteBundle = cache(async (): Promise<CmsBundle | null> => {
  try {
    return await getCachedBundle();
  } catch {
    return null;
  }
});

export const getBasicSettings = cache(async () => {
  const b = await getSiteBundle();
  return b ? b.basicSettings : (DEFAULT_BASIC_SETTINGS as BasicSettingsPlain);
});

export const getSetupSeo = cache(async () => {
  const b = await getSiteBundle();
  return b ? b.setupSeo : null;
});

export const getDefaultCurrency = cache(async () => {
  const b = await getSiteBundle();
  return b ? b.defaultCurrency : FALLBACK_CURRENCY;
});

export const getSetupPages = cache(async () => {
  const b = await getSiteBundle();
  return b ? b.setupPages : DEFAULT_SETUP_PAGES;
});

export const getSiteSection = cache(
  async (key: string): Promise<Record<string, unknown>> => {
    const b = await getSiteBundle();
    return b?.siteSections[key] || DEFAULT_SITE_SECTIONS[key] || {};
  }
);

export const getMultipleSiteSections = cache(async (keys: string[]) => {
  const b = await getSiteBundle();
  const map: Record<string, Record<string, unknown>> = {};
  for (const k of keys) {
    map[k] = b?.siteSections[k] || DEFAULT_SITE_SECTIONS[k] || {};
  }
  return map;
});

export const getUsefulLinks = cache(async () => {
  const b = await getSiteBundle();
  return b ? b.usefulLinks : DEFAULT_USEFUL_LINKS;
});

const getCachedUsefulLinkBySlug = unstable_cache(
  async (slug: string) => {
    await connectDB();
    const [total, doc] = await Promise.all([
      UsefulLink.countDocuments(),
      UsefulLink.findOne({ slug }).lean(),
    ]);
    return {
      hasAnyDbLinks: total > 0,
      doc: doc
        ? (toPlain(doc) as {
            slug: string;
            title: unknown;
            content: unknown;
            status?: boolean;
          })
        : null,
    };
  },
  ["useful-link-full-v2"],
  { tags: ["site-data"], revalidate: 300 }
);

export const getUsefulLinkFullBySlug = cache(async (slug: string) => {
  try {
    return await getCachedUsefulLinkBySlug(slug);
  } catch {
    return { hasAnyDbLinks: false, doc: null };
  }
});

export const getActiveLanguages = cache(async () => {
  const b = await getSiteBundle();
  return b ? b.languages : DEFAULT_LANGUAGES;
});

export const getTawkExtension = cache(async () => {
  const b = await getSiteBundle();
  return b ? b.tawkExtension : null;
});

export const getSystemMaintenance = cache(async () => {
  const b = await getSiteBundle();
  return b ? b.systemMaintenance : { status: false, title: "", details: "" };
});

export const getAppSettings = cache(async () => {
  const b = await getSiteBundle();
  return b
    ? b.appSettings
    : {
        version: "1.0.1",
        hospital_version: "1.0.1",
        url_title: "",
        android_url: "",
        iso_url: "",
      };
});

// --- Cached Public Catalog Helpers (invalidated via tag "catalog-data") ---

export function formatHospitalLocation(
  addr?: { address?: string; city?: string; state?: string; country?: string } | null
): string {
  if (!addr || typeof addr !== "object") return "";
  return [addr.address, addr.city, addr.state, addr.country]
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .join(", ");
}

const getCachedDoctorCatalog = unstable_cache(
  async () => {
    await connectDB();
    const [hospitals, branches, doctors] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null }).select("hospital_name address").lean(),
      Branch.find({ status: true })
        .populate({ path: "department_ids", match: { status: true }, select: "name" })
        .lean(),
      Doctor.find({ status: 1 })
        .select("hospital_id branch_id department_id slug name title qualification specialty fees image address")
        .populate("hospital_id", "hospital_name address")
        .populate("branch_id", "name")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const hasAnyDb =
      hospitals.length > 0 ||
      doctors.length > 0 ||
      (await Hospital.countDocuments({ deleted_at: null })) > 0 ||
      (await Doctor.countDocuments()) > 0;

    return toPlain({
      hasAnyDb,
      hospitals: hospitals.map((h) => ({
        _id: h._id.toString(),
        hospital_name: h.hospital_name,
        location: formatHospitalLocation(
          h.address as { address?: string; city?: string; state?: string; country?: string } | null
        ),
      })),
      branches,
      doctors: doctors.map((d) => {
        const hosp = d.hospital_id as {
          _id?: unknown;
          hospital_name?: string;
          address?: { address?: string; city?: string; state?: string; country?: string };
        } | null;
        return {
          _id: d._id.toString(),
          slug: d.slug,
          name: d.name,
          title: d.title,
          qualification: d.qualification,
          specialty: d.specialty,
          fees: Number(d.fees || 0),
          hospital_id: hosp?._id?.toString() || "",
          branch_id: (d.branch_id as { _id?: unknown } | null)?._id?.toString() || "",
          department_id: d.department_id?.toString() || "",
          hospitalName: hosp?.hospital_name || "",
          hospitalLocation: formatHospitalLocation(hosp?.address) || String(d.address || ""),
          branchName: (d.branch_id as { name?: string } | null)?.name || "",
          imageUrl: getPublicAssetUrl(d.image, "doctor"),
        };
      }),
    });
  },
  ["public-doctor-catalog-v2"],
  { tags: ["catalog-data"], revalidate: 120 }
);

export const getPublicDoctorCatalog = cache(async () => {
  try {
    return await getCachedDoctorCatalog();
  } catch {
    return {
      hasAnyDb: false,
      hospitals: DEFAULT_SEARCH_HOSPITALS,
      branches: [],
      doctors: DEFAULT_DOCTORS.map((d) => ({
        ...d,
        hospitalName: "Delta Medical",
        branchName: "Dhanmondi",
        imageUrl: getPublicAssetUrl(d.image, "doctor"),
      })),
    };
  }
});

const getCachedBranchCatalog = unstable_cache(
  async () => {
    await connectDB();
    const [activeHospitals, docs] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null })
        .select("_id hospital_name address")
        .lean(),
      Branch.find({ status: true })
        .populate("hospital_id", "hospital_name address")
        .populate({ path: "department_ids", match: { status: true }, select: "name" })
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    const activeHospitalIdSet = new Set(activeHospitals.map((h) => h._id.toString()));
    const hasAnyDb =
      docs.length > 0 || activeHospitals.length > 0 || (await Branch.countDocuments()) > 0;

    const branches = docs
      .filter((b) => {
        const hid = (b.hospital_id as { _id?: { toString: () => string } } | null)?._id?.toString();
        return hid ? activeHospitalIdSet.has(hid) : false;
      })
      .map((b) => {
        const hosp = b.hospital_id as {
          _id?: { toString: () => string };
          hospital_name?: string;
          address?: { city?: string; state?: string; country?: string; address?: string };
        } | null;
        const locParts = [
          hosp?.address?.address,
          hosp?.address?.city,
          hosp?.address?.state,
          hosp?.address?.country,
        ].filter(Boolean);
        const depts = ((b.department_ids || []) as unknown as Array<{ name?: string } | null>)
          .filter((d): d is { name: string } => Boolean(d?.name))
          .map((d) => d.name);
        return {
          _id: b._id.toString(),
          name: b.name,
          hospitalId: hosp?._id?.toString(),
          hospitalName: hosp?.hospital_name,
          location: locParts.join(", "),
          departments: depts,
        };
      });

    return toPlain({ hasAnyDb, branches });
  },
  ["public-branch-catalog-v1"],
  { tags: ["catalog-data"], revalidate: 120 }
);

export const getPublicBranchCatalog = cache(async () => {
  try {
    return await getCachedBranchCatalog();
  } catch {
    return { hasAnyDb: false, branches: DEFAULT_BRANCHES };
  }
});

const getCachedInvestigationCatalog = unstable_cache(
  async () => {
    await connectDB();
    const [activeHospitals, activeBranches, cats, docs] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null })
        .select("hospital_name address")
        .sort({ hospital_name: 1 })
        .lean(),
      Branch.find({ status: true }).select("hospital_id name").lean(),
      InvestigationCategory.find({ status: true }).lean(),
      Investigation.find({ status: true })
        .populate("hospital_id", "hospital_name address")
        .populate("category_ids", "numeric_id name")
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    const activeHospitalIdSet = new Set(activeHospitals.map((h) => h._id.toString()));
    const branchesByHospital = new Map<string, string[]>();
    for (const br of activeBranches) {
      const hid = br.hospital_id?.toString() || "";
      if (!hid) continue;
      const arr = branchesByHospital.get(hid) || [];
      arr.push(br.name);
      branchesByHospital.set(hid, arr);
    }
    const homeCatId =
      cats.find((c) => c.numeric_id === GlobalConst.HOME_SERVICE_CATEGORY_ID)?._id?.toString() || "";
    const invCatId =
      cats.find((c) => c.numeric_id !== GlobalConst.HOME_SERVICE_CATEGORY_ID)?._id?.toString() || "";

    const hasAnyDb =
      docs.length > 0 || activeHospitals.length > 0 || (await Investigation.countDocuments()) > 0;

    const items = docs
      .filter((d) => {
        const hid = (d.hospital_id as { _id?: { toString: () => string } } | null)?._id?.toString();
        return Boolean(hid && activeHospitalIdSet.has(hid));
      })
      .map((d) => {
        const hospObj = d.hospital_id as {
          _id?: unknown;
          hospital_name?: string;
          address?: { address?: string; city?: string; state?: string; country?: string };
        } | null;
        const hid = hospObj?._id ? String(hospObj._id) : undefined;
        const catArr =
          (d.category_ids as Array<{ _id?: { toString: () => string }; numeric_id?: number }>) || [];
        return {
          _id: d._id.toString(),
          name: d.name,
          hospitalId: hid,
          hospitalName: hospObj?.hospital_name,
          hospitalLocation: formatHospitalLocation(hospObj?.address),
          branchNames: hid ? branchesByHospital.get(hid) || [] : [],
          regular_price: Number(d.regular_price || 0),
          offer_price:
            d.offer_price != null && Number(d.offer_price) > 0 ? Number(d.offer_price) : null,
          isHomeService: catArr.some((c) => c.numeric_id === GlobalConst.HOME_SERVICE_CATEGORY_ID),
          categoryIds: catArr.map((c) => c._id?.toString() || "").filter(Boolean),
        };
      });

    return toPlain({
      hasAnyDb,
      hospitalList: activeHospitals.map((h) => ({
        _id: h._id.toString(),
        hospital_name: h.hospital_name,
        location: formatHospitalLocation(
          h.address as { address?: string; city?: string; state?: string; country?: string } | null
        ),
        branchNames: branchesByHospital.get(h._id.toString()) || [],
      })),
      homeCatId,
      invCatId,
      items,
    });
  },
  ["public-investigation-catalog-v2"],
  { tags: ["catalog-data"], revalidate: 120 }
);

export const getPublicInvestigationCatalog = cache(async () => {
  try {
    return await getCachedInvestigationCatalog();
  } catch {
    return {
      hasAnyDb: false,
      hospitalList: [] as Array<{
        _id: string;
        hospital_name: string;
        location?: string;
        branchNames?: string[];
      }>,
      homeCatId: "",
      invCatId: "",
      items: DEFAULT_INVESTIGATIONS.map((d) => ({
        ...d,
        hospitalId: undefined,
        hospitalName: d.hospital_name,
        hospitalLocation: "Lagos, Nigeria",
        branchNames: [] as string[],
        categoryIds: [] as string[],
        isHomeService: true,
      })),
    };
  }
});

const getCachedHealthPackageCatalog = unstable_cache(
  async () => {
    await connectDB();
    const [activeHospitals, activeBranches, initialDocs] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null }).select("_id hospital_name address").lean(),
      Branch.find({ status: true }).select("hospital_id name").lean(),
      HealthPackage.find({ status: true })
        .populate("hospital_id", "hospital_name address")
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    const activeHospitalIds = activeHospitals.map((h) => h._id);
    const activeHospitalIdSet = new Set(activeHospitalIds.map((id) => id.toString()));
    const branchesByHospital = new Map<string, string[]>();
    for (const br of activeBranches) {
      const hid = br.hospital_id?.toString() || "";
      if (!hid) continue;
      const arr = branchesByHospital.get(hid) || [];
      arr.push(br.name);
      branchesByHospital.set(hid, arr);
    }
    let docs = initialDocs;

    if (
      activeHospitalIds.length > 0 &&
      initialDocs.length === 0 &&
      (await HealthPackage.countDocuments()) === 0
    ) {
      await HealthPackage.insertMany(
        DEFAULT_HEALTH_PACKAGES.map((p) => ({
          hospital_id: activeHospitalIds[0],
          name: p.name,
          title: p.title,
          description: p.title,
          regular_price: p.regular_price,
          offer_price: p.offer_price,
          slug: p.slug,
          uuid: uuidv4(),
          status: true,
        }))
      ).catch(() => {});
      docs = await HealthPackage.find({ status: true })
        .populate("hospital_id", "hospital_name address")
        .sort({ createdAt: -1 })
        .lean();
    }

    const hasAnyDb =
      docs.length > 0 || activeHospitals.length > 0 || (await HealthPackage.countDocuments()) > 0;

    const items = docs
      .filter((d) => {
        const hosp = d.hospital_id as { _id?: { toString: () => string } } | null;
        return hosp?._id ? activeHospitalIdSet.has(hosp._id.toString()) : false;
      })
      .map((d) => {
        const hosp = d.hospital_id as {
          _id?: { toString: () => string };
          hospital_name?: string;
          address?: { address?: string; city?: string; state?: string; country?: string };
        } | null;
        const hid = hosp?._id?.toString();
        return {
          _id: d._id.toString(),
          uuid: d.uuid,
          name: d.name,
          title: d.title,
          description: d.description || "",
          hospitalName: hosp?.hospital_name,
          hospitalLocation: formatHospitalLocation(hosp?.address),
          branchNames: hid ? branchesByHospital.get(hid) || [] : [],
          hospitalId: hid,
          regular_price: Number(d.regular_price || 0),
          offer_price:
            d.offer_price != null && Number(d.offer_price) > 0 ? Number(d.offer_price) : null,
        };
      });

    return toPlain({ hasAnyDb, items });
  },
  ["public-health-package-catalog-v2"],
  { tags: ["catalog-data"], revalidate: 120 }
);

export const getPublicHealthPackageCatalog = cache(async () => {
  try {
    return await getCachedHealthPackageCatalog();
  } catch {
    return { hasAnyDb: false, items: DEFAULT_HEALTH_PACKAGES };
  }
});

const getCachedBlogCatalog = unstable_cache(
  async () => {
    await connectDB();
    const [categories, blogs] = await Promise.all([
      BlogCategory.find({ status: true }).lean(),
      Blog.find({ status: true })
        .select("slug category_id data createdAt")
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    const hasAnyDb =
      blogs.length > 0 || categories.length > 0 || (await Blog.countDocuments()) > 0;

    return toPlain({
      hasAnyDb,
      categories: categories.map((c) => ({
        _id: c._id.toString(),
        slug: c.slug,
        name: c.name,
      })),
      blogs: blogs.map((b) => ({
        slug: b.slug,
        category_id: b.category_id?.toString() || "",
        data: b.data,
        createdAt: b.createdAt,
        imageUrl: getPublicAssetUrl(b.data?.image, "site-section"),
      })),
    });
  },
  ["public-blog-catalog-v1"],
  { tags: ["catalog-data"], revalidate: 120 }
);

export const getPublicBlogCatalog = cache(async () => {
  try {
    return await getCachedBlogCatalog();
  } catch {
    return {
      hasAnyDb: false,
      categories: DEFAULT_BLOG_CATEGORIES.map((c) => ({
        _id: c._id,
        slug: c.slug,
        name: c.name,
      })),
      blogs: DEFAULT_BLOGS.map((b) => ({
        slug: b.slug,
        category_id: b.category_id,
        data: b.data,
        createdAt: b.createdAt,
        imageUrl: getPublicAssetUrl(b.data.image, "site-section"),
      })),
    };
  }
});

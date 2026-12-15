import { cache } from "react";
import { unstable_cache, revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { getMediaMap } from "@/lib/media";
import { calculateInclusiveTax, getActiveInclusiveServiceTaxes } from "@/lib/pricing";
import { sortClinicsByDistance, sortServicesByDistance } from "@/lib/location";
import { getFrontendSettingsMap, getSettingsMap, getEnabledPaymentMethods, getPrimaryCurrency, isMultiVendor } from "@/lib/settings";
import {
  ClinicsCategory,
  ClinicsService,
  Clinic,
  ClinicSession,
  ClinicGallery,
  ClinicServiceMapping,
  Doctor,
  DoctorClinicMapping,
  DoctorServiceMapping,
  DoctorRating,
  User,
  UserProfile,
  Appointment,
  Slider,
  Faq,
  Blog,
  Page,
  Country,
  State,
  City,
  SystemServiceCategory,
} from "@/models";

export interface EnrichedCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  featured: number;
  file_url: string;
  service_count: number;
}

export interface ServiceClinicSummary {
  id: number;
  name: string;
  city_name: string;
  state_name: string;
  address?: string;
  latitude?: string;
  longitude?: string;
  distance_km?: number;
}

export interface EnrichedService {
  id: number;
  name: string;
  description: string;
  category_id: number;
  category_name: string;
  charges: number;
  inclusive_tax_price: number;
  discount: number;
  discount_type: string | null;
  discount_value: number;
  payable_amount: number;
  duration_min: number;
  type: string;
  is_video_consultancy: number;
  is_enable_advance_payment: number;
  advance_payment_amount: number;
  is_inclusive_tax: number;
  file_url: string;
  clinic_ids: number[];
  doctor_ids: number[];
  clinics: ServiceClinicSummary[];
  nearest_distance_km?: number | null;
}

export interface EnrichedClinic {
  id: number;
  name: string;
  slug: string;
  email: string;
  contact_number: string;
  address: string;
  city_name: string;
  state_name: string;
  country_name: string;
  pincode: string;
  description: string;
  system_service_category: string;
  time_slot: number;
  latitude: string;
  longitude: string;
  distance_km?: number;
  vendor_id: number;
  file_url: string;
  total_doctors: number;
  total_services: number;
  total_appointments?: number;
  satisfaction_percentage?: number;
  category_ids?: number[];
  sessions?: Array<Record<string, unknown>>;
  gallery?: string[];
}

export interface EnrichedDoctor {
  id: number;
  doctor_id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  mobile: string;
  gender: string;
  expert: string;
  about_self: string;
  experience: string;
  description: string;
  profile_image: string;
  average_rating: number;
  total_reviews: number;
  total_appointment: number;
  clinic_ids: number[];
  service_ids: number[];
}

interface FrontendDataGlobalCache {
  frontendDataCache: Map<string, { val: unknown; expiresAt: number }>;
  frontendDataInFlight: Map<string, Promise<unknown>>;
}

const gFrontendData = globalThis as unknown as { __kiviFrontendDataCache?: FrontendDataGlobalCache };
if (!gFrontendData.__kiviFrontendDataCache) {
  gFrontendData.__kiviFrontendDataCache = {
    frontendDataCache: new Map<string, { val: unknown; expiresAt: number }>(),
    frontendDataInFlight: new Map<string, Promise<unknown>>(),
  };
}
const frontendDataCache = gFrontendData.__kiviFrontendDataCache.frontendDataCache;
const frontendDataInFlight = gFrontendData.__kiviFrontendDataCache.frontendDataInFlight;
const CATALOG_TTL_MS = 120_000;

export function clearFrontendDataCache(): void {
  frontendDataCache.clear();
  frontendDataInFlight.clear();
  try {
    revalidateTag("frontend-catalog");
  } catch {
    // Ignore outside Next.js request/cache context
  }
}

async function cachedCatalog<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = frontendDataCache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.val as T;
  }
  const existing = frontendDataInFlight.get(key);
  if (existing) {
    return (await existing) as T;
  }
  const runPersistent = async () => {
    try {
      const ttlSec = Math.max(20, Math.round(ttlMs / 1000));
      const fn = unstable_cache(loader, ["kivi-catalog", key], {
        revalidate: ttlSec,
        tags: ["frontend-catalog"],
      });
      return await fn();
    } catch {
      return loader();
    }
  };
  const promise = runPersistent()
    .then((val) => {
      frontendDataCache.set(key, { val, expiresAt: Date.now() + ttlMs });
      return val;
    })
    .finally(() => {
      frontendDataInFlight.delete(key);
    });
  frontendDataInFlight.set(key, promise);
  return promise;
}

export const getEnrichedCategories = cache(async (limit?: number): Promise<EnrichedCategory[]> => {
  const all = await cachedCatalog("categories:all", CATALOG_TTL_MS, async () => {
    await connectDB();
    const cats = await ClinicsCategory.find({ status: 1, deleted_at: null })
      .sort({ featured: -1, id: 1 })
      .select("id name slug description featured")
      .lean<Array<Record<string, unknown>>>();
    if (cats.length === 0) return [];
    const ids = cats.map((c) => Number(c.id));
    const [mediaMap, svcCounts] = await Promise.all([
      getMediaMap("ClinicsCategory", ids, "file_url"),
      ClinicsService.aggregate([
        { $match: { status: 1, deleted_at: null, category_id: { $in: ids } } },
        { $group: { _id: "$category_id", count: { $sum: 1 } } },
      ]),
    ]);
    const countMap = new Map<number, number>(svcCounts.map((s) => [Number(s._id), Number(s.count)]));

    return cats.map((c) => ({
      id: Number(c.id),
      name: String(c.name || ""),
      slug: String(c.slug || ""),
      description: String(c.description || ""),
      featured: Number(c.featured || 0),
      file_url: mediaMap.get(Number(c.id)) || "/img/frontend/category-1.jpeg",
      service_count: countMap.get(Number(c.id)) || 0,
    }));
  });
  return limit ? all.slice(0, limit) : all;
});

export const getEnrichedServices = cache(async (opts?: {
  categoryId?: number;
  clinicId?: number;
  doctorId?: number;
  type?: string;
  search?: string;
  ids?: number[];
  limit?: number;
  userLat?: number;
  userLng?: number;
}): Promise<EnrichedService[]> => {
  const normalizedIds = opts?.ids?.length
    ? Array.from(new Set(opts.ids.map(Number).filter(Boolean))).sort((a, b) => a - b)
    : undefined;
  const key = opts?.search
    ? null
    : `services:${JSON.stringify({
        categoryId: opts?.categoryId,
        clinicId: opts?.clinicId,
        doctorId: opts?.doctorId,
        type: opts?.type,
        ids: normalizedIds,
      })}`;
  const run = async (): Promise<EnrichedService[]> => {
  await connectDB();
  const filter: Record<string, unknown> = { status: 1, deleted_at: null };
  if (opts?.categoryId) filter.category_id = opts.categoryId;
  if (opts?.type) {
    const normalizedType = String(opts.type).trim().toLowerCase();
    if (normalizedType === "video" || normalizedType === "online") {
      filter.$or = [{ is_video_consultancy: 1 }, { type: { $in: ["online", "video"] } }];
    } else {
      filter.type = opts.type;
    }
  }
  if (opts?.search) filter.name = new RegExp(opts.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

  let allowedIds: number[] | null = opts?.ids && opts.ids.length ? [...opts.ids] : null;
  if (opts?.clinicId || opts?.doctorId) {
    const [clinicMaps, docMaps] = await Promise.all([
      opts?.clinicId
        ? ClinicServiceMapping.find({ clinic_id: opts.clinicId }).select("service_id").lean<Array<{ service_id: number }>>()
        : null,
      opts?.doctorId
        ? DoctorServiceMapping.find({ doctor_id: opts.doctorId }).select("service_id").lean<Array<{ service_id: number }>>()
        : null,
    ]);
    if (clinicMaps) {
      const cSet = new Set(clinicMaps.map((m) => Number(m.service_id)));
      allowedIds = allowedIds ? allowedIds.filter((id) => cSet.has(id)) : Array.from(cSet);
    }
    if (docMaps) {
      const dSet = new Set(docMaps.map((m) => Number(m.service_id)));
      allowedIds = allowedIds ? allowedIds.filter((id) => dSet.has(id)) : Array.from(dSet);
    }
  }
  if (allowedIds !== null) {
    if (allowedIds.length === 0) return [];
    filter.id = { $in: allowedIds };
  }

  const services = await ClinicsService.find(filter).sort({ id: 1 }).lean<Array<Record<string, unknown>>>();
  if (services.length === 0) return [];
  const ids = services.map((s) => Number(s.id));
  const catIds = Array.from(new Set(services.map((s) => Number(s.category_id)).filter(Boolean)));

  const needsFallbackInclusive = services.some(
    (s) =>
      Number(s.is_inclusive_tax) === 1 &&
      (!s.inclusive_tax || String(s.inclusive_tax).trim() === "" || String(s.inclusive_tax).trim() === "[]")
  );
  const [mediaMap, cats, clinicMaps, docMaps, fallbackInclusiveTaxes] = await Promise.all([
    getMediaMap("ClinicsService", ids, "file_url"),
    catIds.length ? ClinicsCategory.find({ id: { $in: catIds } }).select("id name").lean<Array<{ id: number; name: string }>>() : [],
    ClinicServiceMapping.find({ service_id: { $in: ids } }).select("service_id clinic_id").lean<Array<{ service_id: number; clinic_id: number }>>(),
    DoctorServiceMapping.find({ service_id: { $in: ids } }).select("service_id doctor_id").lean<Array<{ service_id: number; doctor_id: number }>>(),
    needsFallbackInclusive ? getActiveInclusiveServiceTaxes() : Promise.resolve([]),
  ]);

  const catMap = new Map(cats.map((c) => [Number(c.id), c.name]));
  const svcClinicMap = new Map<number, number[]>();
  const allClinicIds = new Set<number>();
  for (const m of clinicMaps) {
    const sid = Number(m.service_id);
    const cid = Number(m.clinic_id);
    if (!cid) continue;
    allClinicIds.add(cid);
    const list = svcClinicMap.get(sid) || [];
    if (!list.includes(cid)) list.push(cid);
    svcClinicMap.set(sid, list);
  }

  const clinicSummaryMap = new Map<number, ServiceClinicSummary>();
  if (allClinicIds.size > 0) {
    const clinicRows = await Clinic.find({
      id: { $in: Array.from(allClinicIds) },
      status: 1,
      deleted_at: null,
    })
      .select("id name address city state latitude longitude")
      .lean<Array<{ id: number; name?: string; address?: string; city?: number; state?: number; latitude?: string; longitude?: string }>>();
    const cIds = Array.from(new Set(clinicRows.map((c) => Number(c.city)).filter(Boolean)));
    const sIds = Array.from(new Set(clinicRows.map((c) => Number(c.state)).filter(Boolean)));
    const [cityRows, stateRows] = await Promise.all([
      cIds.length
        ? City.find({ id: { $in: cIds } }).select("id name").lean<Array<{ id: number; name: string }>>()
        : [],
      sIds.length
        ? State.find({ id: { $in: sIds } }).select("id name").lean<Array<{ id: number; name: string }>>()
        : [],
    ]);
    const cityMap = new Map(cityRows.map((c) => [Number(c.id), String(c.name || "")]));
    const stateMap = new Map(
      stateRows.map((s) => {
        const raw = String(s.name || "").trim();
        return [Number(s.id), raw === "Abuja Federal Capital Territor" ? "FCT Abuja" : raw];
      })
    );
    for (const c of clinicRows) {
      clinicSummaryMap.set(Number(c.id), {
        id: Number(c.id),
        name: String(c.name || ""),
        city_name: cityMap.get(Number(c.city)) || "",
        state_name: stateMap.get(Number(c.state)) || "",
        address: String(c.address || ""),
        latitude: String(c.latitude || ""),
        longitude: String(c.longitude || ""),
      });
    }
  }

  const svcDocMap = new Map<number, number[]>();
  for (const m of docMaps) {
    const sid = Number(m.service_id);
    const list = svcDocMap.get(sid) || [];
    list.push(Number(m.doctor_id));
    svcDocMap.set(sid, list);
  }

  return services.map((s) => {
    const id = Number(s.id);
    const charges = Number(s.charges || 0);
    const hasExplicitInc =
      s.inclusive_tax !== undefined &&
      s.inclusive_tax !== null &&
      String(s.inclusive_tax).trim() !== "" &&
      String(s.inclusive_tax).trim() !== "[]";
    const incSource = hasExplicitInc ? s.inclusive_tax : fallbackInclusiveTaxes;
    const incTax = Number(s.is_inclusive_tax) === 1
      ? calculateInclusiveTax(charges, incSource).total_inclusive_tax
      : 0;
    const baseWithInc = charges + incTax;
    const hasDiscount = Number(s.discount) === 1 && Number(s.discount_value || 0) > 0;
    const discVal = Number(s.discount_value || 0);
    const discAmt = hasDiscount
      ? s.discount_type === "percentage"
        ? (baseWithInc * discVal) / 100
        : discVal
      : 0;
    const payable = Math.max(0, Math.round((baseWithInc - discAmt) * 100) / 100);
    const clinicIds = svcClinicMap.get(id) || [];

    return {
      id,
      name: String(s.name || ""),
      description: String(s.description || ""),
      category_id: Number(s.category_id || 0),
      category_name: catMap.get(Number(s.category_id)) || "",
      charges,
      inclusive_tax_price: incTax,
      discount: Number(s.discount || 0),
      discount_type: s.discount_type ? String(s.discount_type) : null,
      discount_value: discVal,
      payable_amount: payable,
      duration_min: Number(s.duration_min || 30),
      type: String(s.type || "in_clinic"),
      is_video_consultancy: Number(s.is_video_consultancy || 0),
      is_enable_advance_payment: Number(s.is_enable_advance_payment || 0),
      advance_payment_amount: Number(s.advance_payment_amount || 0),
      is_inclusive_tax: Number(s.is_inclusive_tax || 0),
      file_url: mediaMap.get(id) || "/img/frontend/service-detail-img.jpeg",
      clinic_ids: clinicIds,
      doctor_ids: svcDocMap.get(id) || [],
      clinics: clinicIds
        .map((cid) => clinicSummaryMap.get(cid))
        .filter((c): c is ServiceClinicSummary => Boolean(c)),
    };
  });
  };
  const base = await (key ? cachedCatalog(key, CATALOG_TTL_MS, run) : run());
  const hasGeo =
    opts?.userLat !== undefined &&
    opts?.userLng !== undefined &&
    Number.isFinite(opts.userLat) &&
    Number.isFinite(opts.userLng);
  const ordered = hasGeo ? sortServicesByDistance(base, opts!.userLat, opts!.userLng) : base;
  return opts?.limit ? ordered.slice(0, opts.limit) : ordered;
});

export const getLocationFilterOptions = cache(async (): Promise<{
  states: Array<{ id: number; name: string }>;
  cities: Array<{ id: number; name: string; state_id?: number }>;
}> => {
  return cachedCatalog("location_filter_options", CATALOG_TTL_MS, async () => {
    await connectDB();
    const clinics = await Clinic.find({ status: 1, deleted_at: null })
      .select("state city")
      .lean<Array<{ state?: number; city?: number }>>();
    const stateIds = Array.from(new Set(clinics.map((c) => Number(c.state)).filter(Boolean)));
    const cityIds = Array.from(new Set(clinics.map((c) => Number(c.city)).filter(Boolean)));
    const [states, cities] = await Promise.all([
      State.find({ ...(stateIds.length ? { id: { $in: stateIds } } : {}), deleted_at: null })
        .select("id name")
        .sort({ name: 1 })
        .lean<Array<{ id: number; name: string }>>(),
      City.find({ ...(cityIds.length ? { id: { $in: cityIds } } : {}), deleted_at: null })
        .select("id name state_id")
        .sort({ name: 1 })
        .lean<Array<{ id: number; name: string; state_id?: number }>>(),
    ]);
    return { states, cities };
  });
});

export const getEnrichedClinics = cache(async (opts?: {
  ids?: number[];
  search?: string;
  categoryId?: number;
  serviceId?: number;
  cityId?: number;
  stateId?: number;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  limit?: number;
  includeDetails?: boolean;
}): Promise<EnrichedClinic[]> => {
  const normalizedIds = opts?.ids?.length
    ? Array.from(new Set(opts.ids.map(Number).filter(Boolean))).sort((a, b) => a - b)
    : undefined;
  const key = opts?.search
    ? null
    : `clinics:${JSON.stringify({
        ids: normalizedIds,
        categoryId: opts?.categoryId,
        serviceId: opts?.serviceId,
        cityId: opts?.cityId,
        stateId: opts?.stateId,
        limit: opts?.lat === undefined && opts?.lng === undefined ? opts?.limit : undefined,
        includeDetails: Boolean(opts?.includeDetails),
      })}`;
  const run = async (): Promise<EnrichedClinic[]> => {
  await connectDB();
  const filter: Record<string, unknown> = { status: 1, deleted_at: null };
  const multiVendorEnabled = await isMultiVendor();
  if (!multiVendorEnabled) {
    const adminUsers = await User.find({
      user_type: { $in: ["admin", "demo_admin"] },
      deleted_at: null,
    })
      .select("id")
      .lean<Array<{ id: number }>>();
    const adminIds = adminUsers.map((u) => Number(u.id));
    filter.vendor_id = { $in: adminIds };
  } else {
    const blockedVendors = await User.find({
      user_type: "vendor",
      $or: [
        { deleted_at: { $ne: null } },
        { status: { $ne: 1 } },
        { email_verified_at: null },
        { email_verified_at: { $exists: false } },
      ],
    })
      .select("id")
      .lean<Array<{ id: number }>>();
    const blockedIds = blockedVendors.map((u) => Number(u.id));
    if (blockedIds.length > 0) {
      filter.vendor_id = { $nin: blockedIds };
    }
  }
  let allowedClinicIds: number[] | null = opts?.ids?.length ? [...opts.ids] : null;
  if (opts?.cityId) filter.city = opts.cityId;
  if (opts?.stateId) filter.state = opts.stateId;
  if (opts?.search) {
    const rx = new RegExp(opts.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const [matchedCities, matchedStates] = await Promise.all([
      City.find({ name: rx }).select("id").lean<Array<{ id: number }>>(),
      State.find({ name: rx }).select("id").lean<Array<{ id: number }>>(),
    ]);
    const matchedCityIds = matchedCities.map((x) => Number(x.id));
    const matchedStateIds = matchedStates.map((x) => Number(x.id));
    filter.$or = [
      { name: rx },
      { address: rx },
      { system_service_category: rx },
      ...(matchedCityIds.length ? [{ city: { $in: matchedCityIds } }] : []),
      ...(matchedStateIds.length ? [{ state: { $in: matchedStateIds } }] : []),
    ];
  }
  if (opts?.categoryId) {
    const catServices = await ClinicsService.find({
      category_id: opts.categoryId,
      status: 1,
      deleted_at: null,
    })
      .select("id")
      .lean<Array<{ id: number }>>();
    const catSvcIds = catServices.map((s) => Number(s.id));
    if (catSvcIds.length === 0) return [];
    const catMaps = await ClinicServiceMapping.find({ service_id: { $in: catSvcIds } })
      .select("clinic_id")
      .lean<Array<{ clinic_id: number }>>();
    const catClinicSet = new Set(catMaps.map((m) => Number(m.clinic_id)));
    allowedClinicIds = allowedClinicIds
      ? allowedClinicIds.filter((id) => catClinicSet.has(id))
      : Array.from(catClinicSet);
  }
  if (opts?.serviceId) {
    const maps = await ClinicServiceMapping.find({ service_id: opts.serviceId })
      .select("clinic_id")
      .lean<Array<{ clinic_id: number }>>();
    const svcClinicSet = new Set(maps.map((m) => Number(m.clinic_id)));
    allowedClinicIds = allowedClinicIds
      ? allowedClinicIds.filter((id) => svcClinicSet.has(id))
      : Array.from(svcClinicSet);
  }
  if (allowedClinicIds !== null) {
    if (allowedClinicIds.length === 0) return [];
    filter.id = { $in: allowedClinicIds };
  }

  let q = Clinic.find(filter).sort({ id: 1 });
  if (opts?.limit && (opts?.lat === undefined || opts?.lng === undefined)) q = q.limit(opts.limit);
  const clinics = await q.lean<Array<Record<string, unknown>>>();
  if (clinics.length === 0) return [];
  const ids = clinics.map((c) => Number(c.id));

  const cityIds = clinics.map((c) => Number(c.city)).filter(Boolean);
  const stateIds = clinics.map((c) => Number(c.state)).filter(Boolean);
  const countryIds = clinics.map((c) => Number(c.country)).filter(Boolean);
  const sysCatIds = clinics.map((c) => Number(c.system_service_category)).filter((n) => Number.isFinite(n) && n > 0);

  const [mediaMap, docMaps, svcMaps, cities, states, countries, sysCats, sessionsAll, galleryAll] = await Promise.all([
    getMediaMap(/Clinics?$/i, ids, "file_url"),
    DoctorClinicMapping.find({ clinic_id: { $in: ids } }).select("clinic_id").lean<Array<{ clinic_id: number }>>(),
    ClinicServiceMapping.find({ clinic_id: { $in: ids } }).select("clinic_id service_id").lean<Array<{ clinic_id: number; service_id: number }>>(),
    cityIds.length ? City.find({ id: { $in: cityIds } }).select("id name").lean<Array<{ id: number; name: string }>>() : [],
    stateIds.length ? State.find({ id: { $in: stateIds } }).select("id name").lean<Array<{ id: number; name: string }>>() : [],
    countryIds.length ? Country.find({ id: { $in: countryIds } }).select("id name").lean<Array<{ id: number; name: string }>>() : [],
    sysCatIds.length ? SystemServiceCategory.find({ id: { $in: sysCatIds }, deleted_at: null }).select("id name").lean<Array<{ id: number; name: string }>>() : [],
    opts?.includeDetails
      ? ClinicSession.find({ clinic_id: { $in: ids } })
          .select("-_id clinic_id day start_time end_time is_holiday breaks")
          .sort({ id: 1 })
          .lean<Array<Record<string, unknown>>>()
      : [],
    opts?.includeDetails ? ClinicGallery.find({ clinic_id: { $in: ids }, deleted_at: null }).select("clinic_id full_url").lean<Array<{ clinic_id: number; full_url?: string }>>() : [],
  ]);

  const sysCatMap = new Map(sysCats.map((x) => [Number(x.id), String(x.name || "")]));

  const mappedSvcIds = Array.from(new Set(svcMaps.map((m) => Number(m.service_id)).filter(Boolean)));
  const mappedSvcs = mappedSvcIds.length
    ? await ClinicsService.find({ id: { $in: mappedSvcIds }, status: 1, deleted_at: null })
        .select("id category_id")
        .lean<Array<{ id: number; category_id?: number }>>()
    : [];
  const svcCategoryMap = new Map(mappedSvcs.map((s) => [Number(s.id), Number(s.category_id || 0)]));

  const cityMap = new Map(cities.map((x) => [Number(x.id), x.name]));
  const stateMap = new Map(
    states.map((x) => {
      const raw = String(x.name || "").trim();
      return [Number(x.id), raw === "Abuja Federal Capital Territor" ? "FCT Abuja" : raw];
    })
  );
  const countryMap = new Map(countries.map((x) => [Number(x.id), x.name]));

  const docCountMap = new Map<number, number>();
  for (const m of docMaps) {
    const cid = Number(m.clinic_id);
    docCountMap.set(cid, (docCountMap.get(cid) || 0) + 1);
  }
  const svcCountMap = new Map<number, number>();
  const clinicCategoriesMap = new Map<number, Set<number>>();
  for (const m of svcMaps) {
    const cid = Number(m.clinic_id);
    const sid = Number(m.service_id);
    svcCountMap.set(cid, (svcCountMap.get(cid) || 0) + 1);
    const catId = svcCategoryMap.get(sid);
    if (catId) {
      let set = clinicCategoriesMap.get(cid);
      if (!set) {
        set = new Set<number>();
        clinicCategoriesMap.set(cid, set);
      }
      set.add(catId);
    }
  }
  const sessionMap = new Map<number, Array<Record<string, unknown>>>();
  for (const s of sessionsAll) {
    const cid = Number(s.clinic_id);
    const arr = sessionMap.get(cid) || [];
    arr.push(s);
    sessionMap.set(cid, arr);
  }
  const galleryMap = new Map<number, string[]>();
  for (const g of galleryAll) {
    const cid = Number(g.clinic_id);
    if (!g.full_url) continue;
    const arr = galleryMap.get(cid) || [];
    arr.push(g.full_url);
    galleryMap.set(cid, arr);
  }

  const results: EnrichedClinic[] = clinics.map((c) => {
    const id = Number(c.id);
    const item: EnrichedClinic = {
      id,
      name: String(c.name || ""),
      slug: String(c.slug || ""),
      email: String(c.email || ""),
      contact_number: String(c.contact_number || ""),
      address: String(c.address || ""),
      city_name: cityMap.get(Number(c.city)) || "",
      state_name: stateMap.get(Number(c.state)) || "",
      country_name: countryMap.get(Number(c.country)) || "",
      pincode: String(c.pincode || ""),
      description: String(c.description || ""),
      system_service_category: Number(c.system_service_category)
        ? sysCatMap.get(Number(c.system_service_category)) || ""
        : typeof c.system_service_category === "string" && !/^\d+$/.test(c.system_service_category.trim())
        ? c.system_service_category.trim()
        : "",
      time_slot: Number(c.time_slot || 15),
      latitude: String(c.latitude || ""),
      longitude: String(c.longitude || ""),
      vendor_id: Number(c.vendor_id || 1),
      file_url:
        mediaMap.get(id) ||
        (typeof c.file_url === "string" && c.file_url.trim() && c.file_url.trim() !== "null"
          ? c.file_url.trim()
          : "/img/default.webp"),
      total_doctors: docCountMap.get(id) || 0,
      total_services: svcCountMap.get(id) || 0,
      category_ids: Array.from(clinicCategoriesMap.get(id) || []),
    };
    if (opts?.includeDetails) {
      item.sessions = sessionMap.get(id) || [];
      item.gallery = galleryMap.get(id) || [];
    }
    return item;
  });

  if (opts?.includeDetails && ids.length > 0) {
    const [apptAgg, clinicDocMaps] = await Promise.all([
      Appointment.aggregate([
        { $match: { clinic_id: { $in: ids }, status: "checkout", deleted_at: null } },
        { $group: { _id: "$clinic_id", count: { $sum: 1 } } },
      ]),
      DoctorClinicMapping.find({ clinic_id: { $in: ids } })
        .select("clinic_id doctor_id")
        .lean<Array<{ clinic_id: number; doctor_id: number }>>(),
    ]);
    const apptCountByClinic = new Map<number, number>(
      apptAgg.map((row) => [Number(row._id), Number(row.count || 0)])
    );
    const allClinicDoctorIds = Array.from(
      new Set(clinicDocMaps.map((m) => Number(m.doctor_id)).filter(Boolean))
    );
    const clinicRatings = allClinicDoctorIds.length
      ? await DoctorRating.find({ doctor_id: { $in: allClinicDoctorIds } })
          .select("doctor_id rating")
          .lean<Array<{ doctor_id: number; rating: number }>>()
      : [];
    const ratingsByDoctor = new Map<number, number[]>();
    for (const r of clinicRatings) {
      const did = Number(r.doctor_id);
      const list = ratingsByDoctor.get(did) || [];
      list.push(Number(r.rating || 0));
      ratingsByDoctor.set(did, list);
    }
    const doctorsByClinic = new Map<number, number[]>();
    for (const m of clinicDocMaps) {
      const cid = Number(m.clinic_id);
      const list = doctorsByClinic.get(cid) || [];
      list.push(Number(m.doctor_id));
      doctorsByClinic.set(cid, list);
    }
    for (const clinicItem of results) {
      clinicItem.total_appointments = apptCountByClinic.get(clinicItem.id) || 0;
      const docIds = doctorsByClinic.get(clinicItem.id) || [];
      let sum = 0;
      let cnt = 0;
      for (const did of docIds) {
        const vals = ratingsByDoctor.get(did) || [];
        for (const v of vals) {
          sum += v;
          cnt += 1;
        }
      }
      clinicItem.satisfaction_percentage = cnt > 0 ? Math.round((sum / cnt / 5) * 100) : 0;
    }
  }

  return results;
  };
  const baseResults = await (key ? cachedCatalog(key, CATALOG_TTL_MS, run) : run());
  if (opts?.lat !== undefined && opts?.lng !== undefined && Number.isFinite(opts.lat) && Number.isFinite(opts.lng)) {
    const sorted = sortClinicsByDistance(baseResults, opts.lat, opts.lng, opts.radiusKm);
    return opts.limit ? sorted.slice(0, opts.limit) : sorted;
  }
  return opts?.limit ? baseResults.slice(0, opts.limit) : baseResults;
});

export const getEnrichedDoctors = cache(async (opts?: {
  ids?: number[];
  clinicId?: number;
  serviceId?: number;
  search?: string;
  limit?: number;
}): Promise<EnrichedDoctor[]> => {
  const key = opts?.search ? null : `doctors:${JSON.stringify(opts || {})}`;
  const run = async (): Promise<EnrichedDoctor[]> => {
  await connectDB();
  const filter: Record<string, unknown> = { status: 1, deleted_at: null };
  if (opts?.ids?.length) filter.id = { $in: opts.ids };

  let allowedDoctorUserIds: number[] | null = null;
  if (opts?.clinicId) {
    const cm = await DoctorClinicMapping.find({ clinic_id: opts.clinicId }).lean<Array<{ doctor_id: number }>>();
    allowedDoctorUserIds = cm.map((m) => Number(m.doctor_id));
  }
  if (opts?.serviceId) {
    const sm = await DoctorServiceMapping.find({
      service_id: opts.serviceId,
      ...(opts?.clinicId ? { clinic_id: opts.clinicId } : {}),
    }).lean<Array<{ doctor_id: number }>>();
    const sIds = sm.map((m) => Number(m.doctor_id));
    allowedDoctorUserIds = allowedDoctorUserIds
      ? allowedDoctorUserIds.filter((id) => sIds.includes(id))
      : sIds;
  }
  if (allowedDoctorUserIds !== null) {
    filter.doctor_id = { $in: allowedDoctorUserIds };
  }

  let q = Doctor.find(filter).sort({ id: 1 });
  if (opts?.limit && !opts?.search) q = q.limit(opts.limit);
  const docs = await q.lean<Array<Record<string, unknown>>>();
  if (docs.length === 0) return [];
  const userIds = docs.map((d) => Number(d.doctor_id)).filter(Boolean);

  const [users, profiles, mediaMap, ratings, apptCounts, clinicMaps, serviceMaps] = await Promise.all([
    User.find({ id: { $in: userIds }, deleted_at: null })
      .select("id first_name last_name email mobile gender")
      .lean<Array<Record<string, unknown>>>(),
    UserProfile.find({ user_id: { $in: userIds } })
      .select("user_id expert about_self")
      .lean<Array<Record<string, unknown>>>(),
    getMediaMap("User", userIds, "profile_image"),
    DoctorRating.find({ doctor_id: { $in: userIds } })
      .select("doctor_id rating")
      .lean<Array<{ doctor_id: number; rating: number }>>(),
    Appointment.aggregate([
      { $match: { doctor_id: { $in: userIds }, status: "checkout", deleted_at: null } },
      { $group: { _id: "$doctor_id", count: { $sum: 1 } } },
    ]),
    DoctorClinicMapping.find({ doctor_id: { $in: userIds } })
      .select("doctor_id clinic_id")
      .lean<Array<{ doctor_id: number; clinic_id: number }>>(),
    DoctorServiceMapping.find({ doctor_id: { $in: userIds } })
      .select("doctor_id service_id")
      .lean<Array<{ doctor_id: number; service_id: number }>>(),
  ]);

  const userMap = new Map(users.map((u) => [Number(u.id), u]));
  const profileMap = new Map(profiles.map((p) => [Number(p.user_id), p]));
  const apptMap = new Map<number, number>(apptCounts.map((a) => [Number(a._id), Number(a.count)]));
  const ratingMap = new Map<number, number[]>();
  for (const r of ratings) {
    const did = Number(r.doctor_id);
    const list = ratingMap.get(did) || [];
    list.push(Number(r.rating || 0));
    ratingMap.set(did, list);
  }
  const docClinicListMap = new Map<number, number[]>();
  for (const m of clinicMaps) {
    const did = Number(m.doctor_id);
    const list = docClinicListMap.get(did) || [];
    list.push(Number(m.clinic_id));
    docClinicListMap.set(did, list);
  }
  const docServiceListMap = new Map<number, number[]>();
  for (const m of serviceMaps) {
    const did = Number(m.doctor_id);
    const list = docServiceListMap.get(did) || [];
    list.push(Number(m.service_id));
    docServiceListMap.set(did, list);
  }

  let enriched: EnrichedDoctor[] = docs.map((d) => {
    const uid = Number(d.doctor_id);
    const u = userMap.get(uid) || {};
    const p = profileMap.get(uid) || {};
    const docRatings = ratingMap.get(uid) || [];
    const avg = docRatings.length
      ? Math.round((docRatings.reduce((sum, r) => sum + r, 0) / docRatings.length) * 10) / 10
      : 5;
    const first = String(u.first_name || "");
    const last = String(u.last_name || "");

    return {
      id: Number(d.id),
      doctor_id: uid,
      first_name: first,
      last_name: last,
      full_name: `Dr. ${first} ${last}`.trim(),
      email: String(u.email || ""),
      mobile: String(u.mobile || ""),
      gender: String(u.gender || ""),
      expert: String(p.expert || d.experience || "Specialist"),
      about_self: String(p.about_self || d.description || ""),
      experience: String(d.experience || ""),
      description: String(d.description || ""),
      profile_image: mediaMap.get(uid) || "/img/frontend/doctor-img.jpeg",
      average_rating: avg,
      total_reviews: docRatings.length,
      total_appointment: apptMap.get(uid) || 0,
      clinic_ids: docClinicListMap.get(uid) || [],
      service_ids: docServiceListMap.get(uid) || [],
    };
  });

  if (opts?.search) {
    const qLower = opts.search.toLowerCase();
    enriched = enriched.filter(
      (d) =>
        d.full_name.toLowerCase().includes(qLower) ||
        d.expert.toLowerCase().includes(qLower) ||
        d.description.toLowerCase().includes(qLower)
    );
    if (opts.limit) enriched = enriched.slice(0, opts.limit);
  }
  return enriched;
  };
  return key ? cachedCatalog(key, CATALOG_TTL_MS, run) : run();
});

export const getHomeLandingData = cache(async () => {
  return cachedCatalog("home_landing_data", CATALOG_TTL_MS, async () => {
  await connectDB();
  const [sectionData, settings, currency, paymentMethods, categories, services, clinics, doctors, slidersRaw, faqs, blogsRaw, ratingsRaw] =
    await Promise.all([
      getFrontendSettingsMap(),
      getSettingsMap(),
      getPrimaryCurrency(),
      getEnabledPaymentMethods(true),
      getEnrichedCategories(),
      getEnrichedServices({ limit: 120 }),
      getEnrichedClinics({ limit: 80 }),
      getEnrichedDoctors({ limit: 12 }),
      Slider.find({ status: 1, deleted_at: null }).select("id name type link link_id").sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
      Faq.find({ status: 1, deleted_at: null }).select("id question answer").sort({ id: 1 }).limit(6).lean<Array<Record<string, unknown>>>(),
      Blog.find({ status: 1, deleted_at: null }).select("id title description tags total_views author_id image created_at").sort({ id: -1 }).limit(6).lean<Array<Record<string, unknown>>>(),
      DoctorRating.find({}).select("id title review_msg rating user_id doctor_id created_at").sort({ rating: -1, id: -1 }).limit(6).lean<Array<Record<string, unknown>>>(),
    ]);

  const sliderIds = slidersRaw.map((s) => Number(s.id)).filter(Boolean);
  const blogAuthorIds = Array.from(new Set(blogsRaw.map((b) => Number(b.author_id)).filter(Boolean)));
  const rUserIds = Array.from(new Set(ratingsRaw.map((r) => Number(r.user_id)).filter(Boolean)));
  const rDoctorUserIds = Array.from(new Set(ratingsRaw.map((r) => Number(r.doctor_id)).filter(Boolean)));

  const [sliderMedia, blogAuthors, rUsers, rDocUsers, rDocRows, rUserMedia] = await Promise.all([
    sliderIds.length ? getMediaMap("Slider", sliderIds, "file_url") : Promise.resolve(new Map<number, string>()),
    blogAuthorIds.length
      ? User.find({ id: { $in: blogAuthorIds } }).select("id first_name last_name").lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    rUserIds.length
      ? User.find({ id: { $in: rUserIds } }).select("id first_name last_name").lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    rDoctorUserIds.length
      ? User.find({ id: { $in: rDoctorUserIds } }).select("id first_name last_name").lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    rDoctorUserIds.length
      ? Doctor.find({ doctor_id: { $in: rDoctorUserIds }, deleted_at: null }).select("id doctor_id").lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    rUserIds.length ? getMediaMap("User", rUserIds) : Promise.resolve(new Map<number, string>()),
  ]);

  const sliders = slidersRaw.map((s) => {
    const rawType = String(s.type || "");
    const rawLinkId = s.link_id != null ? Number(s.link_id) : null;
    const explicitLink = String(s.link || "").trim();
    let resolvedLink = explicitLink;
    if (!resolvedLink && rawLinkId) {
      if (rawType === "category") resolvedLink = `/services?category=${rawLinkId}`;
      else if (rawType === "service") resolvedLink = `/service-details/${rawLinkId}`;
      else if (rawType === "clinic") resolvedLink = `/clinic-details/${rawLinkId}`;
    }
    return {
      id: Number(s.id),
      name: String(s.name || ""),
      type: rawType,
      link_id: rawLinkId,
      link: resolvedLink,
      image: sliderMedia.get(Number(s.id)) || "/img/frontend/service-detail-img.jpeg",
    };
  });

  const authorMap = new Map(blogAuthors.map((a) => [Number(a.id), `${a.first_name || ""} ${a.last_name || ""}`.trim()]));

  const blogs = blogsRaw.map((b) => ({
    id: Number(b.id),
    title: String(b.title || ""),
    description: String(b.description || ""),
    tags: String(b.tags || ""),
    total_views: Number(b.total_views || 0),
    author_name: authorMap.get(Number(b.author_id)) || "MedicsOnline Editorial",
    image: String(b.image || "/img/frontend/blog-detail-img.jpeg"),
    created_at: b.created_at ? String(b.created_at) : "",
  }));

  const rUserMap = new Map(rUsers.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
  const rDocUserMap = new Map(rDocUsers.map((u) => [Number(u.id), `Dr. ${u.first_name || ""} ${u.last_name || ""}`.trim()]));
  const rDocRowMap = new Map(rDocRows.map((d) => [Number(d.doctor_id), Number(d.id)]));

  const ratings = ratingsRaw.map((r) => {
    const docUserId = Number(r.doctor_id || 0);
    return {
      id: Number(r.id),
      title: String(r.title || ""),
      review_msg: String(r.review_msg || ""),
      rating: Number(r.rating || 5),
      user_name: rUserMap.get(Number(r.user_id)) || "Verified Patient",
      user_image: rUserMedia.get(Number(r.user_id)) || "/img/avatar/avatar.webp",
      doctor_id: rDocRowMap.get(docUserId) || null,
      doctor_name: rDocUserMap.get(docUserId) || "",
      created_at: r.created_at ? String(r.created_at) : "",
    };
  });

  return {
    sectionData,
    settings,
    currency,
    paymentMethods,
    categories,
    services,
    clinics,
    doctors,
    sliders,
    faqs: faqs.map((f) => ({
      id: Number(f.id),
      question: String(f.question || ""),
      answer: String(f.answer || ""),
    })),
    blogs,
    ratings,
  };
  });
});

export const getHeaderFooterLayoutData = cache(async () => {
  return cachedCatalog("header_footer_layout", CATALOG_TTL_MS, async () => {
  await connectDB();
  const [feSettings, settings, pages] = await Promise.all([
    getFrontendSettingsMap(),
    getSettingsMap(),
    Page.find({ status: 1, deleted_at: null }).select("id name slug").sort({ sequence: 1, id: 1 }).lean<Array<Record<string, unknown>>>(),
  ]);

  const footerCfg = feSettings["footer-setting"] || {
    footer_setting: 1,
    enable_quick_link: 1,
    enable_top_service: 1,
    enable_top_category: 1,
  };

  const footerServiceIds = Array.isArray(footerCfg.service_id)
    ? footerCfg.service_id.map(Number).filter(Boolean)
    : [];
  const footerCategoryIds = Array.isArray(footerCfg.category_id)
    ? footerCfg.category_id.map(Number).filter(Boolean)
    : [];

  const [allServices, allTopCategories] = await Promise.all([
    getEnrichedServices(),
    getEnrichedCategories(12),
  ]);
  const allTopServices = allServices.slice(0, 6);

  const orderedFooterServices = footerServiceIds.length
    ? footerServiceIds
        .map((id) => allServices.find((s) => s.id === id))
        .filter((s): s is EnrichedService => Boolean(s))
    : allTopServices.slice(0, 3);

  const orderedFooterCategories = footerCategoryIds.length
    ? footerCategoryIds
        .map((id) => allTopCategories.find((c) => c.id === id))
        .filter((c): c is EnrichedCategory => Boolean(c))
    : allTopCategories.slice(0, 5);

  return {
    headerConfig: feSettings["heder-menu-setting"] || {
      header_setting: 1,
      categories: 1,
      services: 1,
      clinics: 1,
      doctors: 1,
      appointments: 1,
      incidence: 1,
      enable_search: 1,
      enable_darknight_mode: 1,
      enable_language: 1,
    },
    footerConfig: footerCfg,
    settings,
    pages: pages.map((p) => ({
      id: Number(p.id),
      name: String(p.name || ""),
      slug: String(p.slug || ""),
    })),
    topServices: orderedFooterServices.length ? orderedFooterServices.slice(0, 6) : allTopServices.slice(0, 3),
    topCategories: orderedFooterCategories.length ? orderedFooterCategories.slice(0, 6) : allTopCategories.slice(0, 5),
  };
  });
});

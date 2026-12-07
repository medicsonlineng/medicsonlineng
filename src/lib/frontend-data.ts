import { connectDB } from "@/lib/db";
import { getMediaMap } from "@/lib/media";
import { calculateInclusiveTax } from "@/lib/pricing";
import { sortClinicsByDistance } from "@/lib/location";
import { getFrontendSettingsMap, getSettingsMap, getEnabledPaymentMethods, getPrimaryCurrency } from "@/lib/settings";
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

export async function getEnrichedCategories(limit?: number): Promise<EnrichedCategory[]> {
  await connectDB();
  let q = ClinicsCategory.find({ status: 1, deleted_at: null }).sort({ featured: -1, id: 1 });
  if (limit) q = q.limit(limit);
  const cats = await q.lean<Array<Record<string, unknown>>>();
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
}

export async function getEnrichedServices(opts?: {
  categoryId?: number;
  clinicId?: number;
  doctorId?: number;
  type?: string;
  search?: string;
  ids?: number[];
  limit?: number;
}): Promise<EnrichedService[]> {
  await connectDB();
  const filter: Record<string, unknown> = { status: 1, deleted_at: null };
  if (opts?.categoryId) filter.category_id = opts.categoryId;
  if (opts?.type) filter.type = opts.type;
  if (opts?.ids && opts.ids.length) filter.id = { $in: opts.ids };
  if (opts?.search) filter.name = new RegExp(opts.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

  if (opts?.clinicId) {
    const maps = await ClinicServiceMapping.find({ clinic_id: opts.clinicId }).lean<Array<{ service_id: number }>>();
    const sIds = maps.map((m) => Number(m.service_id));
    filter.id = { $in: sIds };
  }
  if (opts?.doctorId) {
    const dMaps = await DoctorServiceMapping.find({ doctor_id: opts.doctorId }).lean<Array<{ service_id: number }>>();
    const sIds = dMaps.map((m) => Number(m.service_id));
    filter.id = { $in: sIds };
  }

  let q = ClinicsService.find(filter).sort({ id: 1 });
  if (opts?.limit) q = q.limit(opts.limit);
  const services = await q.lean<Array<Record<string, unknown>>>();
  const ids = services.map((s) => Number(s.id));
  const catIds = Array.from(new Set(services.map((s) => Number(s.category_id)).filter(Boolean)));

  const [mediaMap, cats, clinicMaps, docMaps] = await Promise.all([
    getMediaMap("ClinicsService", ids, "file_url"),
    ClinicsCategory.find({ id: { $in: catIds } }).lean<Array<{ id: number; name: string }>>(),
    ClinicServiceMapping.find({ service_id: { $in: ids } }).lean<Array<{ service_id: number; clinic_id: number }>>(),
    DoctorServiceMapping.find({ service_id: { $in: ids } }).lean<Array<{ service_id: number; doctor_id: number }>>(),
  ]);

  const catMap = new Map(cats.map((c) => [Number(c.id), c.name]));

  return services.map((s) => {
    const id = Number(s.id);
    const charges = Number(s.charges || 0);
    const incTax = Number(s.is_inclusive_tax) === 1
      ? calculateInclusiveTax(charges, s.inclusive_tax).total_inclusive_tax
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
      clinic_ids: clinicMaps.filter((m) => Number(m.service_id) === id).map((m) => Number(m.clinic_id)),
      doctor_ids: docMaps.filter((m) => Number(m.service_id) === id).map((m) => Number(m.doctor_id)),
    };
  });
}

export async function getLocationFilterOptions(): Promise<{
  states: Array<{ id: number; name: string }>;
  cities: Array<{ id: number; name: string; state_id?: number }>;
}> {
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
}

export async function getEnrichedClinics(opts?: {
  ids?: number[];
  search?: string;
  serviceId?: number;
  cityId?: number;
  stateId?: number;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  limit?: number;
  includeDetails?: boolean;
}): Promise<EnrichedClinic[]> {
  await connectDB();
  const filter: Record<string, unknown> = { status: 1, deleted_at: null };
  if (opts?.ids?.length) filter.id = { $in: opts.ids };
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
  if (opts?.serviceId) {
    const maps = await ClinicServiceMapping.find({ service_id: opts.serviceId }).lean<Array<{ clinic_id: number }>>();
    filter.id = { $in: maps.map((m) => Number(m.clinic_id)) };
  }

  let q = Clinic.find(filter).sort({ id: 1 });
  if (opts?.limit && (opts?.lat === undefined || opts?.lng === undefined)) q = q.limit(opts.limit);
  const clinics = await q.lean<Array<Record<string, unknown>>>();
  const ids = clinics.map((c) => Number(c.id));

  const cityIds = clinics.map((c) => Number(c.city)).filter(Boolean);
  const stateIds = clinics.map((c) => Number(c.state)).filter(Boolean);
  const countryIds = clinics.map((c) => Number(c.country)).filter(Boolean);

  const [mediaMap, docMaps, svcMaps, cities, states, countries] = await Promise.all([
    getMediaMap(/Clinics?$/i, ids, "file_url"),
    DoctorClinicMapping.find({ clinic_id: { $in: ids } }).lean<Array<{ clinic_id: number }>>(),
    ClinicServiceMapping.find({ clinic_id: { $in: ids } }).lean<Array<{ clinic_id: number }>>(),
    City.find({ id: { $in: cityIds } }).lean<Array<{ id: number; name: string }>>(),
    State.find({ id: { $in: stateIds } }).lean<Array<{ id: number; name: string }>>(),
    Country.find({ id: { $in: countryIds } }).lean<Array<{ id: number; name: string }>>(),
  ]);

  const cityMap = new Map(cities.map((x) => [Number(x.id), x.name]));
  const stateMap = new Map(states.map((x) => [Number(x.id), x.name]));
  const countryMap = new Map(countries.map((x) => [Number(x.id), x.name]));

  const results: EnrichedClinic[] = [];
  for (const c of clinics) {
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
      system_service_category: String(c.system_service_category || ""),
      time_slot: Number(c.time_slot || 15),
      latitude: String(c.latitude || ""),
      longitude: String(c.longitude || ""),
      vendor_id: Number(c.vendor_id || 1),
      file_url: mediaMap.get(id) || (typeof c.file_url === "string" && c.file_url ? c.file_url : "/img/frontend/top-service.png"),
      total_doctors: docMaps.filter((m) => Number(m.clinic_id) === id).length,
      total_services: svcMaps.filter((m) => Number(m.clinic_id) === id).length,
    };

    if (opts?.includeDetails) {
      const [sessions, gallery] = await Promise.all([
        ClinicSession.find({ clinic_id: id }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
        ClinicGallery.find({ clinic_id: id, deleted_at: null }).lean<Array<{ id: number; full_url?: string }>>(),
      ]);
      item.sessions = sessions;
      item.gallery = gallery.map((g) => g.full_url || "").filter(Boolean);
    }
    results.push(item);
  }

  if (opts?.lat !== undefined && opts?.lng !== undefined && Number.isFinite(opts.lat) && Number.isFinite(opts.lng)) {
    const sorted = sortClinicsByDistance(results, opts.lat, opts.lng, opts.radiusKm);
    return opts.limit ? sorted.slice(0, opts.limit) : sorted;
  }

  return results;
}

export async function getEnrichedDoctors(opts?: {
  ids?: number[];
  clinicId?: number;
  serviceId?: number;
  search?: string;
  limit?: number;
}): Promise<EnrichedDoctor[]> {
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
  if (opts?.limit) q = q.limit(opts.limit);
  const docs = await q.lean<Array<Record<string, unknown>>>();
  const userIds = docs.map((d) => Number(d.doctor_id)).filter(Boolean);

  const [users, profiles, mediaMap, ratings, apptCounts, clinicMaps, serviceMaps] = await Promise.all([
    User.find({ id: { $in: userIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    UserProfile.find({ user_id: { $in: userIds } }).lean<Array<Record<string, unknown>>>(),
    getMediaMap("User", userIds, "profile_image"),
    DoctorRating.find({ doctor_id: { $in: userIds } }).lean<Array<{ doctor_id: number; rating: number }>>(),
    Appointment.aggregate([
      { $match: { doctor_id: { $in: userIds }, status: "checkout", deleted_at: null } },
      { $group: { _id: "$doctor_id", count: { $sum: 1 } } },
    ]),
    DoctorClinicMapping.find({ doctor_id: { $in: userIds } }).lean<Array<{ doctor_id: number; clinic_id: number }>>(),
    DoctorServiceMapping.find({ doctor_id: { $in: userIds } }).lean<Array<{ doctor_id: number; service_id: number }>>(),
  ]);

  const userMap = new Map(users.map((u) => [Number(u.id), u]));
  const profileMap = new Map(profiles.map((p) => [Number(p.user_id), p]));
  const apptMap = new Map<number, number>(apptCounts.map((a) => [Number(a._id), Number(a.count)]));

  let enriched: EnrichedDoctor[] = docs.map((d) => {
    const uid = Number(d.doctor_id);
    const u = userMap.get(uid) || {};
    const p = profileMap.get(uid) || {};
    const docRatings = ratings.filter((r) => Number(r.doctor_id) === uid);
    const avg = docRatings.length
      ? Math.round((docRatings.reduce((sum, r) => sum + Number(r.rating || 0), 0) / docRatings.length) * 10) / 10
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
      clinic_ids: clinicMaps.filter((m) => Number(m.doctor_id) === uid).map((m) => Number(m.clinic_id)),
      service_ids: serviceMaps.filter((m) => Number(m.doctor_id) === uid).map((m) => Number(m.service_id)),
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
  }
  return enriched;
}

export async function getHomeLandingData() {
  await connectDB();
  const [sectionData, settings, currency, paymentMethods, categories, services, clinics, doctors, slidersRaw, faqs, blogsRaw, ratingsRaw] =
    await Promise.all([
      getFrontendSettingsMap(),
      getSettingsMap(),
      getPrimaryCurrency(),
      getEnabledPaymentMethods(true),
      getEnrichedCategories(12),
      getEnrichedServices({ limit: 20 }),
      getEnrichedClinics({ limit: 12 }),
      getEnrichedDoctors({ limit: 12 }),
      Slider.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
      Faq.find({ status: 1, deleted_at: null }).sort({ id: 1 }).limit(6).lean<Array<Record<string, unknown>>>(),
      Blog.find({ status: 1, deleted_at: null }).sort({ id: -1 }).limit(6).lean<Array<Record<string, unknown>>>(),
      DoctorRating.find({}).sort({ rating: -1, id: -1 }).limit(6).lean<Array<Record<string, unknown>>>(),
    ]);

  const sliderIds = slidersRaw.map((s) => Number(s.id));
  const sliderMedia = await getMediaMap("Slider", sliderIds, "file_url");
  const sliders = slidersRaw.map((s) => ({
    id: Number(s.id),
    name: String(s.name || ""),
    type: String(s.type || ""),
    link: String(s.link || ""),
    image: sliderMedia.get(Number(s.id)) || "/img/frontend/service-detail-img.jpeg",
  }));

  const blogAuthorIds = blogsRaw.map((b) => Number(b.author_id)).filter(Boolean);
  const blogAuthors = await User.find({ id: { $in: blogAuthorIds } }).lean<Array<Record<string, unknown>>>();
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

  const rUserIds = ratingsRaw.map((r) => Number(r.user_id)).filter(Boolean);
  const rDoctorUserIds = ratingsRaw.map((r) => Number(r.doctor_id)).filter(Boolean);
  const [rUsers, rDocUsers, rDocRows, rUserMedia] = await Promise.all([
    User.find({ id: { $in: rUserIds } }).lean<Array<Record<string, unknown>>>(),
    User.find({ id: { $in: rDoctorUserIds } }).lean<Array<Record<string, unknown>>>(),
    Doctor.find({ doctor_id: { $in: rDoctorUserIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    getMediaMap("User", rUserIds),
  ]);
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
}

export async function getHeaderFooterLayoutData() {
  await connectDB();
  const [feSettings, settings, pages] = await Promise.all([
    getFrontendSettingsMap(),
    getSettingsMap(),
    Page.find({ status: 1, deleted_at: null }).sort({ sequence: 1, id: 1 }).lean<Array<Record<string, unknown>>>(),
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

  const [allTopServices, allTopCategories] = await Promise.all([
    getEnrichedServices(footerServiceIds.length ? { ids: footerServiceIds, limit: 6 } : { limit: 6 }),
    getEnrichedCategories(12),
  ]);

  const orderedFooterServices = footerServiceIds.length
    ? footerServiceIds
        .map((id) => allTopServices.find((s) => s.id === id))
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
}

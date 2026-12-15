import { NextRequest, NextResponse } from "next/server";
import type { Model } from "mongoose";
import { connectDB } from "@/lib/db";
import { getSessionUser, hashPassword, clearAuthCache } from "@/lib/auth";
import {
  assertRecordTenantAccess,
  buildResourceTenantFilter,
  hasResourcePermission,
  resolveTenantScope,
} from "@/lib/rbac";
import {
  applyPostCreateHooks,
  applyPostUpdateHooks,
  resolvePharmaIdForWrite,
  slugify,
  validateBeforeCrudWrite,
} from "@/lib/crud-hooks";
import { getMediaMap } from "@/lib/media";
import { ensureDefaultOnboardScreens } from "@/lib/v1-mobile";
import { resolvePublicAssetUrl } from "@/lib/r2";
import { syncAllInclusiveTaxServices } from "@/lib/pricing";
import { clearFrontendDataCache } from "@/lib/frontend-data";
import { clearSettingsCache, getPrimaryCurrency, getSetting } from "@/lib/settings";
import { isGoogleCalendarTokenConnected } from "@/lib/telemed";
import { dispatchNotification, logActivity } from "@/lib/notifications";
import { buildExportBuffer } from "@/lib/excel";
import { sortRecords, type SortDirection } from "@/lib/table-sort";
import {
  Clinic,
  ClinicsCategory,
  ClinicsService,
  ClinicServiceMapping,
  SystemService,
  SystemServiceCategory,
  Doctor,
  DoctorClinicMapping,
  DoctorServiceMapping,
  DoctorRating,
  EmployeeCommission,
  Receptionist,
  User,
  Role,
  ModelHasRole,
  Wallet,
  Appointment,
  PatientEncounter,
  EncounterTemplate,
  BillingRecord,
  BedType,
  BedMaster,
  BedAllocation,
  Medicine,
  MedicineCategory,
  MedicineForm,
  Manufacturer,
  Supplier,
  SupplierType,
  PurchasedOrder,
  StockLog,
  Tax,
  Commission,
  RequestService,
  Blog,
  Faq,
  Page,
  Slider,
  AppOnboardScreen,
  Incidence,
  Country,
  State,
  City,
  Constant,
  CustomForm,
  CustomField,
  Currency,
  Plugin,
  ActivityLog,
  NotificationTemplate,
  Product,
  ProductCategory,
  Brand,
  Unit,
  Tag,
  Variation,
  Logistic,
  LogisticZone,
  Plan,
  PlanLimitation,
  Promotion,
  Vital,
  createWithAutoId,
} from "@/models";

interface ResourceConfig {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: Model<any>;
  table: string;
  searchFields: string[];
  baseFilter?: Record<string, unknown>;
  hasSoftDelete?: boolean;
  isUserType?: string;
}

const RESOURCES: Record<string, ResourceConfig> = {
  clinics: { model: Clinic, table: "clinic", searchFields: ["name", "email", "address", "contact_number"], hasSoftDelete: true },
  categories: { model: ClinicsCategory, table: "clinics_categories", searchFields: ["name", "slug", "description"], hasSoftDelete: true },
  services: { model: ClinicsService, table: "clinics_services", searchFields: ["name", "description", "type"], hasSoftDelete: true },
  "system-services": { model: SystemService, table: "system_service", searchFields: ["name", "description"], hasSoftDelete: true },
  specializations: { model: SystemServiceCategory, table: "system_service_category", searchFields: ["name", "slug"], hasSoftDelete: true },
  doctors: { model: User, table: "users", searchFields: ["first_name", "last_name", "email", "mobile"], baseFilter: { user_type: "doctor" }, hasSoftDelete: true, isUserType: "doctor" },
  receptionists: { model: User, table: "users", searchFields: ["first_name", "last_name", "email", "mobile"], baseFilter: { user_type: "receptionist" }, hasSoftDelete: true, isUserType: "receptionist" },
  customers: { model: User, table: "users", searchFields: ["first_name", "last_name", "email", "mobile"], baseFilter: { user_type: "user" }, hasSoftDelete: true, isUserType: "user" },
  multivendors: { model: User, table: "users", searchFields: ["first_name", "last_name", "email", "mobile"], baseFilter: { user_type: "vendor" }, hasSoftDelete: true, isUserType: "vendor" },
  pharma: { model: User, table: "users", searchFields: ["first_name", "last_name", "email", "mobile"], baseFilter: { user_type: "pharma" }, hasSoftDelete: true, isUserType: "pharma" },
  reviews: { model: DoctorRating, table: "doctor_ratings", searchFields: ["title", "review_msg"], hasSoftDelete: false },
  appointments: { model: Appointment, table: "appointments", searchFields: ["status", "appointment_date", "appointment_extra_info"], hasSoftDelete: true },
  encounters: { model: PatientEncounter, table: "patient_encounters", searchFields: ["description", "encounter_date"], hasSoftDelete: true },
  "encounter-templates": { model: EncounterTemplate, table: "encounter_templates", searchFields: ["name"], hasSoftDelete: true },
  problems: { model: Constant, table: "constants", searchFields: ["name", "value"], baseFilter: { type: "encounter_problem" }, hasSoftDelete: true },
  observations: { model: Constant, table: "constants", searchFields: ["name", "value"], baseFilter: { type: "encounter_observations" }, hasSoftDelete: true },
  "billing-records": { model: BillingRecord, table: "billing_record", searchFields: ["service_name", "date"], hasSoftDelete: true },
  "bed-types": { model: BedType, table: "bed_type", searchFields: ["type", "description"], hasSoftDelete: true },
  "bed-master": { model: BedMaster, table: "bed_master", searchFields: ["bed", "description"], hasSoftDelete: true },
  "bed-allocations": { model: BedAllocation, table: "bed_allocations", searchFields: ["description", "symptoms", "assign_date"], hasSoftDelete: true },
  medicines: { model: Medicine, table: "medicines", searchFields: ["name", "dosage", "batch_no"], hasSoftDelete: true },
  "expired-medicines": { model: Medicine, table: "medicines", searchFields: ["name", "batch_no"], hasSoftDelete: true },
  "medicine-categories": { model: MedicineCategory, table: "medicine_categories", searchFields: ["name"], hasSoftDelete: false },
  "medicine-forms": { model: MedicineForm, table: "medicine_forms", searchFields: ["name"], hasSoftDelete: false },
  manufacturers: { model: Manufacturer, table: "manufacturers", searchFields: ["name"], hasSoftDelete: false },
  suppliers: { model: Supplier, table: "suppliers", searchFields: ["first_name", "last_name", "email", "contact_number"], hasSoftDelete: true },
  "supplier-types": { model: SupplierType, table: "supplier_types", searchFields: ["name"], hasSoftDelete: false },
  "order-medicines": { model: PurchasedOrder, table: "purchased_orders", searchFields: ["payment_status", "order_status", "note"], hasSoftDelete: true },
  taxes: { model: Tax, table: "taxes", searchFields: ["title", "module_type", "tax_type"], hasSoftDelete: true },
  commissions: { model: Commission, table: "commissions", searchFields: ["title", "type"], hasSoftDelete: true },
  requestservices: { model: RequestService, table: "requestservices", searchFields: ["name", "description", "type"], hasSoftDelete: true },
  blogs: { model: Blog, table: "blogs", searchFields: ["title", "tags"], hasSoftDelete: true },
  faqs: { model: Faq, table: "faqs", searchFields: ["question", "answer"], hasSoftDelete: true },
  pages: { model: Page, table: "pages", searchFields: ["name", "slug"], hasSoftDelete: true },
  sliders: { model: Slider, table: "sliders", searchFields: ["name", "type", "link"], hasSoftDelete: true },
  "onboard-screens": { model: AppOnboardScreen, table: "app_onboard_screens", searchFields: ["title", "sub_title", "type"], hasSoftDelete: true },
  incidences: { model: Incidence, table: "incidences", searchFields: ["title", "description", "email", "phone"], hasSoftDelete: true },
  countries: { model: Country, table: "countries", searchFields: ["name", "code"], hasSoftDelete: true },
  states: { model: State, table: "states", searchFields: ["name"], hasSoftDelete: true },
  cities: { model: City, table: "cities", searchFields: ["name"], hasSoftDelete: true },
  constants: { model: Constant, table: "constants", searchFields: ["type", "name", "value"], hasSoftDelete: true },
  customforms: { model: CustomForm, table: "customforms", searchFields: ["title", "module_type"], hasSoftDelete: true },
  customfields: { model: CustomField, table: "custom_fields", searchFields: ["label", "name", "type"], hasSoftDelete: true },
  currencies: { model: Currency, table: "currencies", searchFields: ["currency_name", "currency_code", "currency_symbol"], hasSoftDelete: true },
  plugins: { model: Plugin, table: "plugins", searchFields: ["name", "plugin_name"], hasSoftDelete: true },
  "activity-logs": { model: ActivityLog, table: "activity_log", searchFields: ["log_name", "description", "event"], hasSoftDelete: false },
  "notification-templates": { model: NotificationTemplate, table: "notification_templates", searchFields: ["name", "label", "type"], hasSoftDelete: true },
  // Secondary / dormant KiviCare tables accessible via CRUD API
  products: { model: Product, table: "products", searchFields: ["name", "slug"], hasSoftDelete: true },
  "product-categories": { model: ProductCategory, table: "product_categories", searchFields: ["name"], hasSoftDelete: true },
  brands: { model: Brand, table: "brands", searchFields: ["name"], hasSoftDelete: true },
  units: { model: Unit, table: "units", searchFields: ["name"], hasSoftDelete: true },
  tags: { model: Tag, table: "tags", searchFields: ["name"], hasSoftDelete: true },
  variations: { model: Variation, table: "variations", searchFields: ["name"], hasSoftDelete: true },
  logistics: { model: Logistic, table: "logistics", searchFields: ["name"], hasSoftDelete: true },
  "logistic-zones": { model: LogisticZone, table: "logistic_zones", searchFields: ["name"], hasSoftDelete: true },
  plans: { model: Plan, table: "plan", searchFields: ["name", "identifier"], hasSoftDelete: true },
  "plan-limitations": { model: PlanLimitation, table: "planlimitation", searchFields: ["title", "slug"], hasSoftDelete: true },
  promotions: { model: Promotion, table: "promotions", searchFields: ["name"], hasSoftDelete: true },
  vitals: { model: Vital, table: "vitals", searchFields: ["name"], hasSoftDelete: true },
};

function resolveAssetOrNull(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return resolvePublicAssetUrl(s);
  if (s.startsWith("/")) return s;
  return `/${s}`;
}

function normalizeUserAvatar(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s || /^\/?img\/avatar\/(male|female)\.webp$/i.test(s)) {
    return "/img/avatar/avatar.webp";
  }
  return resolveAssetOrNull(s) || "/img/avatar/avatar.webp";
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  const { resource } = await context.params;
  const cfg = RESOURCES[resource];
  if (!cfg) {
    return NextResponse.json({ status: false, message: `Unknown resource: ${resource}` }, { status: 404 });
  }
  if (!hasResourcePermission(user, resource, "view")) {
    return NextResponse.json({ status: false, message: "Forbidden: missing view permission." }, { status: 403 });
  }

  await connectDB();
  if (resource === "onboard-screens") {
    await ensureDefaultOnboardScreens();
  }
  const scope = await resolveTenantScope(user);
  const sp = request.nextUrl.searchParams;
  const search = (sp.get("search") || "").trim();
  const page = Math.max(1, Number(sp.get("page") || 1));
  const rawLimit = Number(sp.get("limit") || 15);
  const limit = rawLimit === -1 ? 1000 : Math.min(500, Math.max(1, rawLimit));
  const statusFilter = sp.get("status");
  const exportFmt = sp.get("export"); // 'csv' | 'xlsx'

  const query: Record<string, unknown> = { ...(cfg.baseFilter || {}) };
  if (cfg.hasSoftDelete) query.deleted_at = null;
  if (statusFilter !== null && statusFilter !== "") {
    if (resource === "billing-records") {
      query.payment_status = Number(statusFilter);
    } else {
      query.status = Number(statusFilter);
    }
  }

  // Expired medicines special filter
  if (resource === "expired-medicines") {
    query.expiry_date = { $lt: new Date().toISOString().slice(0, 10) };
  }

  // Role & tenant scoping matching PHP SetRole
  const andConditions: Record<string, unknown>[] = [];
  const tenantFilter = await buildResourceTenantFilter(resource, scope, user);
  if (tenantFilter) andConditions.push(tenantFilter);

  if (search && cfg.searchFields.length > 0) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const searchClauses: Record<string, unknown>[] = cfg.searchFields.map((f) => ({ [f]: rx }));
    if (resource === "billing-records") {
      const cleanedNum = Number(search.replace(/^#/, ""));
      if (Number.isFinite(cleanedNum) && cleanedNum > 0) {
        searchClauses.push({ encounter_id: cleanedNum }, { id: cleanedNum });
      }
      const [matchedUsers, matchedClinics, matchedServices] = await Promise.all([
        User.find({
          $or: [{ first_name: rx }, { last_name: rx }, { email: rx }],
          deleted_at: null,
        })
          .select({ id: 1 })
          .limit(50)
          .lean<Array<{ id: number }>>(),
        Clinic.find({ name: rx, deleted_at: null })
          .select({ id: 1 })
          .limit(30)
          .lean<Array<{ id: number }>>(),
        ClinicsService.find({ name: rx, deleted_at: null })
          .select({ id: 1 })
          .limit(30)
          .lean<Array<{ id: number }>>(),
      ]);
      const muIds = matchedUsers.map((u) => Number(u.id)).filter(Boolean);
      const mcIds = matchedClinics.map((c) => Number(c.id)).filter(Boolean);
      const msIds = matchedServices.map((s) => Number(s.id)).filter(Boolean);
      if (muIds.length) searchClauses.push({ user_id: { $in: muIds } }, { doctor_id: { $in: muIds } });
      if (mcIds.length) searchClauses.push({ clinic_id: { $in: mcIds } });
      if (msIds.length) searchClauses.push({ service_id: { $in: msIds } });
    }
    andConditions.push({ $or: searchClauses });
  }
  if (andConditions.length === 1) Object.assign(query, andConditions[0]);
  else if (andConditions.length > 1) query.$and = andConditions;

  // Optional parent & advance filters matching PHP <x-backend.advance-filter>
  if (sp.get("country_id")) {
    if (["clinics", "doctors", "receptionists", "customers", "multivendors", "pharma"].includes(resource)) {
      query.country = Number(sp.get("country_id"));
    } else {
      query.country_id = Number(sp.get("country_id"));
    }
  }
  if (sp.get("state_id")) {
    if (["clinics", "doctors", "receptionists", "customers", "multivendors", "pharma"].includes(resource)) {
      query.state = Number(sp.get("state_id"));
    } else {
      query.state_id = Number(sp.get("state_id"));
    }
  }
  if (sp.get("city_id")) {
    if (["clinics", "doctors", "receptionists", "customers", "multivendors", "pharma"].includes(resource)) {
      query.city = Number(sp.get("city_id"));
    } else {
      query.city_id = Number(sp.get("city_id"));
    }
  }

  // Hierarchy level filter (main categories vs subcategories) & parent/category filters
  const levelFilter = (sp.get("level") || "").trim();
  if (levelFilter === "main") {
    andConditions.push({ $or: [{ parent_id: null }, { parent_id: 0 }] });
  } else if (levelFilter === "sub") {
    andConditions.push({ parent_id: { $gt: 0 } });
  }
  if (sp.get("parent_id")) {
    const pid = sp.get("parent_id");
    if (pid === "0" || pid === "null") {
      andConditions.push({ $or: [{ parent_id: null }, { parent_id: 0 }] });
    } else {
      query.parent_id = Number(pid);
    }
  }
  if (sp.get("category_id")) {
    const cid = Number(sp.get("category_id"));
    if (resource === "clinics") {
      query.system_service_category = cid;
    } else if (resource === "specializations" || resource === "categories") {
      andConditions.push({ $or: [{ id: cid }, { parent_id: cid }] });
    } else {
      query.category_id = cid;
    }
  }
  if (sp.get("subcategory_id")) {
    query.subcategory_id = Number(sp.get("subcategory_id"));
  }
  if (sp.get("featured") !== null && sp.get("featured") !== "") {
    if (resource === "blogs") query.is_featured = Number(sp.get("featured"));
    else query.featured = Number(sp.get("featured"));
  }
  if (sp.get("type")) {
    query.type = sp.get("type");
  }
  if (sp.get("is_video_consultancy") !== null && sp.get("is_video_consultancy") !== "") {
    query.is_video_consultancy = Number(sp.get("is_video_consultancy"));
  }
  if (sp.get("price_range") && resource === "services") {
    const pr = String(sp.get("price_range")).trim();
    const m = pr.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)$/);
    if (m) {
      query.charges = { $gte: Number(m[1]), $lte: Number(m[2]) };
    } else if (pr.endsWith("+")) {
      const minVal = Number(pr.slice(0, -1));
      if (Number.isFinite(minVal)) query.charges = { $gte: minVal };
    }
  }

  // Vendor & Staff & Mapping filters
  if (sp.get("vendor_id")) {
    const vid = Number(sp.get("vendor_id"));
    if (resource === "doctors") {
      const dProfiles = await Doctor.find({ vendor_id: vid, deleted_at: null })
        .select({ doctor_id: 1 })
        .lean<Array<{ doctor_id?: number }>>();
      const dIds = dProfiles.map((d) => Number(d.doctor_id || 0)).filter(Boolean);
      andConditions.push({ id: { $in: dIds.length ? dIds : [-1] } });
    } else {
      query.vendor_id = vid;
    }
  }
  if (sp.get("clinic_id")) {
    const cid = Number(sp.get("clinic_id"));
    if (resource === "services") {
      const maps = await ClinicServiceMapping.find({ clinic_id: cid, deleted_at: null })
        .select({ service_id: 1 })
        .lean<Array<{ service_id?: number }>>();
      const sIds = maps.map((m) => Number(m.service_id || 0)).filter(Boolean);
      andConditions.push({ id: { $in: sIds.length ? sIds : [-1] } });
    } else if (resource === "doctors") {
      const maps = await DoctorClinicMapping.find({ clinic_id: cid, deleted_at: null })
        .select({ doctor_id: 1 })
        .lean<Array<{ doctor_id?: number }>>();
      const dIds = maps.map((m) => Number(m.doctor_id || 0)).filter(Boolean);
      andConditions.push({ id: { $in: dIds.length ? dIds : [-1] } });
    } else if (resource === "receptionists") {
      const maps = await Receptionist.find({ clinic_id: cid, deleted_at: null })
        .select({ receptionist_id: 1 })
        .lean<Array<{ receptionist_id?: number }>>();
      const rIds = maps.map((m) => Number(m.receptionist_id || 0)).filter(Boolean);
      andConditions.push({ $or: [{ clinic_id: cid }, { id: { $in: rIds.length ? rIds : [-1] } }] });
    } else {
      query.clinic_id = cid;
    }
  }
  if (sp.get("doctor_id")) {
    const did = Number(sp.get("doctor_id"));
    if (resource === "services") {
      const maps = await DoctorServiceMapping.find({ doctor_id: did, deleted_at: null })
        .select({ service_id: 1 })
        .lean<Array<{ service_id?: number }>>();
      const sIds = maps.map((m) => Number(m.service_id || 0)).filter(Boolean);
      andConditions.push({ id: { $in: sIds.length ? sIds : [-1] } });
    } else {
      query.doctor_id = did;
    }
  }
  if (sp.get("user_id")) {
    const uid = Number(sp.get("user_id"));
    if (resource === "bed-allocations") query.patient_id = uid;
    else query.user_id = uid;
  }

  // User verification, ban, and gender filters
  if (sp.get("gender") && cfg.isUserType) query.gender = sp.get("gender");
  if (sp.get("email_verified") !== null && sp.get("email_verified") !== "" && cfg.isUserType) {
    query.email_verified_at = sp.get("email_verified") === "1" ? { $ne: null } : null;
  }
  if (sp.get("is_banned") !== null && sp.get("is_banned") !== "" && cfg.isUserType) {
    query.is_banned = sp.get("is_banned") === "1" ? 1 : { $ne: 1 };
  }

  // Pharma, Bed & Review filters
  if (sp.get("supplier_id")) query.supplier_id = Number(sp.get("supplier_id"));
  if (sp.get("manufacturer_id")) query.manufacturer_id = Number(sp.get("manufacturer_id"));
  if (sp.get("form_id")) query.form_id = Number(sp.get("form_id"));
  if (sp.get("dosage")) {
    query.dosage = new RegExp(String(sp.get("dosage")).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  }
  if (sp.get("batch_no")) {
    query.batch_no = new RegExp(String(sp.get("batch_no")).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  }
  if (sp.get("bed_type_id")) query.bed_type_id = Number(sp.get("bed_type_id"));
  if (sp.get("is_under_maintenance") !== null && sp.get("is_under_maintenance") !== "") {
    query.is_under_maintenance = Number(sp.get("is_under_maintenance"));
  }
  if (sp.get("order_status")) query.order_status = sp.get("order_status");
  if (sp.get("payment_status") !== null && sp.get("payment_status") !== "" && resource !== "billing-records") {
    query.payment_status = sp.get("payment_status");
  }
  if (sp.get("rating") && resource === "reviews") {
    const ratingVal = Number(sp.get("rating"));
    if (Number.isFinite(ratingVal) && ratingVal > 0) {
      query.rating = { $gte: ratingVal, $lt: ratingVal + 1 };
    }
  }
  if (sp.get("is_status") && resource === "requestservices") {
    query.is_status = sp.get("is_status");
  }

  // Re-combine any appended $and conditions from advance filters
  delete query.$and;
  if (andConditions.length === 1) Object.assign(query, andConditions[0]);
  else if (andConditions.length > 1) query.$and = andConditions;

  if (resource === "billing-records") {
    if (sp.get("payment_status") !== null && sp.get("payment_status") !== "") {
      query.payment_status = Number(sp.get("payment_status"));
    }
    if (sp.get("doctor_id")) query.doctor_id = Number(sp.get("doctor_id"));
    if (sp.get("user_id")) query.user_id = Number(sp.get("user_id"));
    if (sp.get("service_id")) query.service_id = Number(sp.get("service_id"));
    const dateFrom = (sp.get("date_from") || "").trim();
    const dateTo = (sp.get("date_to") || "").trim();
    if (dateFrom || dateTo) {
      query.date = {
        ...(dateFrom ? { $gte: dateFrom } : {}),
        ...(dateTo ? { $lte: dateTo } : {}),
      };
    }
  }
  if (["encounters", "bed-allocations", "order-medicines"].includes(resource)) {
    const dateFrom = (sp.get("date_from") || "").trim();
    const dateTo = (sp.get("date_to") || "").trim();
    if (dateFrom || dateTo) {
      const dateCol =
        resource === "encounters"
          ? "encounter_date"
          : resource === "bed-allocations"
          ? "assign_date"
          : "order_date";
      query[dateCol] = {
        ...(dateFrom ? { $gte: dateFrom } : {}),
        ...(dateTo ? { $lte: dateTo } : {}),
      };
    }
  }

  const sortBy = (sp.get("sortBy") || "").trim();
  const sortDir = (sp.get("sortDir") || "") as SortDirection;
  const computedSortFields = new Set([
    "parent_name",
    "category_name",
    "clinic_name",
    "clinic_names",
    "vendor_name",
    "patient_name",
    "doctor_name",
    "link_target_name",
    "bed_type_name",
    "bed_name",
    "supplier_name",
    "medicine_name",
    "form_name",
    "manufacturer_name",
    "service_name",
    "author_name",
    "specialization_name",
    "subcategory_count",
    "doctor_count",
    "commission_names",
    "location",
    "doctor_commission_mode",
    "commission_model",
    "dashboard",
    "tax_summary",
  ]);
  const isComputedSort = Boolean(sortBy && computedSortFields.has(sortBy));
  const nativeSortKey =
    sortBy === "first_name" || (cfg.isUserType && sortBy === "name")
      ? "first_name"
      : sortBy;
  const mongoSort: Record<string, 1 | -1> =
    nativeSortKey && sortDir && !isComputedSort
      ? { [nativeSortKey]: sortDir === "asc" ? 1 : -1, id: -1 }
      : { id: -1 };

  const [total, rows] = await Promise.all([
    cfg.model.countDocuments(query),
    isComputedSort
      ? cfg.model.find(query).sort({ id: -1 }).limit(2000).lean<Array<Record<string, unknown>>>()
      : cfg.model
          .find(query)
          .sort(mongoSort)
          .skip(exportFmt ? 0 : (page - 1) * limit)
          .limit(exportFmt ? 5000 : limit)
          .lean<Array<Record<string, unknown>>>(),
  ]);

  // Strip password hashes & sensitive OAuth tokens from user collections
  let sanitized: Array<Record<string, unknown>> = rows.map((r) => {
    if ("password" in r || "google_access_token" in r || "google2fa_secret" in r) {
      const copy: Record<string, unknown> = { ...r };
      copy.google_meet_connected = isGoogleCalendarTokenConnected(r);
      delete copy.password;
      delete copy.google2fa_secret;
      delete copy.google_access_token;
      return copy;
    }
    return r;
  });

  // Hydrate foreign key display names & media URLs for all relevant modules
  if (
    sanitized.length > 0 &&
    [
      "encounters",
      "bed-allocations",
      "bed-master",
      "billing-records",
      "reviews",
      "order-medicines",
      "services",
      "system-services",
      "specializations",
      "categories",
      "cities",
      "states",
      "medicines",
      "expired-medicines",
      "clinics",
      "customers",
      "doctors",
      "receptionists",
      "pharma",
      "multivendors",
      "suppliers",
      "blogs",
      "sliders",
    ].includes(resource)
  ) {
    const rowIds = sanitized.map((r) => Number(r.id)).filter(Boolean);
    const initialDoctorUsers =
      resource === "services" && rowIds.length
        ? await DoctorServiceMapping.find({ service_id: { $in: rowIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>()
        : [];
    const initialServiceClinics =
      resource === "services" && rowIds.length
        ? await ClinicServiceMapping.find({ service_id: { $in: rowIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>()
        : [];
    const vendorAssignedClinics =
      resource === "multivendors" && rowIds.length
        ? await Clinic.find({ vendor_id: { $in: rowIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>()
        : [];

    const docUserIdsFromProfiles =
      resource === "doctors" && rowIds.length
        ? await Doctor.find({ doctor_id: { $in: rowIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>()
        : [];

    const uIds = Array.from(
      new Set(
        [
          ...sanitized.flatMap((r) => [
            Number(r.user_id || 0),
            Number(r.patient_id || 0),
            Number(r.doctor_id || 0),
            Number(r.vendor_id || 0),
            Number(r.pharma_id || 0),
            Number(r.author_id || 0),
          ]),
          ...initialDoctorUsers.map((m) => Number(m.doctor_id || 0)),
          ...docUserIdsFromProfiles.map((d) => Number(d.vendor_id || 0)),
        ].filter(Boolean)
      )
    );
    const clIds = Array.from(
      new Set(
        [
          ...sanitized.map((r) => Number(r.clinic_id || 0)),
          ...initialServiceClinics.map((m) => Number(m.clinic_id || 0)),
        ].filter(Boolean)
      )
    );
    const btIds = Array.from(new Set(sanitized.map((r) => Number(r.bed_type_id || 0)).filter(Boolean)));
    const bmIds = Array.from(new Set(sanitized.map((r) => Number(r.bed_master_id || 0)).filter(Boolean)));
    const medIds = Array.from(new Set(sanitized.map((r) => Number(r.medicine_id || 0)).filter(Boolean)));
    const supIds = Array.from(new Set(sanitized.map((r) => Number(r.supplier_id || 0)).filter(Boolean)));
    const catIds = Array.from(new Set(sanitized.map((r) => Number(r.category_id || 0)).filter(Boolean)));
    const svcIdsForReviews = ["reviews", "billing-records"].includes(resource)
      ? Array.from(new Set(sanitized.map((r) => Number(r.service_id || 0)).filter(Boolean)))
      : [];
    const billingEncIds =
      resource === "billing-records"
        ? Array.from(new Set(sanitized.map((r) => Number(r.encounter_id || 0)).filter(Boolean)))
        : [];
    const [primaryCurr, invPrefixVal] =
      resource === "billing-records"
        ? await Promise.all([getPrimaryCurrency(), getSetting("inv_prefix", "INV-")])
        : [null, "INV-"];
    const billingEncDocs =
      billingEncIds.length
        ? await PatientEncounter.find({ id: { $in: billingEncIds } })
            .select({ id: 1, appointment_id: 1 })
            .lean<Array<{ id: number; appointment_id?: number }>>()
        : [];
    const encApptMap = new Map(billingEncDocs.map((e) => [Number(e.id), Number(e.appointment_id || 0)]));
    const billingClinicMediaMap =
      resource === "billing-records" && clIds.length
        ? await getMediaMap(/Clinics?$/i, clIds, "file_url")
        : new Map<number, string>();
    const formIds = Array.from(new Set(sanitized.map((r) => Number(r.form_id || 0)).filter(Boolean)));
    const mfgIds = Array.from(new Set(sanitized.map((r) => Number(r.manufacturer_id || 0)).filter(Boolean)));
    const ciIds = Array.from(new Set(sanitized.flatMap((r) => [Number(r.city_id || 0), Number(r.city || 0)]).filter(Boolean)));
    const stIds = Array.from(new Set(sanitized.flatMap((r) => [Number(r.state_id || 0), Number(r.state || 0)]).filter(Boolean)));
    const coIds = Array.from(new Set(sanitized.flatMap((r) => [Number(r.country_id || 0), Number(r.country || 0)]).filter(Boolean)));

    const isMedTable = resource === "medicines" || resource === "expired-medicines";
    const isSysCatTable = resource === "system-services";
    const [
      usersDocs,
      clinicsDocs,
      bedTypesDocs,
      bedMastersDocs,
      medsDocs,
      supDocs,
      catDocs,
      sysCatDocs,
      medCatDocs,
      medFormDocs,
      mfgDocs,
      cityDocs,
      stateDocs,
      countryDocs,
      specDocs,
      reviewSvcDocs,
      docProfiles,
      docMappings,
      recMappings,
      empComms,
      mediaMap,
      relatedUserMediaMap,
    ] = await Promise.all([
      uIds.length ? User.find({ id: { $in: uIds } }).lean<Array<Record<string, unknown>>>() : [],
      clIds.length ? Clinic.find({ id: { $in: clIds } }).lean<Array<Record<string, unknown>>>() : [],
      btIds.length ? BedType.find({ id: { $in: btIds } }).lean<Array<Record<string, unknown>>>() : [],
      bmIds.length ? BedMaster.find({ id: { $in: bmIds } }).lean<Array<Record<string, unknown>>>() : [],
      medIds.length ? Medicine.find({ id: { $in: medIds } }).lean<Array<Record<string, unknown>>>() : [],
      supIds.length ? Supplier.find({ id: { $in: supIds } }).lean<Array<Record<string, unknown>>>() : [],
      !isMedTable && !isSysCatTable && catIds.length ? ClinicsCategory.find({ id: { $in: catIds } }).lean<Array<Record<string, unknown>>>() : [],
      isSysCatTable && catIds.length ? SystemServiceCategory.find({ id: { $in: catIds } }).lean<Array<Record<string, unknown>>>() : [],
      isMedTable && catIds.length ? MedicineCategory.find({ id: { $in: catIds } }).lean<Array<Record<string, unknown>>>() : [],
      formIds.length ? MedicineForm.find({ id: { $in: formIds } }).lean<Array<Record<string, unknown>>>() : [],
      mfgIds.length ? Manufacturer.find({ id: { $in: mfgIds } }).lean<Array<Record<string, unknown>>>() : [],
      ciIds.length ? City.find({ id: { $in: ciIds } }).lean<Array<Record<string, unknown>>>() : [],
      stIds.length ? State.find({ id: { $in: stIds } }).lean<Array<Record<string, unknown>>>() : [],
      coIds.length ? Country.find({ id: { $in: coIds } }).lean<Array<Record<string, unknown>>>() : [],
      resource === "clinics" ? SystemServiceCategory.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>() : [],
      svcIdsForReviews.length ? ClinicsService.find({ id: { $in: svcIdsForReviews } }).lean<Array<Record<string, unknown>>>() : [],
      docUserIdsFromProfiles,
      resource === "doctors" ? DoctorClinicMapping.find({ doctor_id: { $in: rowIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>() : [],
      resource === "receptionists" ? Receptionist.find({ receptionist_id: { $in: rowIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>() : [],
      ["doctors", "pharma"].includes(resource)
        ? EmployeeCommission.find({ employee_id: { $in: rowIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>()
        : [],
      resource === "clinics"
        ? getMediaMap(/Clinics?$/i, rowIds, "file_url")
        : resource === "services"
        ? getMediaMap("ClinicsService", rowIds, "file_url")
        : resource === "categories"
        ? getMediaMap(/ClinicsCategory$/i, rowIds, "file_url")
        : resource === "specializations"
        ? getMediaMap(/SystemServiceCategory$/i, rowIds, "file_url")
        : resource === "system-services"
        ? getMediaMap(/SystemService$/i, rowIds, "file_url")
        : resource === "sliders"
        ? getMediaMap(/Slider$/i, rowIds, "file_url")
        : resource === "suppliers"
        ? getMediaMap(/Supplier$/i, rowIds, "file_url")
        : resource === "blogs"
        ? getMediaMap(/Blog$/i, rowIds, "blog_attachment")
        : ["customers", "doctors", "receptionists", "pharma", "multivendors"].includes(resource)
        ? getMediaMap("User", rowIds)
        : new Map<number, string>(),
      ["billing-records", "reviews", "encounters"].includes(resource) && uIds.length
        ? getMediaMap("User", uIds)
        : new Map<number, string>(),
    ]);

    const overrideCommIdsForClinics =
      resource === "clinics"
        ? Array.from(new Set(rows.map((r) => Number(r.override_commission_id || 0)).filter(Boolean)))
        : [];
    const commIdsForEmp = Array.from(
      new Set([
        ...empComms.map((ec) => Number(ec.commission_id || 0)).filter(Boolean),
        ...overrideCommIdsForClinics,
      ])
    );
    const commDocsForEmp = commIdsForEmp.length
      ? await Commission.find({ id: { $in: commIdsForEmp }, deleted_at: null }).lean<Array<Record<string, unknown>>>()
      : [];
    const commTitleMap = new Map(
      commDocsForEmp.map((c) => [
        Number(c.id),
        `${String(c.title || "Commission")} (${c.commission_type === "fixed" ? String(c.commission_value || 0) : `${c.commission_value || 0}%`})`,
      ])
    );

    // Fetch clinic names mapped via DoctorClinicMapping / Receptionist / vendorAssignedClinics
    const mappedClinicIds = Array.from(
      new Set([
        ...docMappings.map((m) => Number(m.clinic_id || 0)),
        ...recMappings.map((m) => Number(m.clinic_id || 0)),
        ...vendorAssignedClinics.map((c) => Number(c.id || 0)),
      ].filter((cid) => cid > 0 && !clIds.includes(cid)))
    );
    const extraClinics = mappedClinicIds.length
      ? await Clinic.find({ id: { $in: mappedClinicIds } }).lean<Array<Record<string, unknown>>>()
      : [];

    const uMap = new Map(usersDocs.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
    const uEmailMap = new Map(usersDocs.map((u) => [Number(u.id), String(u.email || "")]));
    const uObjMap = new Map(usersDocs.map((u) => [Number(u.id), u]));
    const clObjMap = new Map([...clinicsDocs, ...extraClinics].map((c) => [Number(c.id), c]));
    const clMap = new Map([...clinicsDocs, ...extraClinics].map((c) => [Number(c.id), String(c.name || "")]));
    const btMap = new Map(bedTypesDocs.map((b) => [Number(b.id), String(b.type || "")]));
    const bmMap = new Map(bedMastersDocs.map((b) => [Number(b.id), String(b.bed || "")]));
    const medMap = new Map(medsDocs.map((m) => [Number(m.id), String(m.name || "")]));
    const supMap = new Map(supDocs.map((s) => [Number(s.id), `${s.first_name || ""} ${s.last_name || ""}`.trim()]));
    const catMap = new Map(catDocs.map((c) => [Number(c.id), String(c.name || "")]));
    const sysCatMap = new Map(sysCatDocs.map((c) => [Number(c.id), String(c.name || "")]));
    const medCatMap = new Map(medCatDocs.map((c) => [Number(c.id), String(c.name || "")]));
    const medFormMap = new Map(medFormDocs.map((f) => [Number(f.id), String(f.name || "")]));
    const mfgMap = new Map(mfgDocs.map((m) => [Number(m.id), String(m.name || "")]));
    const ciMap = new Map(cityDocs.map((c) => [Number(c.id), String(c.name || "")]));
    const stMap = new Map(stateDocs.map((s) => [Number(s.id), String(s.name || "")]));
    const coMap = new Map(countryDocs.map((c) => [Number(c.id), String(c.name || "")]));
    const specMap = new Map(specDocs.map((s) => [Number(s.id), String(s.name || "")]));
    const revSvcMap = new Map(reviewSvcDocs.map((s) => [Number(s.id), String(s.name || "")]));
    const docProfileMap = new Map(docProfiles.map((d) => [Number(d.doctor_id), d]));
    const docClinicMultiMap = new Map<number, number[]>();
    for (const m of docMappings) {
      const did = Number(m.doctor_id || 0);
      const cid = Number(m.clinic_id || 0);
      if (did && cid) {
        const list = docClinicMultiMap.get(did) || [];
        if (!list.includes(cid)) list.push(cid);
        docClinicMultiMap.set(did, list);
      }
    }
    const recClinicMap = new Map(recMappings.map((m) => [Number(m.receptionist_id), Number(m.clinic_id)]));
    const svcClinicMultiMap = new Map<number, number[]>();
    for (const m of initialServiceClinics) {
      const sid = Number(m.service_id || 0);
      const cid = Number(m.clinic_id || 0);
      if (sid && cid) {
        const list = svcClinicMultiMap.get(sid) || [];
        if (!list.includes(cid)) list.push(cid);
        svcClinicMultiMap.set(sid, list);
      }
    }
    const svcDocMultiMap = new Map<number, number[]>();
    for (const m of initialDoctorUsers) {
      const sid = Number(m.service_id || 0);
      const did = Number(m.doctor_id || 0);
      if (sid && did) {
        const list = svcDocMultiMap.get(sid) || [];
        if (!list.includes(did)) list.push(did);
        svcDocMultiMap.set(sid, list);
      }
    }
    const vendorClinicMultiMap = new Map<number, number[]>();
    for (const c of vendorAssignedClinics) {
      const vid = Number(c.vendor_id || 0);
      const cid = Number(c.id || 0);
      if (vid && cid) {
        const list = vendorClinicMultiMap.get(vid) || [];
        if (!list.includes(cid)) list.push(cid);
        vendorClinicMultiMap.set(vid, list);
      }
    }
    const empCommMultiMap = new Map<number, number[]>();
    for (const ec of empComms) {
      const eid = Number(ec.employee_id || 0);
      const cid = Number(ec.commission_id || 0);
      if (eid && cid) {
        const list = empCommMultiMap.get(eid) || [];
        if (!list.includes(cid)) list.push(cid);
        empCommMultiMap.set(eid, list);
      }
    }

    // Hydrate Parent Categories & Child Subcategories for categories / specializations, plus App Banner link targets
    const parentIdsNeeded =
      resource === "specializations" || resource === "categories"
        ? Array.from(new Set(sanitized.map((r) => Number(r.parent_id || 0)).filter(Boolean)))
        : [];
    const sliderCatIds =
      resource === "sliders"
        ? Array.from(new Set(sanitized.filter((r) => String(r.type) === "category").map((r) => Number(r.link_id || 0)).filter(Boolean)))
        : [];
    const sliderSvcIds =
      resource === "sliders"
        ? Array.from(new Set(sanitized.filter((r) => String(r.type) === "service").map((r) => Number(r.link_id || 0)).filter(Boolean)))
        : [];
    const sliderClinicIds =
      resource === "sliders"
        ? Array.from(new Set(sanitized.filter((r) => String(r.type) === "clinic").map((r) => Number(r.link_id || 0)).filter(Boolean)))
        : [];

    const [
      specParents,
      specChildren,
      catParents,
      catChildren,
      sliderCats,
      sliderClinSvcs,
      sliderSysSvcs,
      sliderClinics,
    ] = await Promise.all([
      resource === "specializations" && parentIdsNeeded.length
        ? SystemServiceCategory.find({ id: { $in: parentIdsNeeded }, deleted_at: null })
            .select("id name")
            .lean<Array<Record<string, unknown>>>()
        : [],
      resource === "specializations" && rowIds.length
        ? SystemServiceCategory.find({ parent_id: { $in: rowIds }, deleted_at: null })
            .select("id name parent_id status slug")
            .sort({ id: 1 })
            .lean<Array<Record<string, unknown>>>()
        : [],
      resource === "categories" && parentIdsNeeded.length
        ? ClinicsCategory.find({ id: { $in: parentIdsNeeded }, deleted_at: null })
            .select("id name")
            .lean<Array<Record<string, unknown>>>()
        : [],
      resource === "categories" && rowIds.length
        ? ClinicsCategory.find({ parent_id: { $in: rowIds }, deleted_at: null })
            .select("id name parent_id status slug")
            .sort({ id: 1 })
            .lean<Array<Record<string, unknown>>>()
        : [],
      sliderCatIds.length
        ? ClinicsCategory.find({ id: { $in: sliderCatIds }, deleted_at: null }).select("id name").lean<Array<Record<string, unknown>>>()
        : [],
      sliderSvcIds.length
        ? ClinicsService.find({ id: { $in: sliderSvcIds }, deleted_at: null }).select("id name").lean<Array<Record<string, unknown>>>()
        : [],
      sliderSvcIds.length
        ? SystemService.find({ id: { $in: sliderSvcIds }, deleted_at: null }).select("id name").lean<Array<Record<string, unknown>>>()
        : [],
      sliderClinicIds.length
        ? Clinic.find({ id: { $in: sliderClinicIds }, deleted_at: null }).select("id name").lean<Array<Record<string, unknown>>>()
        : [],
    ]);

    const childIdsAll = [...specChildren, ...catChildren].map((c) => Number(c.id)).filter(Boolean);
    const childMediaMap =
      childIdsAll.length > 0
        ? resource === "specializations"
          ? await getMediaMap(/SystemServiceCategory$/i, childIdsAll, "file_url")
          : resource === "categories"
          ? await getMediaMap(/ClinicsCategory$/i, childIdsAll, "file_url")
          : new Map<number, string>()
        : new Map<number, string>();

    const hierarchyParentMap = new Map(
      [...specParents, ...catParents].map((p) => [Number(p.id), String(p.name || "")])
    );
    const childrenByParentMap = new Map<number, Array<{ id: number; name: string; status: number; slug: string; file_url: string }>>();
    for (const c of [...specChildren, ...catChildren]) {
      const pid = Number(c.parent_id || 0);
      if (!pid) continue;
      const arr = childrenByParentMap.get(pid) || [];
      arr.push({
        id: Number(c.id),
        name: String(c.name || ""),
        status: Number(c.status ?? 1),
        slug: String(c.slug || ""),
        file_url: resolveAssetOrNull(c.file_url) || childMediaMap.get(Number(c.id)) || "",
      });
      childrenByParentMap.set(pid, arr);
    }

    const sliderCatMap = new Map(sliderCats.map((c) => [Number(c.id), String(c.name || "")]));
    const sliderSvcMap = new Map(
      [...sliderSysSvcs, ...sliderClinSvcs].map((s) => [Number(s.id), String(s.name || "")])
    );
    const sliderClinicMap = new Map(sliderClinics.map((c) => [Number(c.id), String(c.name || "")]));

    sanitized = sanitized.map((r) => {
      const rid = Number(r.id);
      const uid = Number(r.patient_id || r.user_id || 0);
      const docProf = docProfileMap.get(rid);
      const resolvedVendorId = Number(docProf?.vendor_id ?? r.vendor_id ?? 0);
      const mappedSvcClinics = resource === "services" ? svcClinicMultiMap.get(rid) || [] : [];
      const mappedVendorClinics = resource === "multivendors" ? vendorClinicMultiMap.get(rid) || [] : [];
      const mappedDocClinics = resource === "doctors" ? docClinicMultiMap.get(rid) || [] : [];
      const allClinicIds = Array.from(
        new Set(
          [
            ...(mappedSvcClinics.length ? mappedSvcClinics : []),
            ...(mappedVendorClinics.length ? mappedVendorClinics : []),
            ...(mappedDocClinics.length ? mappedDocClinics : []),
            ...(r.clinic_id ? [Number(r.clinic_id)] : []),
            ...(recClinicMap.get(rid) ? [recClinicMap.get(rid)!] : []),
          ].filter(Boolean)
        )
      );
      const clinicNames = allClinicIds.map((cid) => clMap.get(cid) || `Clinic #${cid}`);
      const resolvedClinicId = allClinicIds[0] || 0;

      const mappedSvcDocs = resource === "services" ? svcDocMultiMap.get(rid) || [] : [];
      const did = Number(r.doctor_id || mappedSvcDocs[0] || 0);
      const svcDocNames = mappedSvcDocs.map((d) => (uMap.get(d) ? `Dr. ${uMap.get(d)}` : `Doctor #${d}`));

      const cityVal = Number(r.city_id || r.city || 0);
      const stateVal = Number(r.state_id || r.state || 0);
      const countryVal = Number(r.country_id || r.country || 0);
      const medImg = mediaMap.get(rid);
      const resolvedFileUrl = resolveAssetOrNull(r.file_url) || medImg || "";
      const isUserRes = ["customers", "doctors", "receptionists", "pharma", "multivendors"].includes(resource);
      const profileImage = isUserRes
        ? normalizeUserAvatar(medImg || r.file_url || r.profile_image || r.avatar)
        : undefined;
      const empCids = empCommMultiMap.get(rid) || [];
      const empCNames = empCids.map((cid) => commTitleMap.get(cid) || `Commission #${cid}`);

      const relPatientObj = uid ? uObjMap.get(uid) : undefined;
      const relDoctorObj = did ? uObjMap.get(did) : undefined;
      const patientImage = uid
        ? normalizeUserAvatar(relatedUserMediaMap.get(uid) || relPatientObj?.file_url || relPatientObj?.avatar)
        : undefined;
      const doctorImage = did
        ? normalizeUserAvatar(relatedUserMediaMap.get(did) || relDoctorObj?.file_url || relDoctorObj?.avatar)
        : undefined;

      return {
        ...r,
        ...(uid
          ? {
              patient_name: uMap.get(uid) || `Patient #${uid}`,
              patient_email: uEmailMap.get(uid) || "",
              ...(patientImage ? { patient_image: patientImage } : {}),
            }
          : {}),
        ...(did
          ? {
              doctor_id: did,
              doctor_name: uMap.get(did) ? `Dr. ${uMap.get(did)}` : `Doctor #${did}`,
              doctor_email: uEmailMap.get(did) || "",
              ...(doctorImage ? { doctor_image: doctorImage } : {}),
            }
          : {}),
        ...(resource === "services"
          ? { doctor_ids: mappedSvcDocs, doctor_count: mappedSvcDocs.length, doctor_names: svcDocNames }
          : {}),
        ...(resource === "reviews" && r.service_id
          ? { service_name: revSvcMap.get(Number(r.service_id)) || `Service #${r.service_id}` }
          : {}),
        ...(resource === "billing-records"
          ? {
              service_name:
                String(r.service_name || "").trim() ||
                (r.service_id ? revSvcMap.get(Number(r.service_id)) || `Service #${r.service_id}` : "-"),
              appointment_id: Number(r.appointment_id || encApptMap.get(Number(r.encounter_id || 0)) || 0) || null,
              clinic_image:
                billingClinicMediaMap.get(resolvedClinicId) ||
                resolveAssetOrNull(clObjMap.get(resolvedClinicId)?.file_url) ||
                "",
              currency_symbol: primaryCurr?.currency_symbol || "₦",
              inv_prefix: invPrefixVal || "INV-",
            }
          : {}),
        ...(resource === "blogs" && r.author_id
          ? { author_name: uMap.get(Number(r.author_id)) || `User #${r.author_id}` }
          : {}),
        ...(resolvedVendorId
          ? { vendor_id: resolvedVendorId, vendor_name: uMap.get(resolvedVendorId) || `Admin #${resolvedVendorId}` }
          : {}),
        ...(resource === "clinics" && r.system_service_category
          ? {
              specialization_name:
                specMap.get(Number(r.system_service_category)) || String(r.system_service_category),
            }
          : {}),
        ...(resource === "clinics" && r.override_commission_id
          ? {
              override_commission_name:
                commTitleMap.get(Number(r.override_commission_id)) || `Plan #${r.override_commission_id}`,
            }
          : {}),
        ...(r.pharma_id ? { pharma_name: uMap.get(Number(r.pharma_id)) || `Pharma #${r.pharma_id}` } : {}),
        ...(allClinicIds.length
          ? {
              clinic_id: resolvedClinicId,
              clinic_ids: allClinicIds,
              clinic_names: clinicNames,
              clinic_name: clinicNames.join(", "),
            }
          : {}),
        ...(docProf
          ? {
              experience: docProf.experience || "",
              Signature: docProf.Signature || "",
              description: docProf.Description || "",
            }
          : {}),
        ...(empCids.length
          ? {
              commission_id: empCids[0],
              commission_ids: empCids,
              commission_names: empCNames,
            }
          : { commission_ids: [], commission_names: [] }),
        ...(resolvedFileUrl
          ? { file_url: resolvedFileUrl }
          : resource === "clinics"
          ? { file_url: "/img/default.webp" }
          : {}),
        ...(profileImage ? { profile_image: profileImage } : {}),
        ...(r.bed_type_id ? { bed_type_name: btMap.get(Number(r.bed_type_id)) || `Type #${r.bed_type_id}` } : {}),
        ...(r.bed_master_id ? { bed_name: bmMap.get(Number(r.bed_master_id)) || `Bed #${r.bed_master_id}` } : {}),
        ...(r.medicine_id ? { medicine_name: medMap.get(Number(r.medicine_id)) || `Medicine #${r.medicine_id}` } : {}),
        ...(r.supplier_id ? { supplier_name: supMap.get(Number(r.supplier_id)) || `Supplier #${r.supplier_id}` } : {}),
        ...(r.category_id
          ? {
              category_name:
                (isMedTable
                  ? medCatMap.get(Number(r.category_id))
                  : isSysCatTable
                  ? sysCatMap.get(Number(r.category_id))
                  : catMap.get(Number(r.category_id))) || `Category #${r.category_id}`,
            }
          : {}),
        ...(r.form_id ? { form_name: medFormMap.get(Number(r.form_id)) || `Form #${r.form_id}` } : {}),
        ...(r.manufacturer_id
          ? { manufacturer_name: mfgMap.get(Number(r.manufacturer_id)) || `Mfg #${r.manufacturer_id}` }
          : {}),
        ...(cityVal ? { city_name: ciMap.get(cityVal) || `City #${cityVal}` } : {}),
        ...(stateVal ? { state_name: stMap.get(stateVal) || `State #${stateVal}` } : {}),
        ...(countryVal ? { country_name: coMap.get(countryVal) || `Country #${countryVal}` } : {}),
        ...(resource === "specializations" || resource === "categories"
          ? {
              parent_name: r.parent_id ? hierarchyParentMap.get(Number(r.parent_id)) || `Parent #${r.parent_id}` : null,
              subcategories: childrenByParentMap.get(rid) || [],
              subcategory_count: (childrenByParentMap.get(rid) || []).length,
            }
          : {}),
        ...(resource === "sliders"
          ? {
              link_target_name:
                String(r.type) === "category" && r.link_id
                  ? sliderCatMap.get(Number(r.link_id)) || `Category #${r.link_id}`
                  : String(r.type) === "service" && r.link_id
                  ? sliderSvcMap.get(Number(r.link_id)) || `Service #${r.link_id}`
                  : String(r.type) === "clinic" && r.link_id
                  ? sliderClinicMap.get(Number(r.link_id)) || `Clinic #${r.link_id}`
                  : "-",
            }
          : {}),
      };
    });
  }

  if (isComputedSort && sortBy && sortDir) {
    sanitized = sortRecords(sanitized, sortBy, sortDir);
    if (!exportFmt) {
      sanitized = sanitized.slice((page - 1) * limit, page * limit);
    }
  }

  // Export CSV / XLSX
  if (exportFmt === "csv" || exportFmt === "xlsx") {
    const sampleKeys = sanitized.length
      ? Object.keys(sanitized[0]).filter((k) => !k.startsWith("_") && k !== "password")
      : ["id"];
    const exp = await buildExportBuffer({
      sheetName: resource,
      columns: sampleKeys.slice(0, 12).map((k) => ({ key: k, header: k.toUpperCase() })),
      rows: sanitized,
      format: exportFmt,
    });
    return new NextResponse(new Uint8Array(exp.buffer), {
      headers: {
        "Content-Type": exp.contentType,
        "Content-Disposition": `attachment; filename="MedicsOnline-${resource}.${exp.extension}"`,
      },
    });
  }

  return NextResponse.json({
    status: true,
    data: sanitized,
    pagination: {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    },
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  const { resource } = await context.params;
  const cfg = RESOURCES[resource];
  if (!cfg) return NextResponse.json({ status: false, message: "Unknown resource" }, { status: 404 });

  await connectDB();
  if (resource === "onboard-screens") {
    await ensureDefaultOnboardScreens();
  }
  const scope = await resolveTenantScope(user);
  const body = await request.json();

  // Handle Bulk Actions (delete / status_update)
  if (body._action === "bulk") {
    const needed = body.bulk_type === "delete" ? "delete" : "edit";
    if (!hasResourcePermission(user, resource, needed)) {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }
    const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
    if (!ids.length) return NextResponse.json({ status: false, message: "No rows selected." }, { status: 422 });
    const targetRows = await cfg.model.find({ id: { $in: ids } }).lean<Array<Record<string, unknown>>>();
    for (const r of targetRows) {
      if (!(await assertRecordTenantAccess(resource, r, scope, user))) {
        return NextResponse.json({ status: false, message: "Forbidden: record outside tenant scope." }, { status: 403 });
      }
    }
    if (body.bulk_type === "delete") {
      if (cfg.hasSoftDelete) {
        await cfg.model.updateMany({ id: { $in: ids } }, { $set: { deleted_at: new Date(), deleted_by: user.id } });
      } else {
        await cfg.model.deleteMany({ id: { $in: ids } });
      }
    } else if (body.bulk_type === "change-status") {
      await cfg.model.updateMany({ id: { $in: ids } }, { $set: { status: Number(body.status ?? 1), updated_at: new Date() } });
    }
    if (resource === "taxes") {
      await syncAllInclusiveTaxServices();
    }
    return NextResponse.json({ status: true, message: "Bulk action completed." });
  }

  // Handle Status / Maintenance / Approve / Decline / Add-Stock / Reply / Password Change / Ban
  if (
    [
      "toggle_status",
      "approve_clinic",
      "toggle_ban",
      "toggle_maintenance",
      "add_stock",
      "change_password",
      "verify_user",
      "reply_incidence",
      "approve_request",
      "decline_request",
    ].includes(
      String(body._action || "")
    )
  ) {
    if (!hasResourcePermission(user, resource, "edit")) {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }
    const existingRow = await cfg.model.findOne({ id: Number(body.id) }).lean<Record<string, unknown>>();
    if (!(await assertRecordTenantAccess(resource, existingRow, scope, user))) {
      return NextResponse.json({ status: false, message: "Forbidden: record outside tenant scope." }, { status: 403 });
    }
  }

  if (body._action === "toggle_ban" && cfg.isUserType) {
    const banned = Number(body.is_banned ?? 0) === 1 ? 1 : 0;
    await User.updateOne({ id: Number(body.id) }, { $set: { is_banned: banned, updated_at: new Date(), updated_by: user.id } });
    return NextResponse.json({ status: true, message: banned === 1 ? "User blocked." : "User unblocked." });
  }

  if (body._action === "toggle_status" || body._action === "approve_clinic") {
    const targetId = Number(body.id);
    const nextStatus = body._action === "approve_clinic" ? 1 : Number(body.status);
    if (resource === "clinics" && nextStatus === 1 && scope.isVendor && !scope.isSuperAdmin) {
      const currentClinic = await Clinic.findOne({ id: targetId }).lean<{ status?: number }>();
      if (Number(currentClinic?.status || 0) === 0) {
        return NextResponse.json(
          { status: false, message: "Only Super Admin can approve pending clinics." },
          { status: 403 }
        );
      }
    }
    const prevClinic =
      resource === "clinics"
        ? await Clinic.findOne({ id: targetId }).lean<{ id: number; name?: string; status?: number; vendor_id?: number }>()
        : null;
    await cfg.model.updateOne(
      { id: targetId },
      { $set: { status: nextStatus, updated_at: new Date(), updated_by: user.id } }
    );
    if (resource === "taxes") {
      await syncAllInclusiveTaxServices();
    }
    if (resource === "clinics") {
      clearFrontendDataCache();
      clearSettingsCache();
      if (nextStatus === 1 && Number(prevClinic?.status || 0) !== 1 && prevClinic) {
        await dispatchNotification({
          type: "clinic_approved",
          recipientUserIds: prevClinic.vendor_id ? [Number(prevClinic.vendor_id)] : undefined,
          includeTemplateRoles: true,
          variables: {
            id: targetId,
            clinic_id: targetId,
            clinic_name: String(prevClinic.name || ""),
            vendor_id: Number(prevClinic.vendor_id || 0),
          },
        });
      }
    }
    return NextResponse.json({
      status: true,
      message: body._action === "approve_clinic" ? "Clinic approved and activated." : "Status updated.",
    });
  }

  if (body._action === "toggle_maintenance" && resource === "bed-master") {
    await BedMaster.updateOne(
      { id: Number(body.id) },
      { $set: { is_under_maintenance: Number(body.is_under_maintenance), updated_at: new Date() } }
    );
    return NextResponse.json({ status: true, message: "Maintenance status updated." });
  }

  if (body._action === "add_stock" && resource === "medicines") {
    const qty = Number(body.quantity || 0);
    const medId = Number(body.id);
    await Medicine.updateOne({ id: medId }, { $inc: { quntity: qty }, $set: { updated_at: new Date() } });
    await createWithAutoId(StockLog, "stock_logs", {
      medicine_id: medId,
      quantity: qty,
      action: "add",
      note: String(body.note || "Stock added"),
      created_by: user.id,
    });
    return NextResponse.json({ status: true, message: `Added ${qty} units to stock.` });
  }

  if (body._action === "change_password" && cfg.isUserType) {
    const newPwd = String(body.password || "");
    if (newPwd.length < 8) return NextResponse.json({ status: false, message: "Min 8 characters." }, { status: 422 });
    await User.updateOne({ id: Number(body.id) }, { $set: { password: await hashPassword(newPwd), updated_at: new Date() } });
    return NextResponse.json({ status: true, message: "Password updated." });
  }

  if (body._action === "verify_user" && cfg.isUserType) {
    const targetId = Number(body.id);
    const targetUser = await User.findOne({ id: targetId }).lean<{
      id: number;
      first_name?: string;
      last_name?: string;
      email?: string;
      user_type?: string;
      clinic_id?: number | null;
    }>();
    await User.updateOne(
      { id: targetId },
      { $set: { email_verified_at: new Date(), status: 1, updated_at: new Date(), updated_by: user.id } }
    );
    if (targetUser && (targetUser.user_type === "vendor" || resource === "multivendors")) {
      await Clinic.updateMany(
        { vendor_id: targetId, status: 0, deleted_at: null },
        { $set: { status: 1, updated_at: new Date(), updated_by: user.id } }
      );
      if (!targetUser.clinic_id) {
        const firstClinic = await Clinic.findOne({ vendor_id: targetId, deleted_at: null })
          .sort({ id: 1 })
          .lean<{ id?: number }>();
        if (firstClinic?.id) {
          await User.updateOne({ id: targetId }, { $set: { clinic_id: Number(firstClinic.id) } });
        }
      }
      clearFrontendDataCache();
    }
    clearAuthCache(targetId);
    if (targetUser) {
      const fullName = `${targetUser.first_name || ""} ${targetUser.last_name || ""}`.trim();
      await dispatchNotification({
        type: "vendor_verified",
        recipientUserIds: [targetId],
        variables: {
          id: targetId,
          user_id: targetId,
          user_name: fullName || targetUser.email || `User #${targetId}`,
          user_type_label:
            targetUser.user_type === "vendor"
              ? "Clinic Admin"
              : String(targetUser.user_type || "Staff"),
        },
      });
    }
    return NextResponse.json({ status: true, message: "User verified & activated." });
  }

  if (body._action === "reply_incidence" && resource === "incidences") {
    if (!scope.isSuperAdmin) {
      return NextResponse.json({ status: false, message: "Only Super Admin can reply to incidence reports." }, { status: 403 });
    }
    const incId = Number(body.id);
    const incDoc = await Incidence.findOne({ id: incId }).lean<Record<string, unknown>>();
    await Incidence.updateOne(
      { id: incId },
      {
        $set: {
          reply: String(body.reply || ""),
          incident_type: Number(body.incident_type || 2),
          updated_at: new Date(),
        },
      }
    );
    if (incDoc?.user_id) {
      await dispatchNotification({
        type: "incidence_reply",
        recipientUserIds: [Number(incDoc.user_id)],
        variables: {
          id: incId,
          incidence_id: incId,
          user_id: Number(incDoc.user_id),
          title: String(incDoc.title || ""),
          reply: String(body.reply || ""),
        },
      });
    }
    return NextResponse.json({ status: true, message: "Reply saved." });
  }

  if (body._action === "approve_request" && resource === "requestservices") {
    if (!scope.isSuperAdmin) {
      return NextResponse.json({ status: false, message: "Only Super Admin can approve service requests." }, { status: 403 });
    }
    const reqDoc = await RequestService.findOne({ id: Number(body.id) }).lean<Record<string, unknown>>();
    if (reqDoc) {
      await RequestService.updateOne({ id: Number(body.id) }, { $set: { is_status: "accept", status: 1 } });
      await createWithAutoId(SystemService, "system_service", {
        name: reqDoc.name,
        description: reqDoc.description,
        category_id: 1,
        type: reqDoc.type || "in_clinic",
        status: 1,
      });
      if (reqDoc.vendor_id) {
        await dispatchNotification({
          type: "accept_request_service",
          recipientUserIds: [Number(reqDoc.vendor_id)],
          variables: {
            id: Number(reqDoc.id),
            request_id: Number(reqDoc.id),
            vendor_id: Number(reqDoc.vendor_id),
            service_requested: String(reqDoc.name || ""),
            request_date: reqDoc.created_at ? new Date(String(reqDoc.created_at)).toISOString().slice(0, 10) : "",
          },
        });
      }
    }
    return NextResponse.json({ status: true, message: "Service request approved & added to System Services." });
  }

  if (body._action === "decline_request" && resource === "requestservices") {
    if (!scope.isSuperAdmin) {
      return NextResponse.json({ status: false, message: "Only Super Admin can decline service requests." }, { status: 403 });
    }
    const reqDoc = await RequestService.findOne({ id: Number(body.id) }).lean<Record<string, unknown>>();
    await RequestService.updateOne({ id: Number(body.id) }, { $set: { is_status: "decline", status: 0 } });
    if (reqDoc?.vendor_id) {
      await dispatchNotification({
        type: "reject_request_service",
        recipientUserIds: [Number(reqDoc.vendor_id)],
        variables: {
          id: Number(reqDoc.id),
          request_id: Number(reqDoc.id),
          vendor_id: Number(reqDoc.vendor_id),
          service_requested: String(reqDoc.name || ""),
          request_date: reqDoc.created_at ? new Date(String(reqDoc.created_at)).toISOString().slice(0, 10) : "",
        },
      });
    }
    return NextResponse.json({ status: true, message: "Service request declined." });
  }

  // Standard Create — verify add permission + sanitize empty strings on numeric/ID fields
  if (!hasResourcePermission(user, resource, "add")) {
    return NextResponse.json({ status: false, message: "Forbidden: missing add permission." }, { status: 403 });
  }
  const payload: Record<string, unknown> = { ...(cfg.baseFilter || {}), ...body, created_by: user.id };
  delete payload._action;
  for (const [k, v] of Object.entries(payload)) {
    if (v === "" && (k.endsWith("_id") || ["charges", "capacity", "duration_min", "time_slot", "discount_value", "advance_payment_amount", "service_amount", "bed_charges", "final_total_amount", "total_amount", "quantity", "quntity", "purchase_price", "selling_price", "re_order_level", "commission_value", "value", "charge", "category", "form", "manufacturer", "supplier", "country", "state", "city"].includes(k))) {
      payload[k] = null;
    } else if (typeof v === "string" && v.trim() !== "" && !isNaN(Number(v)) && (k.endsWith("_id") || ["charges", "capacity", "duration_min", "time_slot", "discount_value", "advance_payment_amount", "service_amount", "bed_charges", "final_total_amount", "total_amount", "quantity", "quntity", "purchase_price", "selling_price", "re_order_level", "commission_value", "value", "charge", "payment_status", "category", "form", "manufacturer", "supplier", "country", "state", "city"].includes(k))) {
      payload[k] = Number(v);
    }
  }

  const validationError = await validateBeforeCrudWrite(resource, payload, cfg.isUserType);
  if (validationError) {
    return NextResponse.json({ status: false, message: validationError }, { status: 422 });
  }

  if (resource === "clinics") {
    payload.slug = slugify(String(payload.slug || payload.name || ""));
    payload.vendor_id = scope.isVendor ? user.id : Number(payload.vendor_id || user.id);
    if (scope.isVendor && !scope.isSuperAdmin) {
      // Clinic Partner submissions require Super Admin approval before appearing on public storefront
      payload.status = 0;
    }
    const commMode = String(payload.doctor_commission_mode || "per_doctor");
    payload.doctor_commission_mode = ["per_doctor", "hospital_override", "salaried_zero"].includes(commMode)
      ? commMode
      : "per_doctor";
    if (payload.doctor_commission_mode !== "hospital_override") {
      payload.override_commission_id = null;
    }
    if (payload.doctor_commission_mode === "salaried_zero") {
      payload.doctor_payout_responsibility = "platform_escrow";
    }
    if (payload.latitude !== undefined && payload.latitude !== null) payload.latitude = String(payload.latitude);
    if (payload.longitude !== undefined && payload.longitude !== null) payload.longitude = String(payload.longitude);
    if (payload.system_service_category !== undefined && payload.system_service_category !== null && String(payload.system_service_category).trim() !== "") {
      const n = Number(payload.system_service_category);
      if (Number.isFinite(n) && n > 0) {
        payload.system_service_category = n;
      } else {
        const specDoc = await SystemServiceCategory.findOne({
          name: new RegExp(`^${String(payload.system_service_category).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
        }).lean<{ id: number }>();
        payload.system_service_category = specDoc?.id ? Number(specDoc.id) : null;
      }
    } else {
      payload.system_service_category = null;
    }
  }

  if (resource === "categories" || resource === "specializations") {
    payload.slug = slugify(String(payload.slug || payload.name || ""));
  }
  if (resource === "sliders") {
    payload.link = payload.link ? String(payload.link).trim() : null;
    payload.link_id = payload.link_id ? Number(payload.link_id) : 0;
  }
  if (resource === "onboard-screens") {
    const img = String(payload.file_url || payload.image || "/img/frontend/banner.jpg").trim();
    payload.file_url = img;
    payload.image = img;
    payload.type = String(payload.type || "USER").toUpperCase();
    payload.sort_order = Number(payload.sort_order || 0);
  }

  if (resource === "services") {
    const reqClinics = Array.isArray(payload.clinic_ids)
      ? payload.clinic_ids.map(Number).filter(Boolean)
      : payload.clinic_id
      ? [Number(payload.clinic_id)]
      : [];
    if (scope.isVendor) {
      payload.vendor_id = user.id;
    } else if (!payload.vendor_id && reqClinics.length > 0) {
      const cDoc = await Clinic.findOne({ id: reqClinics[0] }).lean<{ vendor_id?: number }>();
      payload.vendor_id = Number(cDoc?.vendor_id || user.id);
    } else if (!payload.vendor_id) {
      payload.vendor_id = user.id;
    }
  }

  if (resource === "requestservices") {
    payload.vendor_id = scope.isVendor ? user.id : Number(payload.vendor_id || user.id);
    if (!scope.isSuperAdmin) {
      payload.is_status = "pending";
      payload.status = 0;
    }
  }

  if (resource === "medicines") {
    payload.pharma_id = await resolvePharmaIdForWrite(payload, user, scope);
    const qty = Number(payload.quntity || 0);
    const purchasePrice = Number(payload.purchase_price || 0);
    payload.stock_value = String(Math.round(qty * purchasePrice * 100) / 100);
  }

  if (resource === "suppliers" && !payload.pharma_id) {
    payload.pharma_id = await resolvePharmaIdForWrite(payload, user, scope);
  }

  if (resource === "order-medicines" && !payload.pharma_id) {
    const med = payload.medicine_id
      ? await Medicine.findOne({ id: Number(payload.medicine_id) }).lean<{ pharma_id?: number }>()
      : null;
    payload.pharma_id = med?.pharma_id || (await resolvePharmaIdForWrite(payload, user, scope));
  }

  // Bed Allocation auto-calculate charge if omitted and bed_master_id supplied
  if (resource === "bed-allocations" && payload.bed_master_id && !payload.charge) {
    const bm = await BedMaster.findOne({ id: Number(payload.bed_master_id) }).lean<{ charges?: number }>();
    if (bm?.charges) {
      const start = payload.assign_date ? new Date(String(payload.assign_date)) : new Date();
      const end = payload.discharge_date ? new Date(String(payload.discharge_date)) : start;
      const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000) + 1);
      payload.charge = Math.round(days * Number(bm.charges));
    }
  }

  if (resource === "categories" || resource === "specializations") {
    if (payload.name || payload.slug) {
      payload.slug = slugify(String(payload.slug || payload.name || ""));
    }
    if (payload.parent_id !== undefined && payload.parent_id !== null && payload.parent_id !== "") {
      payload.parent_id = Number(payload.parent_id) || 0;
    }
  }
  if (resource === "sliders") {
    payload.link = payload.link ? String(payload.link).trim() : null;
    payload.link_id = payload.link_id ? Number(payload.link_id) : 0;
  }
  if (resource === "onboard-screens") {
    const img = String(payload.file_url || payload.image || "/img/frontend/banner.jpg").trim();
    payload.file_url = img;
    payload.image = img;
    payload.type = String(payload.type || "USER").toUpperCase();
    payload.sort_order = Number(payload.sort_order || 0);
  }

  if (resource === "taxes") {
    const rawCat = String(payload.category || payload.module_type || "services").toLowerCase();
    payload.category = rawCat === "pharma" ? "medicine" : rawCat;
    payload.module_type = payload.category === "medicine" ? "pharma" : payload.category;
  }

  if (cfg.isUserType) {
    payload.user_type = cfg.isUserType;
    payload.password = await hashPassword(String(body.password || "12345678"));
    payload.status = Number(body.status ?? 1);
    payload.email_verified_at = new Date();
    if (payload.latitude !== undefined && payload.latitude !== null && String(payload.latitude).trim() !== "") {
      payload.latitude = String(payload.latitude);
    }
    if (payload.longitude !== undefined && payload.longitude !== null && String(payload.longitude).trim() !== "") {
      payload.longitude = String(payload.longitude);
    }
  }

  if (resource === "currencies" && Number(payload.is_primary) === 1) {
    await Currency.updateMany({}, { $set: { is_primary: 0 } });
  }

  try {
    const created = await createWithAutoId(cfg.model, cfg.table, payload);
    const newId = Number(created.id);
    if (resource === "taxes") {
      await syncAllInclusiveTaxServices();
    }

    await applyPostCreateHooks({
      resource,
      isUserType: cfg.isUserType,
      created: created as Record<string, unknown>,
      body,
      user,
      scope,
    });

    await logActivity({
      logName: resource,
      event: "created",
      description: `Created ${resource} #${newId}`,
      subjectType: cfg.table,
      subjectId: newId,
      causerId: user.id,
    });
    if (["clinics", "categories", "specializations", "services", "system-services", "doctors", "blogs", "sliders", "faqs", "pages", "currencies", "taxes", "reviews", "plugins"].includes(resource)) {
      clearFrontendDataCache();
      clearSettingsCache();
    }
    if (cfg.isUserType || ["roles", "permissions"].includes(resource)) {
      clearAuthCache();
    }

    return NextResponse.json({ status: true, data: created, message: "Created successfully." }, { status: 201 });
  } catch (err) {
    console.error(`[CRUD POST ${resource}]`, err);
    return NextResponse.json(
      { status: false, message: (err as Error)?.message || "Validation failed." },
      { status: 422 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  const { resource } = await context.params;
  const cfg = RESOURCES[resource];
  if (!cfg) return NextResponse.json({ status: false, message: "Unknown resource" }, { status: 404 });
  if (!hasResourcePermission(user, resource, "edit")) {
    return NextResponse.json({ status: false, message: "Forbidden: missing edit permission." }, { status: 403 });
  }

  await connectDB();
  if (resource === "onboard-screens") {
    await ensureDefaultOnboardScreens();
  }
  const scope = await resolveTenantScope(user);
  const body = await request.json();
  const id = Number(body.id || 0);
  if (!id) return NextResponse.json({ status: false, message: "Missing id." }, { status: 422 });

  const existingRow = await cfg.model.findOne({ id }).lean<Record<string, unknown>>();
  if (!(await assertRecordTenantAccess(resource, existingRow, scope, user))) {
    return NextResponse.json({ status: false, message: "Forbidden: record outside tenant scope." }, { status: 403 });
  }

  const updatePayload: Record<string, unknown> = { ...body, updated_at: new Date(), updated_by: user.id };
  delete updatePayload._id;
  delete updatePayload.id;
  for (const [k, v] of Object.entries(updatePayload)) {
    if (v === "" && (k.endsWith("_id") || ["charges", "capacity", "duration_min", "time_slot", "discount_value", "advance_payment_amount", "service_amount", "bed_charges", "final_total_amount", "total_amount", "quantity", "quntity", "purchase_price", "selling_price", "re_order_level", "commission_value", "value", "charge", "category", "form", "manufacturer", "supplier", "country", "state", "city"].includes(k))) {
      updatePayload[k] = null;
    } else if (typeof v === "string" && v.trim() !== "" && !isNaN(Number(v)) && (k.endsWith("_id") || ["charges", "capacity", "duration_min", "time_slot", "discount_value", "advance_payment_amount", "service_amount", "bed_charges", "final_total_amount", "total_amount", "quantity", "quntity", "purchase_price", "selling_price", "re_order_level", "commission_value", "value", "charge", "payment_status", "category", "form", "manufacturer", "supplier", "country", "state", "city"].includes(k))) {
      updatePayload[k] = Number(v);
    }
  }

  const validationError = await validateBeforeCrudWrite(resource, updatePayload, cfg.isUserType, id);
  if (validationError) {
    return NextResponse.json({ status: false, message: validationError }, { status: 422 });
  }

  if (resource === "clinics") {
    if (updatePayload.doctor_commission_mode !== undefined) {
      const commMode = String(updatePayload.doctor_commission_mode || "per_doctor");
      updatePayload.doctor_commission_mode = ["per_doctor", "hospital_override", "salaried_zero"].includes(commMode)
        ? commMode
        : "per_doctor";
      if (updatePayload.doctor_commission_mode !== "hospital_override") {
        updatePayload.override_commission_id = null;
      }
    }
    if (updatePayload.latitude !== undefined && updatePayload.latitude !== null) updatePayload.latitude = String(updatePayload.latitude);
    if (updatePayload.longitude !== undefined && updatePayload.longitude !== null) updatePayload.longitude = String(updatePayload.longitude);
    if (scope.isVendor) delete updatePayload.vendor_id;
    if (updatePayload.system_service_category !== undefined && updatePayload.system_service_category !== null && String(updatePayload.system_service_category).trim() !== "") {
      const n = Number(updatePayload.system_service_category);
      if (Number.isFinite(n) && n > 0) {
        updatePayload.system_service_category = n;
      } else {
        const specDoc = await SystemServiceCategory.findOne({
          name: new RegExp(`^${String(updatePayload.system_service_category).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
        }).lean<{ id: number }>();
        updatePayload.system_service_category = specDoc?.id ? Number(specDoc.id) : null;
      }
    }
  }

  if (resource === "categories" || resource === "specializations") {
    if (updatePayload.name || updatePayload.slug) {
      updatePayload.slug = slugify(String(updatePayload.slug || updatePayload.name || existingRow?.name || ""));
    }
    if (Number(updatePayload.parent_id || 0) === id) {
      return NextResponse.json({ status: false, message: "A category cannot be its own parent." }, { status: 422 });
    }
  }
  if (resource === "sliders") {
    updatePayload.link = updatePayload.link ? String(updatePayload.link).trim() : null;
    updatePayload.link_id = updatePayload.link_id ? Number(updatePayload.link_id) : 0;
  }
  if (resource === "onboard-screens") {
    if (updatePayload.file_url || updatePayload.image) {
      const img = String(updatePayload.file_url || updatePayload.image).trim();
      updatePayload.file_url = img;
      updatePayload.image = img;
    }
    if (updatePayload.type) {
      updatePayload.type = String(updatePayload.type).toUpperCase();
    }
  }

  if (resource === "taxes") {
    const rawCat = String(updatePayload.category || updatePayload.module_type || "").toLowerCase();
    if (rawCat) {
      updatePayload.category = rawCat === "pharma" ? "medicine" : rawCat;
      updatePayload.module_type = updatePayload.category === "medicine" ? "pharma" : updatePayload.category;
    }
  }

  if (cfg.isUserType) {
    if (updatePayload.latitude !== undefined && updatePayload.latitude !== null && String(updatePayload.latitude).trim() !== "") {
      updatePayload.latitude = String(updatePayload.latitude);
    }
    if (updatePayload.longitude !== undefined && updatePayload.longitude !== null && String(updatePayload.longitude).trim() !== "") {
      updatePayload.longitude = String(updatePayload.longitude);
    }
    if (updatePayload.password && String(updatePayload.password).length >= 8) {
      updatePayload.password = await hashPassword(String(updatePayload.password));
    } else {
      delete updatePayload.password;
    }
  }

  if (resource === "currencies" && Number(updatePayload.is_primary) === 1) {
    await Currency.updateMany({}, { $set: { is_primary: 0 } });
  }

  try {
    await cfg.model.updateOne({ id }, { $set: updatePayload });
    if (resource === "taxes") {
      await syncAllInclusiveTaxServices();
    }
    await applyPostUpdateHooks({
      resource,
      isUserType: cfg.isUserType,
      id,
      prevDoc: existingRow!,
      body,
      user,
      scope,
    });
    await logActivity({
      logName: resource,
      event: "updated",
      description: `Updated ${resource} #${id}`,
      subjectType: cfg.table,
      subjectId: id,
      causerId: user.id,
    });
    if (["clinics", "categories", "specializations", "services", "system-services", "doctors", "blogs", "sliders", "faqs", "pages", "currencies", "taxes", "reviews", "plugins"].includes(resource)) {
      clearFrontendDataCache();
      clearSettingsCache();
    }
    if (cfg.isUserType || ["roles", "permissions"].includes(resource)) {
      clearAuthCache(cfg.isUserType ? id : undefined);
    }

    return NextResponse.json({ status: true, message: "Updated successfully." });
  } catch (err) {
    console.error(`[CRUD PUT ${resource}]`, err);
    return NextResponse.json(
      { status: false, message: (err as Error)?.message || "Update failed." },
      { status: 422 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  const { resource } = await context.params;
  const cfg = RESOURCES[resource];
  if (!cfg) return NextResponse.json({ status: false, message: "Unknown resource" }, { status: 404 });
  if (!hasResourcePermission(user, resource, "delete")) {
    return NextResponse.json({ status: false, message: "Forbidden: missing delete permission." }, { status: 403 });
  }

  const id = Number(request.nextUrl.searchParams.get("id") || 0);
  if (!id) return NextResponse.json({ status: false, message: "Missing id" }, { status: 422 });

  await connectDB();
  if (resource === "onboard-screens") {
    await ensureDefaultOnboardScreens();
  }
  const scope = await resolveTenantScope(user);
  const existingRow = await cfg.model.findOne({ id }).lean<Record<string, unknown>>();
  if (!(await assertRecordTenantAccess(resource, existingRow, scope, user))) {
    return NextResponse.json({ status: false, message: "Forbidden: record outside tenant scope." }, { status: 403 });
  }
  if (cfg.hasSoftDelete) {
    await cfg.model.updateOne({ id }, { $set: { deleted_at: new Date(), deleted_by: user.id } });
  } else {
    await cfg.model.deleteOne({ id });
  }
  if (resource === "taxes") {
    await syncAllInclusiveTaxServices();
  }

  await logActivity({
    logName: resource,
    event: "deleted",
    description: `Deleted ${resource} #${id}`,
    subjectType: cfg.table,
    subjectId: id,
    causerId: user.id,
  });
  if (["clinics", "categories", "specializations", "services", "system-services", "doctors", "blogs", "sliders", "faqs", "pages", "currencies", "taxes", "reviews", "plugins"].includes(resource)) {
    clearFrontendDataCache();
    clearSettingsCache();
  }
  if (cfg.isUserType || ["roles", "permissions"].includes(resource)) {
    clearAuthCache(cfg.isUserType ? id : undefined);
  }

  return NextResponse.json({ status: true, message: "Deleted successfully." });
}

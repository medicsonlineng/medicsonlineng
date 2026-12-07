import { NextRequest, NextResponse } from "next/server";
import type { Model } from "mongoose";
import { connectDB } from "@/lib/db";
import { getSessionUser, hashPassword } from "@/lib/auth";
import { logActivity } from "@/lib/notifications";
import { buildExportBuffer } from "@/lib/excel";
import {
  Clinic,
  ClinicsCategory,
  ClinicsService,
  SystemService,
  SystemServiceCategory,
  Doctor,
  DoctorClinicMapping,
  DoctorServiceMapping,
  DoctorRating,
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

  await connectDB();
  const sp = request.nextUrl.searchParams;
  const search = (sp.get("search") || "").trim();
  const page = Math.max(1, Number(sp.get("page") || 1));
  const limit = Math.min(500, Math.max(1, Number(sp.get("limit") || 15)));
  const statusFilter = sp.get("status");
  const exportFmt = sp.get("export"); // 'csv' | 'xlsx'

  const query: Record<string, unknown> = { ...(cfg.baseFilter || {}) };
  if (cfg.hasSoftDelete) query.deleted_at = null;
  if (statusFilter !== null && statusFilter !== "") {
    query.status = Number(statusFilter);
  }

  // Expired medicines special filter
  if (resource === "expired-medicines") {
    query.expiry_date = { $lt: new Date().toISOString().slice(0, 10) };
  }

  // Role scoping for vendor / doctor
  if (user.roles.includes("vendor") && !user.roles.includes("admin")) {
    if (["clinics", "services"].includes(resource)) query.vendor_id = user.id;
  }
  if (user.roles.includes("doctor") && !user.roles.includes("admin")) {
    if (["appointments", "encounters", "billing-records"].includes(resource)) {
      query.doctor_id = user.id;
    }
  }

  if (search && cfg.searchFields.length > 0) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = cfg.searchFields.map((f) => ({ [f]: rx }));
  }

  // Optional parent filters
  if (sp.get("country_id")) query.country_id = Number(sp.get("country_id"));
  if (sp.get("state_id")) query.state_id = Number(sp.get("state_id"));
  if (sp.get("clinic_id")) query.clinic_id = Number(sp.get("clinic_id"));

  const [total, rows] = await Promise.all([
    cfg.model.countDocuments(query),
    cfg.model
      .find(query)
      .sort({ id: -1 })
      .skip(exportFmt ? 0 : (page - 1) * limit)
      .limit(exportFmt ? 5000 : limit)
      .lean<Array<Record<string, unknown>>>(),
  ]);

  // Strip password hashes from user collections
  let sanitized: Array<Record<string, unknown>> = rows.map((r) => {
    if ("password" in r) {
      const copy = { ...r };
      delete copy.password;
      delete copy.google2fa_secret;
      return copy;
    }
    return r;
  });

  // Hydrate foreign key display names for clinical/bed/billing/pharmacy/location tables
  if (
    sanitized.length > 0 &&
    ["encounters", "bed-allocations", "bed-master", "billing-records", "reviews", "order-medicines", "services", "cities", "states"].includes(resource)
  ) {
    const uIds = Array.from(
      new Set(
        sanitized.flatMap((r) => [Number(r.user_id || 0), Number(r.patient_id || 0), Number(r.doctor_id || 0)]).filter(Boolean)
      )
    );
    const clIds = Array.from(new Set(sanitized.map((r) => Number(r.clinic_id || 0)).filter(Boolean)));
    const btIds = Array.from(new Set(sanitized.map((r) => Number(r.bed_type_id || 0)).filter(Boolean)));
    const bmIds = Array.from(new Set(sanitized.map((r) => Number(r.bed_master_id || 0)).filter(Boolean)));
    const medIds = Array.from(new Set(sanitized.map((r) => Number(r.medicine_id || 0)).filter(Boolean)));
    const supIds = Array.from(new Set(sanitized.map((r) => Number(r.supplier_id || 0)).filter(Boolean)));
    const catIds = Array.from(new Set(sanitized.map((r) => Number(r.category_id || 0)).filter(Boolean)));
    const stIds = Array.from(new Set(sanitized.map((r) => Number(r.state_id || 0)).filter(Boolean)));
    const coIds = Array.from(new Set(sanitized.map((r) => Number(r.country_id || 0)).filter(Boolean)));

    const [usersDocs, clinicsDocs, bedTypesDocs, bedMastersDocs, medsDocs, supDocs, catDocs, stateDocs, countryDocs] =
      await Promise.all([
        uIds.length ? User.find({ id: { $in: uIds } }).lean<Array<Record<string, unknown>>>() : [],
        clIds.length ? Clinic.find({ id: { $in: clIds } }).lean<Array<Record<string, unknown>>>() : [],
        btIds.length ? BedType.find({ id: { $in: btIds } }).lean<Array<Record<string, unknown>>>() : [],
        bmIds.length ? BedMaster.find({ id: { $in: bmIds } }).lean<Array<Record<string, unknown>>>() : [],
        medIds.length ? Medicine.find({ id: { $in: medIds } }).lean<Array<Record<string, unknown>>>() : [],
        supIds.length ? Supplier.find({ id: { $in: supIds } }).lean<Array<Record<string, unknown>>>() : [],
        catIds.length ? ClinicsCategory.find({ id: { $in: catIds } }).lean<Array<Record<string, unknown>>>() : [],
        stIds.length ? State.find({ id: { $in: stIds } }).lean<Array<Record<string, unknown>>>() : [],
        coIds.length ? Country.find({ id: { $in: coIds } }).lean<Array<Record<string, unknown>>>() : [],
      ]);

    const uMap = new Map(usersDocs.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
    const clMap = new Map(clinicsDocs.map((c) => [Number(c.id), String(c.name || "")]));
    const btMap = new Map(bedTypesDocs.map((b) => [Number(b.id), String(b.type || "")]));
    const bmMap = new Map(bedMastersDocs.map((b) => [Number(b.id), String(b.bed || "")]));
    const medMap = new Map(medsDocs.map((m) => [Number(m.id), String(m.name || "")]));
    const supMap = new Map(supDocs.map((s) => [Number(s.id), `${s.first_name || ""} ${s.last_name || ""}`.trim()]));
    const catMap = new Map(catDocs.map((c) => [Number(c.id), String(c.name || "")]));
    const stMap = new Map(stateDocs.map((s) => [Number(s.id), String(s.name || "")]));
    const coMap = new Map(countryDocs.map((c) => [Number(c.id), String(c.name || "")]));

    sanitized = sanitized.map((r) => {
      const uid = Number(r.patient_id || r.user_id || 0);
      const did = Number(r.doctor_id || 0);
      return {
        ...r,
        ...(uid ? { patient_name: uMap.get(uid) || `Patient #${uid}` } : {}),
        ...(did ? { doctor_name: uMap.get(did) ? `Dr. ${uMap.get(did)}` : `Doctor #${did}` } : {}),
        ...(r.clinic_id ? { clinic_name: clMap.get(Number(r.clinic_id)) || `Clinic #${r.clinic_id}` } : {}),
        ...(r.bed_type_id ? { bed_type_name: btMap.get(Number(r.bed_type_id)) || `Type #${r.bed_type_id}` } : {}),
        ...(r.bed_master_id ? { bed_name: bmMap.get(Number(r.bed_master_id)) || `Bed #${r.bed_master_id}` } : {}),
        ...(r.medicine_id ? { medicine_name: medMap.get(Number(r.medicine_id)) || `Medicine #${r.medicine_id}` } : {}),
        ...(r.supplier_id ? { supplier_name: supMap.get(Number(r.supplier_id)) || `Supplier #${r.supplier_id}` } : {}),
        ...(r.category_id ? { category_name: catMap.get(Number(r.category_id)) || `Category #${r.category_id}` } : {}),
        ...(r.state_id ? { state_name: stMap.get(Number(r.state_id)) || `State #${r.state_id}` } : {}),
        ...(r.country_id ? { country_name: coMap.get(Number(r.country_id)) || `Country #${r.country_id}` } : {}),
      };
    });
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
  const body = await request.json();

  // Handle Bulk Actions (delete / status_update)
  if (body._action === "bulk") {
    const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
    if (!ids.length) return NextResponse.json({ status: false, message: "No rows selected." }, { status: 422 });
    if (body.bulk_type === "delete") {
      if (cfg.hasSoftDelete) {
        await cfg.model.updateMany({ id: { $in: ids } }, { $set: { deleted_at: new Date(), deleted_by: user.id } });
      } else {
        await cfg.model.deleteMany({ id: { $in: ids } });
      }
    } else if (body.bulk_type === "change-status") {
      await cfg.model.updateMany({ id: { $in: ids } }, { $set: { status: Number(body.status ?? 1), updated_at: new Date() } });
    }
    return NextResponse.json({ status: true, message: "Bulk action completed." });
  }

  // Handle Status / Maintenance / Approve / Decline / Add-Stock / Reply / Password Change
  if (body._action === "toggle_status") {
    await cfg.model.updateOne(
      { id: Number(body.id) },
      { $set: { status: Number(body.status), updated_at: new Date(), updated_by: user.id } }
    );
    return NextResponse.json({ status: true, message: "Status updated." });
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
    await User.updateOne({ id: Number(body.id) }, { $set: { email_verified_at: new Date(), status: 1 } });
    return NextResponse.json({ status: true, message: "User verified." });
  }

  if (body._action === "reply_incidence" && resource === "incidences") {
    await Incidence.updateOne(
      { id: Number(body.id) },
      {
        $set: {
          reply: String(body.reply || ""),
          incident_type: Number(body.incident_type || 2),
          updated_at: new Date(),
        },
      }
    );
    return NextResponse.json({ status: true, message: "Reply saved." });
  }

  if (body._action === "approve_request" && resource === "requestservices") {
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
    }
    return NextResponse.json({ status: true, message: "Service request approved & added to System Services." });
  }

  if (body._action === "decline_request" && resource === "requestservices") {
    await RequestService.updateOne({ id: Number(body.id) }, { $set: { is_status: "decline", status: 0 } });
    return NextResponse.json({ status: true, message: "Service request declined." });
  }

  // Standard Create — sanitize empty strings on numeric/ID fields to avoid CastError
  const payload: Record<string, unknown> = { ...(cfg.baseFilter || {}), ...body, created_by: user.id };
  delete payload._action;
  for (const [k, v] of Object.entries(payload)) {
    if (v === "" && (k.endsWith("_id") || ["charges", "capacity", "duration_min", "time_slot", "discount_value", "advance_payment_amount", "service_amount", "bed_charges", "final_total_amount", "total_amount", "quantity", "purchase_price", "selling_price", "re_order_level", "commission_value", "value", "charge", "category", "form", "manufacturer", "supplier"].includes(k))) {
      payload[k] = null;
    } else if (typeof v === "string" && v.trim() !== "" && !isNaN(Number(v)) && (k.endsWith("_id") || ["charges", "capacity", "duration_min", "time_slot", "discount_value", "advance_payment_amount", "service_amount", "bed_charges", "final_total_amount", "total_amount", "quantity", "purchase_price", "selling_price", "re_order_level", "commission_value", "value", "charge", "payment_status", "category", "form", "manufacturer", "supplier"].includes(k))) {
      payload[k] = Number(v);
    }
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

  if (cfg.isUserType) {
    payload.user_type = cfg.isUserType;
    payload.password = await hashPassword(String(body.password || "12345678"));
    payload.status = Number(body.status ?? 1);
    payload.email_verified_at = new Date();
  }

  if (resource === "currencies" && Number(payload.is_primary) === 1) {
    await Currency.updateMany({}, { $set: { is_primary: 0 } });
  }

  try {
    const created = await createWithAutoId(cfg.model, cfg.table, payload);
    const newId = Number(created.id);

    // Sync secondary tables for Staff/Patient user creation
    if (cfg.isUserType) {
      const roleDoc = await Role.findOne({ name: cfg.isUserType }).lean<{ id: number }>();
      if (roleDoc) {
        await ModelHasRole.create({
          role_id: Number(roleDoc.id),
          model_type: "App\\Models\\User",
          model_id: newId,
        });
      }
      if (cfg.isUserType === "doctor") {
        await createWithAutoId(Doctor, "doctors", {
          doctor_id: newId,
          vendor_id: user.roles.includes("vendor") ? user.id : Number(body.vendor_id || 1),
          experience: String(body.experience || ""),
          description: String(body.description || ""),
          status: 1,
        });
        if (body.clinic_id) {
          await createWithAutoId(DoctorClinicMapping, "doctor_clinic_mapping", {
            doctor_id: newId,
            clinic_id: Number(body.clinic_id),
          });
        }
      } else if (cfg.isUserType === "receptionist") {
        await createWithAutoId(Receptionist, "receptionist", {
          receptionist_id: newId,
          clinic_id: Number(body.clinic_id || 1),
          vendor_id: user.roles.includes("vendor") ? user.id : Number(body.vendor_id || 1),
        });
      } else if (cfg.isUserType === "user") {
        await createWithAutoId(Wallet, "wallets", {
          title: `${body.first_name || ""} ${body.last_name || ""}`.trim(),
          user_id: newId,
          amount: 0,
          status: 1,
        });
      }
    }

    // Optional doctor-service mapping when creating clinic service
    if (resource === "services" && body.doctor_id && body.clinic_id) {
      await createWithAutoId(DoctorServiceMapping, "doctor_service_mappings", {
        service_id: newId,
        doctor_id: Number(body.doctor_id),
        clinic_id: Number(body.clinic_id),
        charges: Number(body.charges || 0),
        status: 1,
      });
    }

    await logActivity({
      logName: resource,
      event: "created",
      description: `Created ${resource} #${newId}`,
      subjectType: cfg.table,
      subjectId: newId,
      causerId: user.id,
    });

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

  await connectDB();
  const body = await request.json();
  const id = Number(body.id || 0);
  if (!id) return NextResponse.json({ status: false, message: "Missing id." }, { status: 422 });

  const updatePayload: Record<string, unknown> = { ...body, updated_at: new Date(), updated_by: user.id };
  delete updatePayload._id;
  delete updatePayload.id;
  for (const [k, v] of Object.entries(updatePayload)) {
    if (v === "" && (k.endsWith("_id") || ["charges", "capacity", "duration_min", "time_slot", "discount_value", "advance_payment_amount", "service_amount", "bed_charges", "final_total_amount", "total_amount", "quantity", "purchase_price", "selling_price", "re_order_level", "commission_value", "value", "charge", "category", "form", "manufacturer", "supplier"].includes(k))) {
      updatePayload[k] = null;
    } else if (typeof v === "string" && v.trim() !== "" && !isNaN(Number(v)) && (k.endsWith("_id") || ["charges", "capacity", "duration_min", "time_slot", "discount_value", "advance_payment_amount", "service_amount", "bed_charges", "final_total_amount", "total_amount", "quantity", "purchase_price", "selling_price", "re_order_level", "commission_value", "value", "charge", "payment_status", "category", "form", "manufacturer", "supplier"].includes(k))) {
      updatePayload[k] = Number(v);
    }
  }
  if (cfg.isUserType) {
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
    await logActivity({
      logName: resource,
      event: "updated",
      description: `Updated ${resource} #${id}`,
      subjectType: cfg.table,
      subjectId: id,
      causerId: user.id,
    });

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

  const id = Number(request.nextUrl.searchParams.get("id") || 0);
  if (!id) return NextResponse.json({ status: false, message: "Missing id" }, { status: 422 });

  await connectDB();
  if (cfg.hasSoftDelete) {
    await cfg.model.updateOne({ id }, { $set: { deleted_at: new Date(), deleted_by: user.id } });
  } else {
    await cfg.model.deleteOne({ id });
  }

  await logActivity({
    logName: resource,
    event: "deleted",
    description: `Deleted ${resource} #${id}`,
    subjectType: cfg.table,
    subjectId: id,
    causerId: user.id,
  });

  return NextResponse.json({ status: true, message: "Deleted successfully." });
}

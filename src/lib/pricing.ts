import { connectDB } from "@/lib/db";
import { getSetting, isMultiVendor } from "@/lib/settings";
import {
  computeSlotsFromBundle,
  formatTimeDisplay,
  getNowMinutesInTimeZone,
  getTodayInTimeZone,
  minutesToHHMM,
  normalizeDateYMD,
  parseSessionBreaks,
  parseTimeToMinutes,
  type ClinicDoctorScheduleBundle,
  type DateHolidayWindow,
  type DaySessionSlotRule,
} from "@/lib/slots-engine";
import {
  ClinicsService,
  DoctorServiceMapping,
  Tax,
  Clinic,
  ClinicSession,
  Doctor,
  DoctorSession,
  Holiday,
  DoctorHoliday,
  Appointment,
  AppointmentTransaction,
  BillingRecord,
  PatientEncounter,
  Commission,
  EmployeeCommission,
  CommissionEarning,
  User,
  EncounterPrescription,
  Medicine,
  createWithAutoId,
} from "@/models";

export { formatTimeDisplay };

export interface TaxItemBreakdown {
  title: string;
  type: "percent" | "fixed" | string;
  value: number;
  amount: number;
  tax_scope: string;
}

export interface ServicePricingResult {
  service_price: number;
  doctor_price_with_inclusive: number;
  service_amount: number;
  total_amount: number;
  duration: number;
  discount_type: string | null;
  discount_value: number;
  discount_amount: number;
  service_name: string;
  is_inclusive_tax: number;
  total_inclusive_tax: number;
  inclusive_tax_data: TaxItemBreakdown[];
  total_exclusive_tax: number;
  exclusive_tax_data: TaxItemBreakdown[];
  is_enable_advance_payment: number;
  advance_payment_percentage: number;
  advance_payable_amount: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateInclusiveTax(
  baseAmount: number,
  inclusiveTaxRaw: unknown
): { taxes: TaxItemBreakdown[]; total_inclusive_tax: number } {
  if (!inclusiveTaxRaw) return { taxes: [], total_inclusive_tax: 0 };
  let parsed: Array<Record<string, unknown>> = [];
  if (typeof inclusiveTaxRaw === "string") {
    try {
      const tmp = JSON.parse(inclusiveTaxRaw);
      if (Array.isArray(tmp)) parsed = tmp;
    } catch {
      return { taxes: [], total_inclusive_tax: 0 };
    }
  } else if (Array.isArray(inclusiveTaxRaw)) {
    parsed = inclusiveTaxRaw as Array<Record<string, unknown>>;
  }

  let total = 0;
  const taxes: TaxItemBreakdown[] = [];
  for (const t of parsed) {
    if (t.status !== undefined && Number(t.status) !== 1) continue;
    const val = Number(t.value || 0);
    const type = String(t.type || "percent");
    const amt = type === "percent" || type === "percentage" ? (baseAmount * val) / 100 : val;
    if (amt > 0) {
      total += amt;
      taxes.push({
        title: String(t.title || "Tax"),
        type,
        value: val,
        amount: round2(amt),
        tax_scope: String(t.tax_scope || t.tax_type || "inclusive"),
      });
    }
  }
  return { taxes, total_inclusive_tax: round2(total) };
}

export async function calculateExclusiveTaxes(
  subtotal: number,
  moduleType: "services" | "pharma" | "medicine" = "services"
): Promise<{ taxes: TaxItemBreakdown[]; total_exclusive_tax: number }> {
  await connectDB();
  if (subtotal <= 0) return { taxes: [], total_exclusive_tax: 0 };
  const isPharma = moduleType === "pharma" || moduleType === "medicine";
  const taxDocs = await Tax.find({
    status: 1,
    deleted_at: null,
    tax_type: "exclusive",
    ...(isPharma
      ? {
          $or: [
            { module_type: { $in: ["pharma", "medicine"] } },
            { category: { $in: ["pharma", "medicine"] } },
            {
              module_type: { $in: [null, ""] },
              category: { $in: [null, ""] },
            },
          ],
        }
      : {
          $and: [
            {
              $or: [
                { module_type: "services" },
                { category: "services" },
                { module_type: { $in: [null, ""] }, category: { $in: [null, ""] } },
              ],
            },
            { module_type: { $nin: ["pharma", "medicine"] } },
            { category: { $nin: ["pharma", "medicine"] } },
          ],
        }),
  }).lean<Array<Record<string, unknown>>>();

  let total = 0;
  const taxes: TaxItemBreakdown[] = [];
  for (const t of taxDocs) {
    const val = Number(t.value || 0);
    const type = String(t.type || "percent");
    const amt = type === "percent" || type === "percentage" ? (subtotal * val) / 100 : val;
    total += amt;
    taxes.push({
      title: String(t.title || "Tax"),
      type,
      value: val,
      amount: round2(amt),
      tax_scope: String(t.tax_type || "exclusive"),
    });
  }
  return { taxes, total_exclusive_tax: round2(total) };
}

export async function getActiveInclusiveServiceTaxes(): Promise<Array<Record<string, unknown>>> {
  return Tax.find({
    status: 1,
    deleted_at: null,
    tax_type: "inclusive",
    $and: [
      {
        $or: [
          { module_type: "services" },
          { category: "services" },
          { module_type: { $in: [null, ""] }, category: { $in: [null, ""] } },
        ],
      },
      { module_type: { $nin: ["pharma", "medicine"] } },
      { category: { $nin: ["pharma", "medicine"] } },
    ],
  }).lean<Array<Record<string, unknown>>>();
}

export async function getActiveInclusiveMedicineTaxes(): Promise<Array<Record<string, unknown>>> {
  return Tax.find({
    status: 1,
    deleted_at: null,
    tax_type: "inclusive",
    $or: [
      { module_type: { $in: ["pharma", "medicine"] } },
      { category: { $in: ["pharma", "medicine"] } },
      { module_type: { $in: [null, ""] }, category: { $in: [null, ""] } },
    ],
  }).lean<Array<Record<string, unknown>>>();
}

export async function calculateMedicineLineTotals(
  unitPrice: number,
  quantity: number,
  isInclusiveTax: boolean
): Promise<{
  unitPrice: number;
  quantity: number;
  inclusiveTaxUnit: number;
  inclusiveTaxAmount: number;
  inclusiveTaxJson: string;
  totalAmount: number;
}> {
  const cleanPrice = Math.max(0, round2(unitPrice));
  const cleanQty = Math.max(1, Number(quantity || 1));
  if (!isInclusiveTax || cleanPrice <= 0) {
    return {
      unitPrice: cleanPrice,
      quantity: cleanQty,
      inclusiveTaxUnit: 0,
      inclusiveTaxAmount: 0,
      inclusiveTaxJson: "[]",
      totalAmount: round2(cleanPrice * cleanQty),
    };
  }
  await connectDB();
  const medTaxes = await getActiveInclusiveMedicineTaxes();
  const stored: Array<Record<string, unknown>> = [];
  let unitTax = 0;
  for (const t of medTaxes) {
    const val = Number(t.value || 0);
    const type = String(t.type || "percent");
    const tAmt = type === "percent" || type === "percentage" ? round2((cleanPrice * val) / 100) : round2(val);
    if (tAmt > 0) {
      unitTax += tAmt;
      stored.push({
        id: Number(t.id || 0) || undefined,
        title: String(t.title || "Tax"),
        type,
        value: val,
        tax_type: "inclusive",
        amount: round2(tAmt * cleanQty),
      });
    }
  }
  const incTotal = round2(unitTax * cleanQty);
  return {
    unitPrice: cleanPrice,
    quantity: cleanQty,
    inclusiveTaxUnit: round2(unitTax),
    inclusiveTaxAmount: incTotal,
    inclusiveTaxJson: JSON.stringify(stored),
    totalAmount: round2(cleanPrice * cleanQty + incTotal),
  };
}

export function computeInclusiveTaxForPrice(
  baseAmount: number,
  inclusiveTaxDocs: Array<Record<string, unknown>>
): { inclusive_tax: string; inclusive_tax_price: number; breakdown: TaxItemBreakdown[] } {
  const breakdown: TaxItemBreakdown[] = [];
  const storedList: Array<Record<string, unknown>> = [];
  let total = 0;
  for (const t of inclusiveTaxDocs) {
    if (t.status !== undefined && Number(t.status) !== 1) continue;
    const val = Number(t.value || 0);
    const type = String(t.type || "percent");
    const amt = round2(type === "percent" ? (baseAmount * val) / 100 : val);
    total += amt;
    storedList.push({
      id: Number(t.id || 0) || undefined,
      title: String(t.title || "Tax"),
      type,
      value: val,
      tax_type: "inclusive",
      category: String(t.category || t.module_type || "services"),
    });
    if (amt > 0) {
      breakdown.push({
        title: String(t.title || "Tax"),
        type,
        value: val,
        amount: amt,
        tax_scope: "inclusive",
      });
    }
  }
  return {
    inclusive_tax: JSON.stringify(storedList),
    inclusive_tax_price: round2(total),
    breakdown,
  };
}

export async function syncInclusiveTaxForService(serviceId: number): Promise<void> {
  await connectDB();
  const svc = await ClinicsService.findOne({ id: serviceId, deleted_at: null }).lean<{
    charges?: number;
    is_inclusive_tax?: number;
  }>();
  if (!svc) return;
  if (Number(svc.is_inclusive_tax || 0) === 1) {
    const taxDocs = await getActiveInclusiveServiceTaxes();
    const { inclusive_tax, inclusive_tax_price } = computeInclusiveTaxForPrice(
      Number(svc.charges || 0),
      taxDocs
    );
    await ClinicsService.updateOne(
      { id: serviceId },
      { $set: { inclusive_tax, inclusive_tax_price, updated_at: new Date() } }
    );
  } else {
    await ClinicsService.updateOne(
      { id: serviceId },
      { $set: { inclusive_tax: null, inclusive_tax_price: 0, updated_at: new Date() } }
    );
  }
}

export async function syncAllInclusiveTaxServices(): Promise<void> {
  await connectDB();
  const taxDocs = await getActiveInclusiveServiceTaxes();
  const services = await ClinicsService.find({ deleted_at: null })
    .select("id charges is_inclusive_tax")
    .lean<Array<{ id: number; charges?: number; is_inclusive_tax?: number }>>();
  for (const svc of services) {
    if (Number(svc.is_inclusive_tax || 0) === 1) {
      const { inclusive_tax, inclusive_tax_price } = computeInclusiveTaxForPrice(
        Number(svc.charges || 0),
        taxDocs
      );
      await ClinicsService.updateOne(
        { id: svc.id },
        { $set: { inclusive_tax, inclusive_tax_price, updated_at: new Date() } }
      );
    } else {
      await ClinicsService.updateOne(
        { id: svc.id },
        { $set: { inclusive_tax: null, inclusive_tax_price: 0 } }
      );
    }
  }
}

/**
 * Exact KiviCare AppointmentTrait::getServiceAmount calculation flow:
 * Base Price -> + Inclusive Tax -> - Discount -> + Exclusive Tax -> Advance %
 */
export async function calculateServicePricing(
  serviceId: number,
  doctorUserId?: number | null,
  clinicId?: number | null
): Promise<ServicePricingResult> {
  await connectDB();
  const service = await ClinicsService.findOne({ id: serviceId, deleted_at: null }).lean<Record<string, unknown>>();
  if (!service) {
    return {
      service_price: 0,
      doctor_price_with_inclusive: 0,
      service_amount: 0,
      total_amount: 0,
      duration: 30,
      discount_type: null,
      discount_value: 0,
      discount_amount: 0,
      service_name: "",
      is_inclusive_tax: 0,
      total_inclusive_tax: 0,
      inclusive_tax_data: [],
      total_exclusive_tax: 0,
      exclusive_tax_data: [],
      is_enable_advance_payment: 0,
      advance_payment_percentage: 0,
      advance_payable_amount: 0,
    };
  }

  let baseCharges = Number(service.charges || 0);
  if (doctorUserId) {
    const mapQuery: Record<string, unknown> = {
      service_id: serviceId,
      doctor_id: doctorUserId,
      deleted_at: null,
    };
    if (clinicId) mapQuery.clinic_id = clinicId;
    const mapping = await DoctorServiceMapping.findOne(mapQuery).lean<{ charges?: number }>();
    if (mapping && mapping.charges !== undefined && mapping.charges !== null) {
      baseCharges = Number(mapping.charges);
    }
  }

  // Step 1: Inclusive Tax on base charges
  let amount = baseCharges;
  let totalInclusive = 0;
  let inclusiveTaxes: TaxItemBreakdown[] = [];
  if (Number(service.is_inclusive_tax) === 1) {
    let incRaw: unknown = service.inclusive_tax;
    if (!incRaw || (typeof incRaw === "string" && (incRaw === "[]" || incRaw.trim() === ""))) {
      const activeIncTaxes = await getActiveInclusiveServiceTaxes();
      incRaw = activeIncTaxes;
    }
    const inc = calculateInclusiveTax(baseCharges, incRaw);
    totalInclusive = inc.total_inclusive_tax;
    inclusiveTaxes = inc.taxes;
    amount = round2(amount + totalInclusive);
  }
  const doctorPriceWithInclusive = amount;

  // Step 2: Discount on (Base + Inclusive Tax)
  let discountAmount = 0;
  const discountType = service.discount_type ? String(service.discount_type) : null;
  const discountValue = Number(service.discount_value || 0);
  if (Number(service.discount) === 1 && discountValue > 0) {
    discountAmount =
      discountType === "percentage"
        ? round2((amount * discountValue) / 100)
        : round2(discountValue);
    amount = Math.max(0, round2(amount - discountAmount));
  }

  // Step 3: Exclusive Tax on subtotal after discount
  const exc = await calculateExclusiveTaxes(amount, "services");
  const totalAmount = round2(amount + exc.total_exclusive_tax);

  // Step 4: Advance payment percentage
  const isAdvanceEnabled = Number(service.is_enable_advance_payment || 0);
  const advancePct = Number(service.advance_payment_amount || 0);
  const advancePayable = isAdvanceEnabled === 1 ? round2((totalAmount * advancePct) / 100) : 0;

  return {
    service_price: round2(baseCharges),
    doctor_price_with_inclusive: doctorPriceWithInclusive,
    service_amount: amount,
    total_amount: totalAmount,
    duration: Number(service.duration_min || 30),
    discount_type: discountType,
    discount_value: discountValue,
    discount_amount: discountAmount,
    service_name: String(service.name || ""),
    is_inclusive_tax: Number(service.is_inclusive_tax || 0),
    total_inclusive_tax: totalInclusive,
    inclusive_tax_data: inclusiveTaxes,
    total_exclusive_tax: exc.total_exclusive_tax,
    exclusive_tax_data: exc.taxes,
    is_enable_advance_payment: isAdvanceEnabled,
    advance_payment_percentage: advancePct,
    advance_payable_amount: advancePayable,
  };
}

/**
 * Exact KiviCare slot generator honoring DoctorSession, ClinicSession fallback,
 * Breaks, Clinic Holidays, Doctor Holidays, and existing non-cancelled Appointments.
 */
function buildSessionRule(raw: Record<string, unknown>, fallbackDay: string): DaySessionSlotRule {
  return {
    day: String(raw.day || fallbackDay).toLowerCase(),
    start_time: String(raw.start_time || "09:00"),
    end_time: String(raw.end_time || "18:00"),
    is_holiday: Number(raw.is_holiday || 0),
    breaks: parseSessionBreaks(raw.breaks),
  };
}

function resolveSlotDuration(
  svc: { time_slot?: string; duration_min?: number } | null | undefined,
  clinic: { time_slot?: number } | null | undefined
): number {
  let slotDuration = 15;
  if (svc) {
    if (svc.time_slot && svc.time_slot !== "clinic_slot" && Number(svc.time_slot) > 0) {
      slotDuration = Number(svc.time_slot);
    } else {
      slotDuration = Number(clinic?.time_slot || svc.duration_min || 15);
    }
  } else if (clinic) {
    slotDuration = Number(clinic.time_slot || 15);
  }
  return slotDuration > 0 ? slotDuration : 15;
}

export async function getBookingSlotBundlesForService(opts: {
  serviceId?: number | null;
  clinicIds: number[];
  doctorIds: number[]; // Accepts Doctor.doctor_id (user_id) values
}): Promise<{
  todayStr: string;
  timezone: string;
  timeFormat: string;
  bundles: Record<string, ClinicDoctorScheduleBundle>;
}> {
  await connectDB();
  const cleanClinicIds = Array.from(new Set(opts.clinicIds.map(Number).filter((n) => n > 0)));
  const cleanDoctorUserIds = Array.from(new Set(opts.doctorIds.map(Number).filter((n) => n > 0)));

  const yesterdayStr = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  const [
    svc,
    clinics,
    doctorSessions,
    clinicSessions,
    clinicHolidaysRaw,
    doctorHolidaysRaw,
    apptsRaw,
    timezone,
    timeFormat,
  ] = await Promise.all([
    opts.serviceId
      ? ClinicsService.findOne({ id: opts.serviceId }).select("id time_slot duration_min").lean<{
          id: number;
          time_slot?: string;
          duration_min?: number;
        }>()
      : Promise.resolve(null),
    cleanClinicIds.length
      ? Clinic.find({ id: { $in: cleanClinicIds } }).select("id time_slot").lean<
          Array<{ id: number; time_slot?: number }>
        >()
      : Promise.resolve([]),
    cleanDoctorUserIds.length
      ? DoctorSession.find({ doctor_id: { $in: cleanDoctorUserIds }, deleted_at: null })
          .select("clinic_id doctor_id day start_time end_time is_holiday breaks")
          .lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    cleanClinicIds.length
      ? ClinicSession.find({ clinic_id: { $in: cleanClinicIds }, deleted_at: null })
          .select("clinic_id day start_time end_time is_holiday breaks")
          .lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    cleanClinicIds.length
      ? Holiday.find({ clinic_id: { $in: cleanClinicIds } })
          .select("clinic_id date start_time end_time")
          .lean<Array<{ clinic_id?: number; date?: unknown; start_time?: string; end_time?: string }>>()
      : Promise.resolve([]),
    cleanDoctorUserIds.length
      ? DoctorHoliday.find({ doctor_id: { $in: cleanDoctorUserIds } })
          .select("doctor_id date start_time end_time")
          .lean<Array<{ doctor_id?: number; date?: unknown; start_time?: string; end_time?: string }>>()
      : Promise.resolve([]),
    cleanDoctorUserIds.length
      ? Appointment.find({
          doctor_id: { $in: cleanDoctorUserIds },
          appointment_date: { $gte: yesterdayStr },
          status: { $ne: "cancelled" },
          deleted_at: null,
        })
          .select("doctor_id appointment_date appointment_time duration")
          .lean<Array<{ doctor_id?: number; appointment_date?: unknown; appointment_time?: string; duration?: number }>>()
      : Promise.resolve([]),
    getSetting("default_time_zone", process.env.APP_TIMEZONE || "Africa/Lagos"),
    getSetting("time_formate", "g:i A"),
  ]);

  const effectiveTz = timezone || process.env.APP_TIMEZONE || "Africa/Lagos";
  const effectiveFormat = timeFormat || "g:i A";
  const todayStr = getTodayInTimeZone(effectiveTz);

  const clinicMap = new Map(clinics.map((c) => [Number(c.id), c]));

  // Index clinic sessions: clinicId -> dayLower -> rule
  const clinicSessionMap = new Map<number, Record<string, DaySessionSlotRule>>();
  for (const cs of clinicSessions) {
    const cid = Number(cs.clinic_id || 0);
    const dayLower = String(cs.day || "").toLowerCase().trim();
    if (!cid || !dayLower) continue;
    const byDay = clinicSessionMap.get(cid) || {};
    byDay[dayLower] = buildSessionRule(cs, dayLower);
    clinicSessionMap.set(cid, byDay);
  }

  // Index doctor sessions: `${clinicId}:${doctorUserId}` -> dayLower -> rule, and fallback `doctorUserId` -> dayLower -> rule
  const docClinicSessionMap = new Map<string, Record<string, DaySessionSlotRule>>();
  const docFallbackSessionMap = new Map<number, Record<string, DaySessionSlotRule>>();
  for (const ds of doctorSessions) {
    const cid = Number(ds.clinic_id || 0);
    const did = Number(ds.doctor_id || 0);
    const dayLower = String(ds.day || "").toLowerCase().trim();
    if (!did || !dayLower) continue;
    const rule = buildSessionRule(ds, dayLower);
    if (cid) {
      const k = `${cid}:${did}`;
      const byDay = docClinicSessionMap.get(k) || {};
      byDay[dayLower] = rule;
      docClinicSessionMap.set(k, byDay);
    }
    const fb = docFallbackSessionMap.get(did) || {};
    if (!fb[dayLower]) {
      fb[dayLower] = rule;
      docFallbackSessionMap.set(did, fb);
    }
  }

  // Index clinic holidays & doctor holidays (>= todayStr)
  const clinicHolidayMap = new Map<number, DateHolidayWindow[]>();
  for (const h of clinicHolidaysRaw) {
    const cid = Number(h.clinic_id || 0);
    const ymd = normalizeDateYMD(h.date);
    if (!cid || !ymd || ymd < todayStr) continue;
    const list = clinicHolidayMap.get(cid) || [];
    list.push({
      date: ymd,
      start_time: String(h.start_time || "00:00"),
      end_time: String(h.end_time || "23:59"),
    });
    clinicHolidayMap.set(cid, list);
  }

  const doctorHolidayMap = new Map<number, DateHolidayWindow[]>();
  for (const h of doctorHolidaysRaw) {
    const did = Number(h.doctor_id || 0);
    const ymd = normalizeDateYMD(h.date);
    if (!did || !ymd || ymd < todayStr) continue;
    const list = doctorHolidayMap.get(did) || [];
    list.push({
      date: ymd,
      start_time: String(h.start_time || "00:00"),
      end_time: String(h.end_time || "23:59"),
    });
    doctorHolidayMap.set(did, list);
  }

  const bundles: Record<string, ClinicDoctorScheduleBundle> = {};
  for (const cid of cleanClinicIds) {
    const clinic = clinicMap.get(cid);
    const slotDuration = resolveSlotDuration(svc, clinic);
    const clinicSessionsByDay = clinicSessionMap.get(cid) || {};
    const clinicHolidays = clinicHolidayMap.get(cid) || [];

    for (const did of cleanDoctorUserIds) {
      const bookedByDate: Record<string, Array<[number, number]>> = {};
      for (const a of apptsRaw) {
        if (Number(a.doctor_id) !== did) continue;
        const ymd = normalizeDateYMD(a.appointment_date);
        if (!ymd || ymd < todayStr) continue;
        const s = parseTimeToMinutes(String(a.appointment_time || "00:00"));
        const dur = Number(a.duration || slotDuration);
        if (!bookedByDate[ymd]) bookedByDate[ymd] = [];
        bookedByDate[ymd].push([s, s + dur]);
      }

      const key = `${cid}:${did}`;
      bundles[key] = {
        clinicId: cid,
        doctorUserId: did,
        slotDuration,
        timezone: effectiveTz,
        timeFormat: effectiveFormat,
        todayStr,
        sessionsByDay: docClinicSessionMap.get(key) || {},
        fallbackSessionsByDay: docFallbackSessionMap.get(did) || {},
        clinicSessionsByDay,
        clinicHolidays,
        doctorHolidays: doctorHolidayMap.get(did) || [],
        bookedByDate,
      };
    }
  }

  return {
    todayStr,
    timezone: effectiveTz,
    timeFormat: effectiveFormat,
    bundles,
  };
}

export async function generateAvailableTimeSlots(opts: {
  appointmentDate: string; // YYYY-MM-DD
  clinicId: number;
  doctorId: number; // Accepts either Doctor.id or User.id (doctor_id)
  serviceId?: number | null;
}): Promise<{ rawSlots: string[]; formattedSlots: string[]; bundle?: ClinicDoctorScheduleBundle }> {
  await connectDB();

  const dateObj = new Date(`${opts.appointmentDate}T12:00:00Z`);
  if (isNaN(dateObj.getTime())) return { rawSlots: [], formattedSlots: [] };

  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayName = days[dateObj.getUTCDay()];
  const dayLower = dayName.toLowerCase();

  const [docRecord, svc, clinic, timezone, timeFormat] = await Promise.all([
    Doctor.findOne({
      $or: [{ id: opts.doctorId }, { doctor_id: opts.doctorId }],
      deleted_at: null,
    })
      .select("doctor_id")
      .lean<{ doctor_id?: number }>(),
    opts.serviceId
      ? ClinicsService.findOne({ id: opts.serviceId })
          .select("time_slot duration_min")
          .lean<{ time_slot?: string; duration_min?: number }>()
      : Promise.resolve(null),
    Clinic.findOne({ id: opts.clinicId }).select("time_slot").lean<{ time_slot?: number }>(),
    getSetting("default_time_zone", process.env.APP_TIMEZONE || "Africa/Lagos"),
    getSetting("time_formate", "g:i A"),
  ]);

  const doctorUserId = docRecord?.doctor_id ? Number(docRecord.doctor_id) : opts.doctorId;
  const slotDuration = resolveSlotDuration(svc, clinic);
  const effectiveTz = timezone || process.env.APP_TIMEZONE || "Africa/Lagos";
  const effectiveFormat = timeFormat || "g:i A";
  const todayStr = getTodayInTimeZone(effectiveTz);

  if (opts.appointmentDate < todayStr) {
    return { rawSlots: [], formattedSlots: [] };
  }

  const [clinicSpecificDocSession, anyDocSession, clinicSession, clinicHolidaysRaw, doctorHolidaysRaw, existingAppts] =
    await Promise.all([
      DoctorSession.findOne({
        clinic_id: opts.clinicId,
        doctor_id: doctorUserId,
        day: { $in: [dayLower, dayName] },
        deleted_at: null,
      })
        .select("day start_time end_time is_holiday breaks")
        .lean<Record<string, unknown>>(),
      DoctorSession.findOne({
        doctor_id: doctorUserId,
        day: { $in: [dayLower, dayName] },
        deleted_at: null,
      })
        .select("day start_time end_time is_holiday breaks")
        .lean<Record<string, unknown>>(),
      ClinicSession.findOne({
        clinic_id: opts.clinicId,
        day: { $in: [dayLower, dayName] },
        deleted_at: null,
      })
        .select("day start_time end_time is_holiday breaks")
        .lean<Record<string, unknown>>(),
      Holiday.find({ clinic_id: opts.clinicId })
        .select("date start_time end_time")
        .lean<Array<{ date?: unknown; start_time?: string; end_time?: string }>>(),
      DoctorHoliday.find({ doctor_id: doctorUserId })
        .select("date start_time end_time")
        .lean<Array<{ date?: unknown; start_time?: string; end_time?: string }>>(),
      Appointment.find({
        appointment_date: { $in: [opts.appointmentDate, `${opts.appointmentDate} 00:00:00`] },
        doctor_id: doctorUserId,
        status: { $ne: "cancelled" },
        deleted_at: null,
      })
        .select("appointment_time duration")
        .lean<Array<{ appointment_time?: string; duration?: number }>>(),
    ]);

  let session = clinicSpecificDocSession || anyDocSession || clinicSession;
  if (session && Number(session.is_holiday) === 1) {
    return { rawSlots: [], formattedSlots: [] };
  }

  if (!session) {
    if (dayName === "Sunday") {
      return { rawSlots: [], formattedSlots: [] };
    }
    session = { start_time: "09:00", end_time: "17:00", breaks: [], is_holiday: 0 };
  }

  const startMin = parseTimeToMinutes(String(session.start_time || "09:00"));
  const endMin = parseTimeToMinutes(String(session.end_time || "18:00"));
  const breaks = parseSessionBreaks(session.breaks);

  let candidateMinutes: number[] = [];
  for (let cur = startMin; cur < endMin; cur += slotDuration) {
    const inBreak = breaks.some((b) => {
      const bs = parseTimeToMinutes(b.start_break);
      const be = parseTimeToMinutes(b.end_break);
      return cur >= bs && cur < be;
    });
    if (!inBreak) candidateMinutes.push(cur);
  }

  for (const ch of clinicHolidaysRaw) {
    if (normalizeDateYMD(ch.date) !== opts.appointmentDate) continue;
    const hs = parseTimeToMinutes(ch.start_time || "00:00");
    const he = parseTimeToMinutes(ch.end_time || "23:59");
    candidateMinutes = candidateMinutes.filter((m) => !(m >= hs && m <= he));
  }

  for (const dh of doctorHolidaysRaw) {
    if (normalizeDateYMD(dh.date) !== opts.appointmentDate) continue;
    const hs = parseTimeToMinutes(dh.start_time || "00:00");
    const he = parseTimeToMinutes(dh.end_time || "23:59");
    candidateMinutes = candidateMinutes.filter((m) => !(m >= hs && m <= he));
  }

  const blockedRanges = existingAppts.map((a) => {
    const s = parseTimeToMinutes(String(a.appointment_time || "00:00"));
    const dur = Number(a.duration || slotDuration);
    return [s, s + dur] as const;
  });

  if (blockedRanges.length > 0) {
    candidateMinutes = candidateMinutes.filter(
      (m) => !blockedRanges.some(([bs, be]) => m >= bs && m < be)
    );
  }

  if (opts.appointmentDate === todayStr) {
    const nowMin = getNowMinutesInTimeZone(effectiveTz);
    candidateMinutes = candidateMinutes.filter((m) => m > nowMin);
  }

  const rawSlots = candidateMinutes.map(minutesToHHMM);
  const formattedSlots = rawSlots.map((s) => formatTimeDisplay(s, effectiveFormat));

  return { rawSlots, formattedSlots };
}

export { computeSlotsFromBundle };

/**
 * Exact KiviCare Cancellation Charge calculator
 */
export async function calculateCancellationCharge(
  appointmentTotal: number,
  startDateTime: string | Date
): Promise<{ chargeAmount: number; chargeType: string; chargeValue: number; refundAmount: number }> {
  const isEnabled = (await getSetting("is_cancellation_charge", "0")) === "1";
  if (!isEnabled) {
    return { chargeAmount: 0, chargeType: "percentage", chargeValue: 0, refundAmount: round2(appointmentTotal) };
  }

  const chargeType = await getSetting("cancellation_type", "percentage");
  const chargeValue = Number(await getSetting("cancellation_charge", "0"));
  const chargeHours = Number(await getSetting("cancellation_charge_hours", "0"));

  const startMs = new Date(startDateTime).getTime();
  const hoursUntil = (startMs - Date.now()) / (1000 * 60 * 60);

  if (chargeHours > 0 && hoursUntil > chargeHours) {
    return { chargeAmount: 0, chargeType, chargeValue: 0, refundAmount: round2(appointmentTotal) };
  }

  const chargeAmount =
    chargeType === "percentage"
      ? round2((appointmentTotal * chargeValue) / 100)
      : round2(Math.min(appointmentTotal, chargeValue));

  return {
    chargeAmount,
    chargeType,
    chargeValue,
    refundAmount: Math.max(0, round2(appointmentTotal - chargeAmount)),
  };
}

/**
 * Pure, deterministic MedicsOnline waterfall commission split calculator.
 * Guarantees: platformShare + doctorCommissionAmt + vendorShare === baseServiceRevenue (when >= 0)
 * and Super Admin (platform) NEVER loses money to gateway charges or over-allocated doctor payouts.
 */
export function computeSafeCommissionSplit(params: {
  baseServiceRevenue: number;
  adminComms: Array<{ commission_type?: string; commission_value?: number }>;
  docComms: Array<{ commission_type?: string; commission_value?: number }>;
  multiVendorOn: boolean;
  hasVendor: boolean;
  doctorCommissionBasis?: "net_after_admin" | "gross_service";
  gatewayFeeProtection?: boolean;
  paymentMethod?: string | null;
  hospitalOverrideMode?: "per_doctor" | "hospital_override" | "salaried_zero";
  hospitalOverrideComms?: Array<{ commission_type?: string; commission_value?: number }>;
  doctorPayoutResponsibility?: "platform_escrow" | "hospital_pays_doctor";
}): {
  adminFee: number;
  doctorCommissionAmt: number;
  vendorShare: number;
  vendorGrossPool: number;
  platformShare: number;
  gatewayFloor: number;
  remainingAfterAdmin: number;
  ruleSource: "Hospital Salaried (0%)" | "Hospital Override Plan" | "Doctor Individual Plan";
  payerRole: "admin" | "vendor";
} {
  const base = Math.max(0, round2(params.baseServiceRevenue || 0));
  const basis = params.doctorCommissionBasis === "gross_service" ? "gross_service" : "net_after_admin";
  const protectGateway = params.gatewayFeeProtection !== false;
  const method = String(params.paymentMethod || "").toLowerCase().trim();
  const isDigitalGateway =
    method !== "" &&
    !["cash", "offline", "cod", "pay_at_clinic"].includes(method);

  // Nigerian/global standard digital processing buffer (1.5% + NGN 100, capped at 2,500)
  const gatewayFloor =
    protectGateway && isDigitalGateway && base > 0
      ? Math.min(base, Math.min(2500, round2(base * 0.015 + 100)))
      : 0;

  let rawAdminFee = 0;
  for (const c of params.adminComms) {
    const val = Number(c.commission_value || 0);
    rawAdminFee += c.commission_type === "fixed" ? val : (val * base) / 100;
  }
  rawAdminFee = round2(Math.max(0, rawAdminFee));

  const useMultiVendor = params.multiVendorOn && params.hasVendor;
  const adminFee = useMultiVendor
    ? Math.min(base, Math.max(rawAdminFee, gatewayFloor))
    : 0;

  const remainingAfterAdmin = useMultiVendor
    ? Math.max(0, round2(base - adminFee))
    : Math.max(0, round2(base - gatewayFloor));

  const overrideMode = params.hospitalOverrideMode || "per_doctor";
  let effectiveDocComms = params.docComms;
  let ruleSource: "Hospital Salaried (0%)" | "Hospital Override Plan" | "Doctor Individual Plan" =
    "Doctor Individual Plan";

  if (useMultiVendor && overrideMode === "salaried_zero") {
    effectiveDocComms = [];
    ruleSource = "Hospital Salaried (0%)";
  } else if (
    useMultiVendor &&
    overrideMode === "hospital_override" &&
    Array.isArray(params.hospitalOverrideComms) &&
    params.hospitalOverrideComms.length > 0
  ) {
    effectiveDocComms = params.hospitalOverrideComms;
    ruleSource = "Hospital Override Plan";
  }

  const doctorBase = basis === "gross_service" ? base : remainingAfterAdmin;
  let rawDoctorAmt = 0;
  for (const c of effectiveDocComms) {
    const val = Number(c.commission_value || 0);
    rawDoctorAmt += c.commission_type === "fixed" ? val : (val * doctorBase) / 100;
  }
  const doctorCommissionAmt = Math.min(remainingAfterAdmin, Math.max(0, round2(rawDoctorAmt)));

  const hospitalPaysDoctor =
    useMultiVendor && params.doctorPayoutResponsibility === "hospital_pays_doctor";
  const payerRole: "admin" | "vendor" = hospitalPaysDoctor ? "vendor" : "admin";

  // Net hospital revenue after both admin fee & doctor share
  const vendorShare = useMultiVendor
    ? Math.max(0, round2(remainingAfterAdmin - doctorCommissionAmt))
    : 0;

  // When Hospital Admin is designated to pay Doctor directly, Hospital's settlement pool equals
  // remainingAfterAdmin (hospital net + doctor share) so neither side double-pays or under-pays.
  const vendorGrossPool = useMultiVendor
    ? hospitalPaysDoctor
      ? remainingAfterAdmin
      : vendorShare
    : 0;

  const platformShare = useMultiVendor
    ? adminFee
    : Math.max(0, round2(base - doctorCommissionAmt));

  return {
    adminFee,
    doctorCommissionAmt,
    vendorShare,
    vendorGrossPool,
    platformShare,
    gatewayFloor,
    remainingAfterAdmin,
    ruleSource,
    payerRole,
  };
}

/**
 * Exact CommissionCalculationService parity for Appointments & Billing Records (Loss-Proof Waterfall)
 */
export async function recordAppointmentCommissions(opts: {
  appointmentId?: number | null;
  billingRecordId?: number | null;
  doctorId: number;
  clinicId: number;
  finalTotalAmount: number;
  bedCharges?: number;
  exclusiveTaxAmount?: number;
  paymentStatus: number; // 1 = paid -> 'unpaid' commission; 0 -> 'pending'
  paymentMethod?: string | null;
}): Promise<void> {
  await connectDB();
  const status = opts.paymentStatus === 1 ? "unpaid" : "pending";
  const apptId = Number(opts.appointmentId || 0);
  const billingId = Number(opts.billingRecordId || 0);
  const commissionableId = apptId || billingId;
  const commissionableType = apptId
    ? "Modules\\Appointment\\Models\\Appointment"
    : "Modules\\Appointment\\Models\\BillingRecord";
  if (!commissionableId) return;

  let bedCharges = opts.bedCharges;
  let exclusiveTaxAmount = opts.exclusiveTaxAmount;
  let resolvedPaymentMethod = opts.paymentMethod || "";

  const [apptDoc, txDoc, billingDoc, basisSetting, gatewaySetting] = await Promise.all([
    apptId
      ? Appointment.findOne({ id: apptId }).lean<{ service_id?: number }>()
      : null,
    apptId
      ? AppointmentTransaction.findOne({ appointment_id: apptId }).lean<{
          total_exclusive_tax?: number;
          tax_percentage?: string;
          transaction_type?: string;
        }>()
      : null,
    billingId
      ? BillingRecord.findOne({ id: billingId }).lean<{
          service_id?: number;
          bed_charges?: number;
          final_tax_amount?: number;
          payment_method?: string;
        }>()
      : apptId
      ? BillingRecord.findOne({ appointment_id: apptId }).lean<{
          service_id?: number;
          bed_charges?: number;
          final_tax_amount?: number;
          payment_method?: string;
        }>()
      : null,
    getSetting("doctor_commission_basis", "net_after_admin"),
    getSetting("gateway_fee_protection", "1"),
  ]);

  const resolvedServiceId = Number(apptDoc?.service_id || billingDoc?.service_id || 0);
  if (!resolvedPaymentMethod) {
    resolvedPaymentMethod = String(txDoc?.transaction_type || billingDoc?.payment_method || "");
  }

  if (bedCharges === undefined) {
    bedCharges = Number(billingDoc?.bed_charges || 0);
  }
  if (exclusiveTaxAmount === undefined) {
    exclusiveTaxAmount = Number(
      billingDoc?.final_tax_amount ?? txDoc?.total_exclusive_tax ?? 0
    );
    if (exclusiveTaxAmount === 0 && txDoc?.tax_percentage) {
      try {
        const parsedTax = JSON.parse(String(txDoc.tax_percentage));
        if (Array.isArray(parsedTax)) {
          exclusiveTaxAmount = parsedTax.reduce((s, item) => s + Number(item?.amount || 0), 0);
        }
      } catch {
        // ignore invalid JSON
      }
    }
  }

  const baseServiceRevenue = Math.max(
    0,
    round2(opts.finalTotalAmount - (bedCharges || 0) - (exclusiveTaxAmount || 0))
  );

  // Clear previous un-paid auto commission records for this record so re-calculation is idempotent
  await CommissionEarning.deleteMany({
    commissionable_id: commissionableId,
    commissionable_type: commissionableType,
    commission_status: { $ne: "paid" },
  });

  const [empCommRows, svcDoc, clinic, adminUser, multiVendorOn, adminComms] = await Promise.all([
    opts.doctorId
      ? EmployeeCommission.find({ employee_id: opts.doctorId, deleted_at: null }).lean<Array<{ commission_id: number }>>()
      : [],
    resolvedServiceId
      ? ClinicsService.findOne({ id: resolvedServiceId }).lean<{ vendor_id?: number }>()
      : null,
    Clinic.findOne({ id: opts.clinicId }).lean<{
      vendor_id?: number;
      doctor_commission_mode?: string;
      override_commission_id?: number | null;
      doctor_payout_responsibility?: string;
    }>(),
    User.findOne({ user_type: { $in: ["admin", "demo_admin"] } })
      .sort({ id: 1 })
      .lean<{ id: number }>(),
    isMultiVendor(),
    Commission.find({ type: "admin_fees", status: 1, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
  ]);

  const overrideCommId = Number(clinic?.override_commission_id || 0);
  const empCommIds = empCommRows.map((e) => Number(e.commission_id));
  const [docCommissions, hospitalOverrideComms] = await Promise.all([
    empCommIds.length
      ? Commission.find({ id: { $in: empCommIds }, status: 1, deleted_at: null }).lean<Array<Record<string, unknown>>>()
      : [],
    overrideCommId
      ? Commission.find({ id: overrideCommId, status: 1, deleted_at: null }).lean<Array<Record<string, unknown>>>()
      : [],
  ]);

  const resolvedVendorId = Number(svcDoc?.vendor_id || clinic?.vendor_id || 0);
  const vendor = resolvedVendorId
    ? await User.findOne({ id: resolvedVendorId, user_type: "vendor", deleted_at: null }).lean<{ id: number }>()
    : null;
  const adminId = adminUser?.id || 1;

  const overrideModeRaw = String(clinic?.doctor_commission_mode || "per_doctor");
  const hospitalOverrideMode =
    overrideModeRaw === "hospital_override" || overrideModeRaw === "salaried_zero"
      ? overrideModeRaw
      : "per_doctor";
  const doctorPayoutResponsibility =
    String(clinic?.doctor_payout_responsibility || "") === "hospital_pays_doctor"
      ? "hospital_pays_doctor"
      : "platform_escrow";

  const split = computeSafeCommissionSplit({
    baseServiceRevenue,
    adminComms: adminComms as Array<{ commission_type?: string; commission_value?: number }>,
    docComms: docCommissions as Array<{ commission_type?: string; commission_value?: number }>,
    multiVendorOn,
    hasVendor: Boolean(vendor),
    doctorCommissionBasis: basisSetting === "gross_service" ? "gross_service" : "net_after_admin",
    gatewayFeeProtection: gatewaySetting !== "0",
    paymentMethod: resolvedPaymentMethod,
    hospitalOverrideMode,
    hospitalOverrideComms: hospitalOverrideComms as Array<{ commission_type?: string; commission_value?: number }>,
    doctorPayoutResponsibility,
  });

  const effectiveDocRules =
    split.ruleSource === "Hospital Override Plan"
      ? hospitalOverrideComms
      : split.ruleSource === "Hospital Salaried (0%)"
      ? []
      : docCommissions;

  if (opts.doctorId && split.doctorCommissionAmt > 0) {
    await createWithAutoId(CommissionEarning, "commission_earnings", {
      employee_id: opts.doctorId,
      commissionable_id: commissionableId,
      commissionable_type: commissionableType,
      commission_amount: split.doctorCommissionAmt,
      commission_status: status,
      commissions: JSON.stringify({
        rules: effectiveDocRules,
        payer_role: split.payerRole,
        rule_source: split.ruleSource,
        clinic_id: opts.clinicId,
        vendor_id: vendor?.id || null,
      }),
      user_type: "doctor",
    });
  }

  if (multiVendorOn && vendor) {
    await createWithAutoId(CommissionEarning, "commission_earnings", {
      employee_id: adminId,
      commissionable_id: commissionableId,
      commissionable_type: commissionableType,
      commission_amount: split.adminFee,
      commission_status: status,
      commissions: JSON.stringify({
        rules: adminComms,
        gateway_floor: split.gatewayFloor,
        basis: basisSetting,
      }),
      user_type: "admin",
    });

    await createWithAutoId(CommissionEarning, "commission_earnings", {
      employee_id: vendor.id,
      commissionable_id: commissionableId,
      commissionable_type: commissionableType,
      commission_amount: split.vendorGrossPool,
      commission_status: status,
      commissions: JSON.stringify({
        note:
          split.payerRole === "vendor"
            ? "Hospital Gross Pool (Includes Doctor Commission Payable by Hospital)"
            : "Remaining Hospital/Vendor Net Revenue",
        hospital_net: split.vendorShare,
        doctor_commission_included: split.payerRole === "vendor" ? split.doctorCommissionAmt : 0,
        payer_role: split.payerRole,
        rule_source: split.ruleSource,
      }),
      user_type: "vendor",
    });
  } else {
    await createWithAutoId(CommissionEarning, "commission_earnings", {
      employee_id: adminId,
      commissionable_id: commissionableId,
      commissionable_type: commissionableType,
      commission_amount: split.platformShare,
      commission_status: status,
      commissions: JSON.stringify({ note: "Remaining Platform Revenue" }),
      user_type: "admin",
    });
  }
}

/**
 * Exact Profit-Based Pharma Commission distribution
 */
export async function recordPharmaEncounterCommissions(
  encounterId: number,
  pharmaUserId?: number | null
): Promise<void> {
  await connectDB();
  const prescriptions = await EncounterPrescription.find({
    encounter_id: encounterId,
    deleted_at: null,
  }).lean<Array<Record<string, unknown>>>();

  let totalProfit = 0;
  let inferredMedPharmaId = 0;
  for (const p of prescriptions) {
    if (!p.medicine_id) continue;
    const med = await Medicine.findOne({ id: p.medicine_id }).lean<{
      selling_price?: number;
      purchase_price?: number;
      pharma_id?: number;
    }>();
    if (!med) continue;
    if (!inferredMedPharmaId && med.pharma_id) inferredMedPharmaId = Number(med.pharma_id);
    const profitPerUnit = Number(med.selling_price || 0) - Number(med.purchase_price || 0);
    totalProfit += profitPerUnit * Number(p.quantity || 1);
  }
  totalProfit = round2(Math.max(0, totalProfit));
  if (totalProfit <= 0) return;

  const enc = await PatientEncounter.findOne({ id: encounterId }).lean<{
    pharma_id?: number;
    clinic_id?: number;
    vendor_id?: number;
  }>();
  const multiVendorOn = await isMultiVendor();
  const clinic = enc?.clinic_id
    ? await Clinic.findOne({ id: Number(enc.clinic_id) }).lean<{
        vendor_id?: number;
        doctor_payout_responsibility?: string;
      }>()
    : null;
  const hospitalPaysStaffDirectly =
    String(clinic?.doctor_payout_responsibility || "") === "hospital_pays_doctor";

  let resolvedVendorId = Number(enc?.vendor_id || clinic?.vendor_id || 0);
  if (!resolvedVendorId && inferredMedPharmaId) {
    const maybeVendor = await User.findOne({
      id: inferredMedPharmaId,
      user_type: "vendor",
      deleted_at: null,
    }).lean<{ id: number }>();
    if (maybeVendor) resolvedVendorId = Number(maybeVendor.id);
  }
  const vendor =
    multiVendorOn && resolvedVendorId
      ? await User.findOne({ id: resolvedVendorId, user_type: "vendor", deleted_at: null }).lean<{ id: number }>()
      : null;

  // Resolve active pharmacist (user_type === "pharma" ONLY — never misclassify vendor self-managed pharmacy as pharma staff)
  const candidatePharmaId = Number(pharmaUserId || 0) || inferredMedPharmaId || Number(enc?.pharma_id || 0);
  let pharmaStaff = candidatePharmaId
    ? await User.findOne({ id: candidatePharmaId, user_type: "pharma", deleted_at: null }).lean<{ id: number }>()
    : null;

  if (!pharmaStaff && enc?.clinic_id) {
    pharmaStaff = await User.findOne({
      user_type: "pharma",
      clinic_id: Number(enc.clinic_id),
      status: 1,
      deleted_at: null,
    })
      .sort({ id: 1 })
      .lean<{ id: number }>();
  }
  if (!pharmaStaff && !vendor) {
    pharmaStaff = await User.findOne({
      user_type: "pharma",
      status: 1,
      deleted_at: null,
    })
      .sort({ id: 1 })
      .lean<{ id: number }>();
  }

  await CommissionEarning.deleteMany({
    commissionable_id: encounterId,
    commissionable_type: "Modules\\Appointment\\Models\\PatientEncounter",
    commission_status: { $ne: "paid" },
  });

  let pharmaAmt = 0;
  const minAdminPctSetting = Math.min(
    90,
    Math.max(0, Number(await getSetting("pharma_min_admin_percent", "10")) || 0)
  );
  const minAdminReserve = round2((totalProfit * minAdminPctSetting) / 100);
  const maxPharmaCap = Math.max(0, round2(totalProfit - minAdminReserve));

  if (pharmaStaff) {
    const empIds = (
      await EmployeeCommission.find({ employee_id: pharmaStaff.id, deleted_at: null }).lean<Array<{ commission_id: number }>>()
    ).map((r) => Number(r.commission_id));

    const pharmaComms = empIds.length
      ? await Commission.find({
          type: "pharma_commission",
          status: 1,
          deleted_at: null,
          id: { $in: empIds },
        }).lean<Array<Record<string, unknown>>>()
      : [];

    for (const c of pharmaComms) {
      const val = Number(c.commission_value || 0);
      pharmaAmt += c.commission_type === "fixed" ? val : (totalProfit * val) / 100;
    }
    pharmaAmt = Math.min(maxPharmaCap, Math.max(0, round2(pharmaAmt)));

    if (pharmaAmt > 0) {
      await createWithAutoId(CommissionEarning, "commission_earnings", {
        employee_id: pharmaStaff.id,
        commissionable_id: encounterId,
        commissionable_type: "Modules\\Appointment\\Models\\PatientEncounter",
        commission_amount: pharmaAmt,
        commission_status: "unpaid",
        commissions: JSON.stringify({
          rules: pharmaComms,
          payer_role: multiVendorOn && vendor && hospitalPaysStaffDirectly ? "vendor" : "admin",
          clinic_id: enc?.clinic_id || null,
          vendor_id: vendor?.id || null,
        }),
        user_type: "pharma",
      });
    }
  }

  const afterPharma = Math.max(0, round2(totalProfit - pharmaAmt));
  const adminUser = await User.findOne({ user_type: { $in: ["admin", "demo_admin"] } })
    .sort({ id: 1 })
    .lean<{ id: number }>();

  if (multiVendorOn && vendor) {
    // Clinic-Owned Pharmacy (Multi-Vendor): Super Admin takes platform reserve; Clinic Admin keeps remaining pharmacy profit
    const adminPlatformCut = Math.min(totalProfit, minAdminReserve);
    const poolAfterAdmin = Math.max(0, round2(totalProfit - adminPlatformCut));
    const vendorNetProfit = Math.max(0, round2(poolAfterAdmin - pharmaAmt));
    const vendorGrossPool = hospitalPaysStaffDirectly ? poolAfterAdmin : vendorNetProfit;

    if (adminUser && adminPlatformCut > 0) {
      await createWithAutoId(CommissionEarning, "commission_earnings", {
        employee_id: adminUser.id,
        commissionable_id: encounterId,
        commissionable_type: "Modules\\Appointment\\Models\\PatientEncounter",
        commission_amount: adminPlatformCut,
        commission_status: "unpaid",
        commissions: JSON.stringify({
          note: `Platform Reserve on Clinic Pharmacy (${minAdminPctSetting}%)`,
          clinic_id: enc?.clinic_id || null,
          vendor_id: vendor.id,
        }),
        user_type: "admin",
      });
    }

    if (vendorGrossPool > 0) {
      await createWithAutoId(CommissionEarning, "commission_earnings", {
        employee_id: vendor.id,
        commissionable_id: encounterId,
        commissionable_type: "Modules\\Appointment\\Models\\PatientEncounter",
        commission_amount: vendorGrossPool,
        commission_status: "unpaid",
        commissions: JSON.stringify({
          note: hospitalPaysStaffDirectly
            ? "Clinic-Owned Pharmacy Pool (Includes Pharmacist Share Payable by Clinic Admin)"
            : "Clinic-Owned Pharmacy Net Profit (After Platform Fee & Pharmacist Share)",
          clinic_id: enc?.clinic_id || null,
          hospital_net: vendorNetProfit,
          pharma_commission: pharmaAmt,
          payer_role: hospitalPaysStaffDirectly ? "vendor" : "admin",
          admin_reserve: adminPlatformCut,
        }),
        user_type: "vendor",
      });
    }
  } else if (adminUser && afterPharma > 0) {
    // Platform / Single-Clinic Pharmacy: Super Admin keeps remainder profit after pharmacist commission
    await createWithAutoId(CommissionEarning, "commission_earnings", {
      employee_id: adminUser.id,
      commissionable_id: encounterId,
      commissionable_type: "Modules\\Appointment\\Models\\PatientEncounter",
      commission_amount: afterPharma,
      commission_status: "unpaid",
      commissions: JSON.stringify({ note: "Remaining Profit after Pharma Commission" }),
      user_type: "admin",
    });
  }
}

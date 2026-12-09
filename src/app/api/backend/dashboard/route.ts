import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  getPrimaryBackendRole,
  isBackendStaff,
  resolveTenantScope,
} from "@/lib/rbac";
import { getMediaMap } from "@/lib/media";
import { getSettingsMap } from "@/lib/settings";
import { isGoogleCalendarTokenConnected, isGoogleTokenMissingScope } from "@/lib/telemed";
import { cachedDashboard } from "@/lib/backend-cache";
import {
  Appointment,
  AppointmentTransaction,
  BillingRecord,
  Clinic,
  ClinicsService,
  CommissionEarning,
  EncounterPrescription,
  EncounterPrescriptionBillingDetail,
  Medicine,
  PatientEncounter,
  PurchasedOrder,
  Supplier,
  User,
} from "@/models";

function getPeriodCutoff(period: string): string | null {
  const now = new Date();
  if (period === "week") {
    return new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  }
  if (period === "month") {
    return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  }
  if (period === "year") {
    return new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10);
  }
  return null;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isBackendStaff(user)) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const scope = await resolveTenantScope(user);
  const actualRole = getPrimaryBackendRole(user) || "admin";
  const sp = request.nextUrl.searchParams;
  const requestedRole = sp.get("role");
  const effectiveRole =
    scope.isSuperAdmin &&
    requestedRole &&
    ["admin", "demo_admin", "vendor", "doctor", "receptionist", "pharma"].includes(requestedRole)
      ? requestedRole
      : actualRole;

  const dateFrom = sp.get("from") || "";
  const dateTo = sp.get("to") || "";
  const statusPeriod = (sp.get("status_period") || "year").toLowerCase();
  const revenuePeriod = (sp.get("revenue_period") || "year").toLowerCase();

  const cacheKey = `dash:${user.id}:${effectiveRole}:${scope.multiVendorEnabled ? 1 : 0}:${dateFrom}:${dateTo}:${statusPeriod}:${revenuePeriod}`;
  const payload = await cachedDashboard(cacheKey, async () => {
  const today = new Date().toISOString().slice(0, 10);
  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // Strictly role-scoped filters so every new user starts on a 100% clean slate
  const scopedClinics = scope.clinicIds.length ? scope.clinicIds : [-1];
  const isPlatformAdminView =
    (effectiveRole === "admin" || effectiveRole === "demo_admin") && scope.multiVendorEnabled;

  const apptFilter: Record<string, unknown> = { deleted_at: null };
  if (dateFrom && dateTo) {
    apptFilter.appointment_date = { $gte: dateFrom, $lte: dateTo };
  }
  if (effectiveRole === "doctor") {
    apptFilter.doctor_id = user.id;
  } else if (effectiveRole === "vendor" || effectiveRole === "receptionist") {
    apptFilter.clinic_id = { $in: scopedClinics };
  } else if (effectiveRole === "pharma") {
    apptFilter.id = -1; // Pharmacy dashboard is medicine/prescription-scoped
  } else if (!isPlatformAdminView) {
    apptFilter.clinic_id = { $in: scopedClinics };
  }

  // Scoped encounter & pharma filters
  const encFilter: Record<string, unknown> = { deleted_at: null };
  if (effectiveRole === "doctor") {
    encFilter.doctor_id = user.id;
  } else if (!isPlatformAdminView) {
    encFilter.clinic_id = { $in: scopedClinics };
  }

  const medFilter: Record<string, unknown> = { deleted_at: null };
  if (effectiveRole === "pharma") {
    medFilter.pharma_id = user.id;
  } else if (effectiveRole === "vendor") {
    medFilter.$or = [
      ...(scope.pharmaIds.length ? [{ pharma_id: { $in: scope.pharmaIds } }] : []),
      ...(scope.clinicIds.length ? [{ clinic_id: { $in: scope.clinicIds } }] : []),
      { created_by: user.id },
    ];
  } else if (!isPlatformAdminView) {
    medFilter.id = -1;
  }

  const supplierFilter: Record<string, unknown> = { deleted_at: null };
  if (effectiveRole === "pharma") {
    supplierFilter.$or = [{ pharma_id: user.id }, { created_by: user.id }];
  } else if (effectiveRole === "vendor") {
    supplierFilter.$or = [
      ...(scope.pharmaIds.length ? [{ pharma_id: { $in: scope.pharmaIds } }] : []),
      { created_by: user.id },
    ];
  } else if (!isPlatformAdminView) {
    supplierFilter.id = -1;
  }

  const orderFilter: Record<string, unknown> = { deleted_at: null };
  if (effectiveRole === "pharma") {
    orderFilter.$or = [{ pharma_id: user.id }, { created_by: user.id }];
  } else if (effectiveRole === "vendor") {
    orderFilter.$or = [
      ...(scope.pharmaIds.length ? [{ pharma_id: { $in: scope.pharmaIds } }] : []),
      { created_by: user.id },
    ];
  } else if (!isPlatformAdminView) {
    orderFilter.id = -1;
  }

  const clinicFilter: Record<string, unknown> = { deleted_at: null };
  if (effectiveRole === "vendor") {
    clinicFilter.vendor_id = user.id;
  } else if (!isPlatformAdminView) {
    clinicFilter.id = { $in: scopedClinics };
  }

  const serviceFilter: Record<string, unknown> = { status: 1, deleted_at: null };
  if (effectiveRole === "vendor") {
    serviceFilter.$or = [
      { vendor_id: user.id },
      ...(scope.serviceIds.length ? [{ id: { $in: scope.serviceIds } }] : []),
    ];
  } else if (effectiveRole === "doctor" || effectiveRole === "receptionist") {
    serviceFilter.id = { $in: scope.serviceIds.length ? scope.serviceIds : [-1] };
  } else if (effectiveRole === "pharma") {
    serviceFilter.id = -1;
  } else if (!isPlatformAdminView) {
    serviceFilter.id = { $in: scope.serviceIds.length ? scope.serviceIds : [-1] };
  }

  // Commissions scoped strictly to role / tenant
  const commFilter: Record<string, unknown> = {
    commission_status: { $in: ["paid", "unpaid"] },
    deleted_at: null,
  };
  if (effectiveRole === "doctor") {
    commFilter.employee_id = user.id;
    commFilter.user_type = "doctor";
  } else if (effectiveRole === "vendor") {
    commFilter.employee_id = user.id;
    commFilter.user_type = "vendor";
  } else if (effectiveRole === "pharma") {
    commFilter.employee_id = user.id;
    commFilter.user_type = "pharma";
  } else if (effectiveRole === "receptionist") {
    commFilter.id = -1;
  }

  // Wave 1: Fetch all independent primary collections & counts in parallel
  const [
    appointments,
    adminTotalUsers,
    adminActiveUsers,
    totalVendors,
    totalDoctors,
    totalClinics,
    totalServices,
    totalReceptionists,
    totalPharma,
    medicinesList,
    suppliersList,
    scopedEncounters,
    totalOrders,
    commissions,
    recentVendors,
    scopedClinicsDocs,
    doctorTelemedData,
  ] = await Promise.all([
    Appointment.find(apptFilter)
      .select("id user_id doctor_id clinic_id service_id status appointment_date appointment_time start_date_time total_amount cancellation_charge_amount created_at")
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>(),
    isPlatformAdminView
      ? User.countDocuments({ user_type: "user", deleted_at: null })
      : Promise.resolve(0),
    isPlatformAdminView
      ? User.countDocuments({ user_type: "user", status: 1, deleted_at: null })
      : Promise.resolve(0),
    isPlatformAdminView
      ? User.countDocuments({ user_type: "vendor", status: 1, deleted_at: null })
      : Promise.resolve(0),
    isPlatformAdminView
      ? User.countDocuments({ user_type: "doctor", status: 1, deleted_at: null })
      : effectiveRole === "vendor" || effectiveRole === "receptionist"
      ? Promise.resolve(scope.doctorIds.length)
      : effectiveRole === "doctor"
      ? Promise.resolve(1)
      : Promise.resolve(0),
    Clinic.countDocuments({ ...clinicFilter, status: 1 }),
    ClinicsService.countDocuments(serviceFilter),
    isPlatformAdminView
      ? User.countDocuments({ user_type: "receptionist", status: 1, deleted_at: null })
      : effectiveRole === "vendor"
      ? Promise.resolve(scope.receptionistIds.length)
      : Promise.resolve(0),
    isPlatformAdminView
      ? User.countDocuments({ user_type: "pharma", deleted_at: null })
      : effectiveRole === "vendor"
      ? Promise.resolve(scope.pharmaIds.length)
      : Promise.resolve(0),
    Medicine.find(medFilter)
      .select("id name quntity re_order_level expiry_date")
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>(),
    Supplier.find(supplierFilter)
      .select("id first_name last_name email contact_number status")
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>(),
    PatientEncounter.find(encFilter)
      .select("id encounter_date user_id doctor_id prescription_payment_status created_at")
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>(),
    PurchasedOrder.countDocuments(orderFilter),
    CommissionEarning.find(commFilter)
      .select("user_type commission_amount")
      .lean<Array<Record<string, unknown>>>(),
    isPlatformAdminView
      ? User.find({ user_type: "vendor", deleted_at: null })
          .select("id first_name last_name email status email_verified_at created_at")
          .sort({ id: -1 })
          .limit(5)
          .lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    Clinic.find(clinicFilter).select("id name file_url").lean<Array<Record<string, unknown>>>(),
    effectiveRole === "doctor"
      ? Promise.all([
          getSettingsMap(),
          User.findOne({ id: user.id }).select("is_telmet google_access_token").lean<{ is_telmet?: number; google_access_token?: string }>(),
        ])
      : Promise.resolve(null),
  ]);

  const apptIds = appointments.map((a) => Number(a.id)).filter(Boolean);
  const distinctApptPatientIds = Array.from(
    new Set(appointments.map((a) => Number(a.user_id || 0)).filter(Boolean))
  );
  const totalUsers = isPlatformAdminView
    ? adminTotalUsers
    : effectiveRole === "pharma"
    ? 0
    : distinctApptPatientIds.length;

  const expiredMedicines = medicinesList.filter(
    (m) => m.expiry_date && String(m.expiry_date).slice(0, 10) < today
  ).length;
  const expiringSoonMedicines = medicinesList.filter((m) => {
    const exp = String(m.expiry_date || "").slice(0, 10);
    return exp >= today && exp <= in30Days;
  }).length;
  const lowStockMedicines = medicinesList.filter(
    (m) => Number(m.quntity || 0) <= Number(m.re_order_level || 0)
  ).length;

  const scopedEncIds = scopedEncounters.map((e) => Number(e.id)).filter(Boolean);
  const needsCalendar = effectiveRole === "doctor" || effectiveRole === "receptionist";
  const calSlice = needsCalendar ? appointments.slice(0, 200) : appointments.slice(0, 12);
  const docIds = Array.from(new Set(calSlice.map((a) => Number(a.doctor_id)).filter(Boolean)));
  const svcIds = Array.from(new Set(calSlice.map((a) => Number(a.service_id)).filter(Boolean)));
  const vendorIds = recentVendors.map((v) => Number(v.id)).filter(Boolean);

  // Wave 2: Run all dependent hydrations & media lookups in ONE parallel Promise.all
  const [
    scopedActiveUsers,
    txs,
    paidBillings,
    rxRows,
    rxBills,
    patients,
    docs,
    svcs,
    vendorMedia,
    clinicMediaMap,
  ] = await Promise.all([
    !isPlatformAdminView && effectiveRole !== "pharma" && distinctApptPatientIds.length
      ? User.countDocuments({ id: { $in: distinctApptPatientIds }, status: 1, deleted_at: null })
      : Promise.resolve(adminActiveUsers),
    apptIds.length
      ? AppointmentTransaction.find({ appointment_id: { $in: apptIds } })
          .select("appointment_id payment_status advance_payment_status transaction_type total_amount")
          .lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    apptIds.length
      ? BillingRecord.find({ appointment_id: { $in: apptIds } })
          .select("appointment_id payment_status final_total_amount bed_charges")
          .lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    scopedEncIds.length
      ? EncounterPrescription.find({ encounter_id: { $in: scopedEncIds }, deleted_at: null })
          .select("encounter_id total_amount")
          .sort({ id: -1 })
          .lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    scopedEncIds.length
      ? EncounterPrescriptionBillingDetail.find({ encounter_id: { $in: scopedEncIds } })
          .select("encounter_id total_amount payment_status")
          .lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    distinctApptPatientIds.length
      ? User.find({ id: { $in: distinctApptPatientIds } })
          .select("id first_name last_name date_of_birth")
          .lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    docIds.length ? User.find({ id: { $in: docIds } }).select("id first_name last_name").lean<Array<Record<string, unknown>>>() : Promise.resolve([]),
    svcIds.length ? ClinicsService.find({ id: { $in: svcIds } }).select("id name").lean<Array<Record<string, unknown>>>() : Promise.resolve([]),
    vendorIds.length ? getMediaMap("User", vendorIds, "profile_image") : Promise.resolve(new Map<number, string>()),
    scopedClinicsDocs.length
      ? getMediaMap(/Clinics?$/i, scopedClinicsDocs.map((c) => Number(c.id)), "file_url")
      : Promise.resolve(new Map<number, string>()),
  ]);

  const activeUsers = isPlatformAdminView
    ? adminActiveUsers
    : effectiveRole === "pharma"
    ? 0
    : scopedActiveUsers;

  const rxRowsByEncMap = new Map<number, Array<Record<string, unknown>>>();
  for (const r of rxRows) {
    const eid = Number(r.encounter_id);
    const list = rxRowsByEncMap.get(eid) || [];
    list.push(r);
    rxRowsByEncMap.set(eid, list);
  }
  const totalPrescriptions = rxRowsByEncMap.size;

  const txMap = new Map(txs.map((t) => [Number(t.appointment_id), t]));
  const billByApptMap = new Map(paidBillings.map((b) => [Number(b.appointment_id), b]));

  const statusCutoff = !dateFrom ? getPeriodCutoff(statusPeriod) : null;
  const revCutoff = !dateFrom ? getPeriodCutoff(revenuePeriod) : null;

  const statusChart: Record<string, number> = {
    pending: 0,
    confirmed: 0,
    check_in: 0,
    checkout: 0,
    cancelled: 0,
  };
  let totalRevenue = 0;
  let totalCancellationRevenue = 0;
  const monthlyRevenue = new Array<number>(12).fill(0);
  const monthlyCounts = new Array<number>(12).fill(0);

  if (effectiveRole === "pharma") {
    const rxBillMap = new Map(rxBills.map((b) => [Number(b.encounter_id), b]));
    for (const enc of scopedEncounters) {
      const eid = Number(enc.id);
      if (!rxRowsByEncMap.has(eid)) continue;
      const encDate = String(enc.encounter_date || String(enc.created_at || "").slice(0, 10));
      const bill = rxBillMap.get(eid);
      const amt = Number(bill?.total_amount || 0);
      if (Number(bill?.payment_status ?? enc.prescription_payment_status ?? 0) === 1) {
        totalRevenue += amt;
      }
      if (!revCutoff || encDate >= revCutoff) {
        const dt = new Date(encDate);
        if (!isNaN(dt.getTime())) {
          const m = dt.getMonth();
          monthlyCounts[m]++;
          monthlyRevenue[m] += amt;
        }
      }
    }
    const availableCount = Math.max(0, medicinesList.length - expiredMedicines - lowStockMedicines);
    statusChart.confirmed = availableCount;
    statusChart.pending = lowStockMedicines;
    statusChart.check_in = expiringSoonMedicines;
    statusChart.checkout = totalPrescriptions;
    statusChart.cancelled = expiredMedicines;
  } else {
    for (const a of appointments) {
      const apptDateStr = String(a.appointment_date || "");
      const st = String(a.status || "pending");
      if (!statusCutoff || apptDateStr >= statusCutoff) {
        if (st in statusChart) statusChart[st]++;
      }

      const tx = txMap.get(Number(a.id));
      const bill = billByApptMap.get(Number(a.id));
      if (st === "checkout" && Number(tx?.payment_status ?? bill?.payment_status ?? 0) === 1) {
        totalRevenue += Number(bill?.final_total_amount ?? tx?.total_amount ?? a.total_amount ?? 0);
      }
      totalCancellationRevenue += Number(a.cancellation_charge_amount || 0);

      if (!revCutoff || apptDateStr >= revCutoff) {
        const dt = new Date(String(a.appointment_date || a.created_at || new Date()));
        if (!isNaN(dt.getTime())) {
          const m = dt.getMonth();
          monthlyCounts[m]++;
          monthlyRevenue[m] += Number(a.total_amount || 0);
        }
      }
    }

    if (Object.values(statusChart).every((v) => v === 0) && appointments.length > 0) {
      for (const a of appointments) {
        const st = String(a.status || "pending");
        if (st in statusChart) statusChart[st]++;
      }
    }
    if (monthlyRevenue.every((v) => v === 0) && appointments.length > 0) {
      for (const a of appointments) {
        const dt = new Date(String(a.appointment_date || a.created_at || new Date()));
        if (!isNaN(dt.getTime())) {
          const m = dt.getMonth();
          monthlyCounts[m]++;
          monthlyRevenue[m] += Number(a.total_amount || 0);
        }
      }
    }
  }

  const adminEarning = commissions
    .filter((c) => c.user_type === "admin")
    .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
  const doctorEarning = commissions
    .filter((c) => c.user_type === "doctor")
    .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
  const clinicCommission = commissions
    .filter((c) => c.user_type === "vendor")
    .reduce((s, c) => s + Number(c.commission_amount || 0), 0);
  const vendorBedCharges =
    effectiveRole === "vendor"
      ? paidBillings
          .filter((b) => Number(b.payment_status) === 1)
          .reduce((s, b) => s + Number(b.bed_charges || 0), 0)
      : 0;
  const clinicEarning = clinicCommission + vendorBedCharges;
  const pharmaEarning = commissions
    .filter((c) => c.user_type === "pharma")
    .reduce((s, c) => s + Number(c.commission_amount || 0), 0);

  const pMap = new Map(patients.map((p) => [Number(p.id), p]));
  let childCount = 0;
  let adultCount = 0;
  let oldCount = 0;
  const nowYear = new Date().getFullYear();
  for (const p of patients) {
    if (!p.date_of_birth) {
      adultCount++;
      continue;
    }
    const y = new Date(String(p.date_of_birth)).getFullYear();
    const age = nowYear - y;
    if (age < 25) childCount++;
    else if (age >= 50) oldCount++;
    else adultCount++;
  }

  const dMap = new Map(docs.map((d) => [Number(d.id), `Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim()]));
  const sMap = new Map(svcs.map((s) => [Number(s.id), String(s.name || "")]));
  const cMap = new Map(scopedClinicsDocs.map((c) => [Number(c.id), String(c.name || "")]));

  const topClinicAgg = new Map<number, { count: number; amount: number }>();
  for (const a of appointments) {
    const cid = Number(a.clinic_id || 0);
    if (!cid) continue;
    const prev = topClinicAgg.get(cid) || { count: 0, amount: 0 };
    const tx = txMap.get(Number(a.id));
    prev.count += 1;
    if (String(a.status) === "checkout" || Number(tx?.payment_status) === 1) {
      prev.amount += Number(tx?.total_amount || a.total_amount || 0);
    }
    topClinicAgg.set(cid, prev);
  }

  const topClinics =
    effectiveRole === "vendor" || isPlatformAdminView
      ? scopedClinicsDocs
          .map((c) => {
            const cid = Number(c.id);
            const agg = topClinicAgg.get(cid) || { count: 0, amount: 0 };
            return {
              clinic_id: cid,
              clinic_name: String(c.name || `Clinic #${cid}`),
              clinic_image: clinicMediaMap.get(cid) || "/img/frontend/clinic-img.jpeg",
              appointment_count: agg.count,
              total_amount: round2(agg.amount),
            };
          })
          .sort((a, b) => b.total_amount - a.total_amount || b.appointment_count - a.appointment_count)
          .slice(0, 10)
      : [];

  // Pharma extra lists
  let latestPrescriptions: Array<Record<string, unknown>> = [];
  let topSuppliers: Array<Record<string, unknown>> = [];
  let lowStockAlerts: Array<Record<string, unknown>> = [];
  if (effectiveRole === "pharma") {
    const rxEncIds = Array.from(new Set(rxRows.map((r) => Number(r.encounter_id)))).slice(0, 6);
    const rxEncs = scopedEncounters.filter((e) => rxEncIds.includes(Number(e.id)));
    const rxUids = Array.from(
      new Set(rxEncs.flatMap((e) => [Number(e.user_id || 0), Number(e.doctor_id || 0)]).filter(Boolean))
    );
    const rxUsers = rxUids.length
      ? await User.find({ id: { $in: rxUids } }).select("id first_name last_name").lean<Array<Record<string, unknown>>>()
      : [];
    const rxUMap = new Map(rxUsers.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
    const rxBillMap = new Map(rxBills.map((b) => [Number(b.encounter_id), b]));

    latestPrescriptions = rxEncs.map((e) => {
      const eid = Number(e.id);
      const items = rxRowsByEncMap.get(eid) || [];
      const bill = rxBillMap.get(eid);
      const sub = items.reduce((s, i) => s + Number(i.total_amount || 0), 0);
      return {
        encounter_id: eid,
        encounter_date: e.encounter_date,
        patient_name: rxUMap.get(Number(e.user_id)) || `Patient #${e.user_id}`,
        doctor_name: rxUMap.get(Number(e.doctor_id)) ? `Dr. ${rxUMap.get(Number(e.doctor_id))}` : "Doctor",
        item_count: items.length,
        total_amount: round2(Number(bill?.total_amount || sub)),
        payment_status: Number(bill?.payment_status ?? e.prescription_payment_status ?? 0),
      };
    });

    topSuppliers = suppliersList.slice(0, 5).map((s) => ({
      id: Number(s.id),
      name: `${s.first_name || ""} ${s.last_name || ""}`.trim() || String(s.email || `Supplier #${s.id}`),
      email: String(s.email || ""),
      contact_number: String(s.contact_number || ""),
      status: Number(s.status ?? 1),
    }));

    lowStockAlerts = medicinesList
      .filter(
        (m) =>
          Number(m.quntity || 0) <= Number(m.re_order_level || 0) ||
          (m.expiry_date && String(m.expiry_date).slice(0, 10) < today)
      )
      .slice(0, 6)
      .map((m) => ({
        id: Number(m.id),
        name: String(m.name || ""),
        quntity: Number(m.quntity || 0),
        re_order_level: Number(m.re_order_level || 0),
        expiry_date: m.expiry_date ? String(m.expiry_date).slice(0, 10) : "",
      }));
  }

  const hydrateAppt = (a: Record<string, unknown>) => {
    const p = pMap.get(Number(a.user_id));
    const tx = txMap.get(Number(a.id));
    return {
      id: a.id,
      patient_name: p ? `${p.first_name || ""} ${p.last_name || ""}`.trim() : "Patient",
      doctor_name: dMap.get(Number(a.doctor_id)) || "Doctor",
      clinic_name: cMap.get(Number(a.clinic_id)) || "Clinic",
      service_name: sMap.get(Number(a.service_id)) || "Service",
      appointment_date: a.appointment_date,
      appointment_time: a.appointment_time,
      status: a.status,
      total_amount: Number(tx?.total_amount || a.total_amount || 0),
      payment_status: Number(tx?.payment_status || 0),
      advance_payment_status: Number(tx?.advance_payment_status || 0),
      payment_method: String(tx?.transaction_type || "cash"),
    };
  };

  const availableMedicines = Math.max(0, medicinesList.length - expiredMedicines - lowStockMedicines);
  let telemedStatus: {
    google_meet_enabled: boolean;
    doctor_google_connected: boolean;
    doctor_google_scope_missing?: boolean;
  } | undefined;
  if (effectiveRole === "doctor" && doctorTelemedData) {
    const [settings, docUser] = doctorTelemedData;
    telemedStatus = {
      google_meet_enabled: settings.google_meet_method === "1",
      doctor_google_connected: isGoogleCalendarTokenConnected(docUser),
      doctor_google_scope_missing: Boolean(docUser?.is_telmet === 1 && isGoogleTokenMissingScope(docUser?.google_access_token)),
    };
  }

  return {
    status: true,
    role: effectiveRole,
    telemed_status: telemedStatus,
    kpis: {
      total_appointments: appointments.length,
      total_revenue: round2(totalRevenue + totalCancellationRevenue),
      total_users: totalUsers,
      active_users: activeUsers,
      total_vendors: totalVendors,
      total_doctors: totalDoctors,
      total_clinics: totalClinics,
      total_services: totalServices,
      total_receptionists: totalReceptionists,
      total_pharma: totalPharma,
      total_medicines: medicinesList.length,
      available_medicines: availableMedicines,
      expired_medicines: expiredMedicines,
      expiring_soon_medicines: expiringSoonMedicines,
      low_stock_medicines: lowStockMedicines,
      total_suppliers: suppliersList.length,
      total_prescriptions: totalPrescriptions,
      total_orders: totalOrders,
      admin_earning: round2(adminEarning),
      doctor_earning: round2(doctorEarning),
      clinic_earning: round2(clinicEarning),
      pharma_earning: round2(pharmaEarning),
    },
    charts: {
      appointment_status: statusChart,
      revenue_months: monthLabels,
      revenue_values: monthlyRevenue.map((v) => round2(v)),
      booking_counts: monthlyCounts,
      age_groups: { child: childCount, adult: adultCount, old: oldCount },
    },
    upcoming_appointments: appointments
      .filter((a) => !["checkout", "cancelled"].includes(String(a.status)))
      .slice(0, 6)
      .map(hydrateAppt),
    payment_history: appointments.slice(0, 10).map(hydrateAppt),
    calendar_events: needsCalendar
      ? calSlice.map((a) => ({
          ...hydrateAppt(a),
          start_date_time: a.start_date_time ? String(a.start_date_time) : String(a.appointment_date || ""),
        }))
      : [],
    top_clinics: topClinics,
    recent_vendors: recentVendors.map((v) => ({
      id: v.id,
      full_name: `${v.first_name || ""} ${v.last_name || ""}`.trim(),
      email: v.email,
      status: v.status,
      verified: Boolean(v.email_verified_at),
      profile_image: vendorMedia.get(Number(v.id)) || "/img/avatar/avatar.webp",
      created_at: v.created_at ? String(v.created_at) : "",
    })),
    latest_prescriptions: latestPrescriptions,
    top_suppliers: topSuppliers,
    low_stock_alerts: lowStockAlerts,
  };
  }, 20_000);

  return NextResponse.json(payload);
}

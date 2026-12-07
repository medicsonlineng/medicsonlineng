import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getMediaMap } from "@/lib/media";
import {
  Appointment,
  AppointmentTransaction,
  Clinic,
  ClinicsService,
  Doctor,
  User,
  CommissionEarning,
  Medicine,
  Supplier,
  EncounterPrescription,
  PurchasedOrder,
  Receptionist,
} from "@/models";

function getPeriodCutoff(period: string): string | null {
  const now = new Date();
  if (period === "week") {
    const d = new Date(now.getTime() - 7 * 86400000);
    return d.toISOString().slice(0, 10);
  }
  if (period === "month") {
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    return d.toISOString().slice(0, 10);
  }
  if (period === "year") {
    const d = new Date(now.getFullYear(), 0, 1);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const sp = request.nextUrl.searchParams;
  const roleParam = sp.get("role") || user.roles[0] || user.user_type;
  const dateFrom = sp.get("from") || "";
  const dateTo = sp.get("to") || "";
  const statusPeriod = (sp.get("status_period") || "year").toLowerCase();
  const revenuePeriod = (sp.get("revenue_period") || "year").toLowerCase();

  const apptFilter: Record<string, unknown> = { deleted_at: null };
  if (dateFrom && dateTo) {
    apptFilter.appointment_date = { $gte: dateFrom, $lte: dateTo };
  }

  // Scope by role
  if (roleParam === "doctor") {
    apptFilter.doctor_id = user.id;
  } else if (roleParam === "vendor") {
    const myClinics = await Clinic.find({ vendor_id: user.id, deleted_at: null }).lean<Array<{ id: number }>>();
    apptFilter.clinic_id = { $in: myClinics.map((c) => Number(c.id)) };
  } else if (roleParam === "receptionist") {
    const rec = await Receptionist.findOne({ receptionist_id: user.id }).lean<{ clinic_id?: number }>();
    if (rec?.clinic_id) apptFilter.clinic_id = Number(rec.clinic_id);
  }

  const [
    appointments,
    totalUsers,
    activeUsers,
    totalVendors,
    totalDoctors,
    totalClinics,
    totalServices,
    totalReceptionists,
    totalPharma,
    totalMedicines,
    expiredMedicines,
    lowStockMedicines,
    totalSuppliers,
    totalPrescriptions,
    totalOrders,
    commissions,
    recentVendors,
  ] = await Promise.all([
    Appointment.find(apptFilter).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
    User.countDocuments({ user_type: "user", deleted_at: null }),
    User.countDocuments({ user_type: "user", status: 1, deleted_at: null }),
    User.countDocuments({ user_type: "vendor", status: 1, deleted_at: null }),
    Doctor.countDocuments({ status: 1, deleted_at: null }),
    Clinic.countDocuments({ status: 1, deleted_at: null }),
    ClinicsService.countDocuments({ status: 1, deleted_at: null }),
    User.countDocuments({ user_type: "receptionist", status: 1, deleted_at: null }),
    User.countDocuments({ user_type: "pharma", deleted_at: null }),
    Medicine.countDocuments({ deleted_at: null }),
    Medicine.countDocuments({ deleted_at: null, expiry_date: { $lt: new Date().toISOString().slice(0, 10) } }),
    Medicine.countDocuments({ deleted_at: null, $expr: { $lte: ["$quntity", "$re_order_level"] } }),
    Supplier.countDocuments({ deleted_at: null }),
    EncounterPrescription.countDocuments({ deleted_at: null }),
    PurchasedOrder.countDocuments({ deleted_at: null }),
    CommissionEarning.find({ commission_status: { $in: ["paid", "unpaid"] } }).lean<Array<Record<string, unknown>>>(),
    User.find({ user_type: "vendor", deleted_at: null }).sort({ id: -1 }).limit(5).lean<Array<Record<string, unknown>>>(),
  ]);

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

  const apptIds = appointments.map((a) => Number(a.id));
  const txs = await AppointmentTransaction.find({ appointment_id: { $in: apptIds } }).lean<Array<Record<string, unknown>>>();
  const txMap = new Map(txs.map((t) => [Number(t.appointment_id), t]));

  const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthlyRevenue = new Array<number>(12).fill(0);
  const monthlyCounts = new Array<number>(12).fill(0);

  for (const a of appointments) {
    const apptDateStr = String(a.appointment_date || "");
    const st = String(a.status || "pending");
    if (!statusCutoff || apptDateStr >= statusCutoff) {
      if (st in statusChart) statusChart[st]++;
    }

    const tx = txMap.get(Number(a.id));
    if (st === "checkout" && Number(tx?.payment_status) === 1) {
      totalRevenue += Number(tx?.total_amount || a.total_amount || 0);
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

  // Fallback if period cutoff matched 0 in demo data (show full-year totals cleanly)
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

  // Earnings split
  const adminEarning = commissions.filter((c) => c.user_type === "admin").reduce((s, c) => s + Number(c.commission_amount || 0), 0);
  const doctorEarning = commissions.filter((c) => c.user_type === "doctor").reduce((s, c) => s + Number(c.commission_amount || 0), 0);
  const clinicEarning = commissions.filter((c) => c.user_type === "vendor").reduce((s, c) => s + Number(c.commission_amount || 0), 0);
  const pharmaEarning = commissions.filter((c) => c.user_type === "pharma").reduce((s, c) => s + Number(c.commission_amount || 0), 0);

  // Patient age groups (<25 young, 25-49 adult, 50+ senior)
  const patientIds = Array.from(new Set(appointments.map((a) => Number(a.user_id)).filter(Boolean)));
  const patients = await User.find({ id: { $in: patientIds } }).lean<Array<Record<string, unknown>>>();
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

  // Hydrate upcoming & recent appointments
  const docIds = Array.from(new Set(appointments.slice(0, 12).map((a) => Number(a.doctor_id)).filter(Boolean)));
  const svcIds = Array.from(new Set(appointments.slice(0, 12).map((a) => Number(a.service_id)).filter(Boolean)));
  const clIds = Array.from(new Set(appointments.map((a) => Number(a.clinic_id)).filter(Boolean)));
  const vendorIds = recentVendors.map((v) => Number(v.id)).filter(Boolean);

  const clinicScopeFilter: Record<string, unknown> = { status: 1, deleted_at: null };
  if (roleParam === "vendor") clinicScopeFilter.vendor_id = user.id;
  else if (roleParam === "receptionist" && apptFilter.clinic_id) clinicScopeFilter.id = apptFilter.clinic_id;

  const [docs, svcs, scopedClinics, vendorMedia] = await Promise.all([
    User.find({ id: { $in: docIds } }).lean<Array<Record<string, unknown>>>(),
    ClinicsService.find({ id: { $in: svcIds } }).lean<Array<Record<string, unknown>>>(),
    Clinic.find(
      Object.keys(clinicScopeFilter).length > 2
        ? clinicScopeFilter
        : { status: 1, deleted_at: null, ...(clIds.length ? { $or: [{ id: { $in: clIds } }, { status: 1 }] } : {}) }
    ).lean<Array<Record<string, unknown>>>(),
    vendorIds.length ? getMediaMap("User", vendorIds, "profile_image") : new Map<number, string>(),
  ]);
  const dMap = new Map(docs.map((d) => [Number(d.id), `Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim()]));
  const sMap = new Map(svcs.map((s) => [Number(s.id), String(s.name || "")]));
  const cMap = new Map(scopedClinics.map((c) => [Number(c.id), String(c.name || "")]));

  const clinicMediaMap = scopedClinics.length
    ? await getMediaMap(/Clinics?$/i, scopedClinics.map((c) => Number(c.id)), "file_url")
    : new Map<number, string>();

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

  const topClinics = scopedClinics
    .map((c) => {
      const cid = Number(c.id);
      const agg = topClinicAgg.get(cid) || { count: 0, amount: 0 };
      return {
        clinic_id: cid,
        clinic_name: String(c.name || `Clinic #${cid}`),
        clinic_image: clinicMediaMap.get(cid) || "/img/frontend/clinic-img.jpeg",
        appointment_count: agg.count,
        total_amount: Math.round(agg.amount * 100) / 100,
      };
    })
    .sort((a, b) => b.total_amount - a.total_amount || b.appointment_count - a.appointment_count)
    .slice(0, 10);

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

  return NextResponse.json({
    status: true,
    role: roleParam,
    kpis: {
      total_appointments: appointments.length,
      total_revenue: Math.round((totalRevenue + totalCancellationRevenue) * 100) / 100,
      total_users: totalUsers,
      active_users: activeUsers,
      total_vendors: totalVendors,
      total_doctors: totalDoctors,
      total_clinics: totalClinics,
      total_services: totalServices,
      total_receptionists: totalReceptionists,
      total_pharma: totalPharma,
      total_medicines: totalMedicines,
      expired_medicines: expiredMedicines,
      low_stock_medicines: lowStockMedicines,
      total_suppliers: totalSuppliers,
      total_prescriptions: totalPrescriptions,
      total_orders: totalOrders,
      admin_earning: Math.round(adminEarning * 100) / 100,
      doctor_earning: Math.round(doctorEarning * 100) / 100,
      clinic_earning: Math.round(clinicEarning * 100) / 100,
      pharma_earning: Math.round(pharmaEarning * 100) / 100,
    },
    charts: {
      appointment_status: statusChart,
      revenue_months: monthLabels,
      revenue_values: monthlyRevenue.map((v) => Math.round(v * 100) / 100),
      booking_counts: monthlyCounts,
      age_groups: { child: childCount, adult: adultCount, old: oldCount },
    },
    upcoming_appointments: appointments
      .filter((a) => !["checkout", "cancelled"].includes(String(a.status)))
      .slice(0, 6)
      .map(hydrateAppt),
    payment_history: appointments.slice(0, 6).map(hydrateAppt),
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
  });
}

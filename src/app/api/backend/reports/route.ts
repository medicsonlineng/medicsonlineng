import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isBackendStaff, resolveTenantScope } from "@/lib/rbac";
import { getPrimaryCurrency } from "@/lib/settings";
import { buildExportBuffer } from "@/lib/excel";
import {
  Appointment,
  AppointmentTransaction,
  BillingRecord,
  Clinic,
  CommissionEarning,
  EmployeeEarning,
  User,
  ClinicsService,
} from "@/models";

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  if (!isBackendStaff(session)) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }
  const scope = await resolveTenantScope(session);

  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") || "commission-revenue";

  // Strict per-report RBAC matching PHP GenerateMenus
  if (type === "vendor-payout" && !scope.isSuperAdmin) {
    return NextResponse.json({ status: false, message: "Forbidden: Super Admin report." }, { status: 403 });
  }
  if (
    ["commission-revenue", "appointment-overview", "clinic-overview"].includes(type) &&
    !scope.isSuperAdmin &&
    !scope.isVendor
  ) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }
  if (type === "doctor-payout" && !scope.isSuperAdmin && !scope.isVendor && !scope.isDoctor) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }
  if (type === "pharma-payout" && !scope.isSuperAdmin && !scope.isVendor && !scope.isPharma) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  const from = (sp.get("from") || "").trim();
  const to = (sp.get("to") || "").trim();
  const employeeFilter = Number(sp.get("employee_id") || 0);
  const exportFmt = sp.get("export"); // csv | xlsx
  const currency = await getPrimaryCurrency();

  let rows: Array<Record<string, unknown>> = [];
  let summary: Array<{ label: string; value: number; isCurrency?: boolean; color?: string }> = [];
  let staffOptions: Array<{ id: number; name: string }> = [];

  const scopedClinics = scope.clinicIds.length ? scope.clinicIds : [-1];
  const clinicFilter =
    !scope.isSuperAdmin || !scope.multiVendorEnabled
      ? { id: { $in: scopedClinics }, deleted_at: null }
      : { deleted_at: null };
  const apptTenantFilter: Record<string, unknown> = { deleted_at: null };
  if (!scope.isSuperAdmin || !scope.multiVendorEnabled) {
    if (scope.isDoctor) {
      apptTenantFilter.doctor_id = session.id;
    } else {
      apptTenantFilter.clinic_id = { $in: scopedClinics };
    }
  }
  if (from || to) {
    const r: Record<string, string> = {};
    if (from) r.$gte = from;
    if (to) r.$lte = to;
    apptTenantFilter.appointment_date = r;
  }

  if (type === "commission-revenue") {
    const appts = await Appointment.find({
      ...apptTenantFilter,
      status: { $ne: "cancelled" },
    })
      .sort({ id: -1 })
      .limit(500)
      .lean<Array<Record<string, unknown>>>();

    const apptIds = appts.map((a) => Number(a.id)).filter(Boolean);
    const uids = Array.from(
      new Set(appts.flatMap((a) => [Number(a.user_id || 0), Number(a.doctor_id || 0)]).filter(Boolean))
    );
    const cids = Array.from(new Set(appts.map((a) => Number(a.clinic_id || 0)).filter(Boolean)));
    const sids = Array.from(new Set(appts.map((a) => Number(a.service_id || 0)).filter(Boolean)));

    const [comms, billings, txs, users, clinics, services] = await Promise.all([
      apptIds.length
        ? CommissionEarning.find({
            commissionable_type: "Modules\\Appointment\\Models\\Appointment",
            commissionable_id: { $in: apptIds },
            deleted_at: null,
          }).lean<Array<Record<string, unknown>>>()
        : [],
      apptIds.length ? BillingRecord.find({ appointment_id: { $in: apptIds } }).lean<Array<Record<string, unknown>>>() : [],
      apptIds.length ? AppointmentTransaction.find({ appointment_id: { $in: apptIds } }).lean<Array<Record<string, unknown>>>() : [],
      uids.length ? User.find({ id: { $in: uids } }).lean<Array<Record<string, unknown>>>() : [],
      cids.length ? Clinic.find({ id: { $in: cids } }).lean<Array<Record<string, unknown>>>() : [],
      sids.length ? ClinicsService.find({ id: { $in: sids } }).lean<Array<Record<string, unknown>>>() : [],
    ]);

    const uMap = new Map(users.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
    const cMap = new Map(clinics.map((c) => [Number(c.id), String(c.name || "")]));
    const sMap = new Map(services.map((s) => [Number(s.id), String(s.name || "")]));
    const billMap = new Map(billings.map((b) => [Number(b.appointment_id), b]));
    const txMap = new Map(txs.map((t) => [Number(t.appointment_id), t]));

    let totalDoctorPay = 0;
    let totalAdminPay = 0;
    let totalClinicPay = 0;

    rows = appts.map((a) => {
      const aid = Number(a.id);
      const aComms = comms.filter((c) => Number(c.commissionable_id) === aid);
      const doctorPay = round2(
        aComms.filter((c) => c.user_type === "doctor").reduce((s, c) => s + Number(c.commission_amount || 0), 0)
      );
      const adminPay = round2(
        aComms.filter((c) => c.user_type === "admin").reduce((s, c) => s + Number(c.commission_amount || 0), 0)
      );
      const vendorPay = round2(
        aComms.filter((c) => c.user_type === "vendor").reduce((s, c) => s + Number(c.commission_amount || 0), 0)
      );
      const bill = billMap.get(aid);
      const tx = txMap.get(aid);
      const totalAmt = Number(bill?.final_total_amount ?? a.total_amount ?? 0);
      const beds = Number(bill?.bed_charges || 0);
      const excTax = Number(bill?.final_tax_amount ?? tx?.total_exclusive_tax ?? 0);
      const servicePrice = round2(Math.max(0, totalAmt - beds - excTax));
      const clinicPay = round2(vendorPay + beds);

      totalDoctorPay += doctorPay;
      totalAdminPay += adminPay;
      totalClinicPay += clinicPay;

      return {
        id: aid,
        date: String(a.appointment_date || ""),
        patient: uMap.get(Number(a.user_id)) || `Patient #${a.user_id}`,
        service: sMap.get(Number(a.service_id)) || String(bill?.service_name || `Service #${a.service_id}`),
        doctor: uMap.get(Number(a.doctor_id)) ? `Dr. ${uMap.get(Number(a.doctor_id))}` : `Doctor #${a.doctor_id}`,
        clinic: cMap.get(Number(a.clinic_id)) || `Clinic #${a.clinic_id}`,
        service_amount: servicePrice,
        doctor_commission: doctorPay,
        admin_commission: adminPay,
        clinic_revenue: clinicPay,
        status: String(a.status || ""),
      };
    });

    summary = [
      { label: "Total Appointments", value: appts.length, isCurrency: false, color: "primary" },
      { label: "Doctor Commission", value: round2(totalDoctorPay), isCurrency: true, color: "info" },
      { label: "Admin Commission", value: round2(totalAdminPay), isCurrency: true, color: "warning" },
      { label: "Clinic / Vendor Revenue", value: round2(totalClinicPay), isCurrency: true, color: "success" },
    ];
  } else if (type === "appointment-overview") {
    const appts = await Appointment.find(apptTenantFilter)
      .sort({ id: -1 })
      .limit(500)
      .lean<Array<Record<string, unknown>>>();

    const apptIds = appts.map((a) => Number(a.id)).filter(Boolean);
    const uids = Array.from(
      new Set(appts.flatMap((a) => [Number(a.user_id || 0), Number(a.doctor_id || 0)]).filter(Boolean))
    );
    const cids = Array.from(new Set(appts.map((a) => Number(a.clinic_id || 0)).filter(Boolean)));
    const sids = Array.from(new Set(appts.map((a) => Number(a.service_id || 0)).filter(Boolean)));

    const [users, clinics, services, txs] = await Promise.all([
      uids.length ? User.find({ id: { $in: uids } }).lean<Array<Record<string, unknown>>>() : [],
      cids.length ? Clinic.find({ id: { $in: cids } }).lean<Array<Record<string, unknown>>>() : [],
      sids.length ? ClinicsService.find({ id: { $in: sids } }).lean<Array<Record<string, unknown>>>() : [],
      apptIds.length ? AppointmentTransaction.find({ appointment_id: { $in: apptIds } }).lean<Array<Record<string, unknown>>>() : [],
    ]);
    const uMap = new Map(users.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
    const cMap = new Map(clinics.map((c) => [Number(c.id), String(c.name || "")]));
    const sMap = new Map(services.map((s) => [Number(s.id), String(s.name || "")]));
    const txMap = new Map(txs.map((t) => [Number(t.appointment_id), t]));

    let paidRevenue = 0;
    let paidCount = 0;

    rows = appts.map((a) => {
      const aid = Number(a.id);
      const tx = txMap.get(aid);
      const isPaid = Number(tx?.payment_status ?? 0) === 1;
      const tot = Number(a.total_amount || 0);
      if (isPaid && a.status !== "cancelled") {
        paidRevenue += tot;
        paidCount += 1;
      }
      return {
        id: aid,
        date: `${String(a.appointment_date || "")} ${String(a.appointment_time || "")}`.trim(),
        patient: uMap.get(Number(a.user_id)) || `Patient #${a.user_id}`,
        clinic: cMap.get(Number(a.clinic_id)) || `Clinic #${a.clinic_id}`,
        doctor: uMap.get(Number(a.doctor_id)) ? `Dr. ${uMap.get(Number(a.doctor_id))}` : `Doctor #${a.doctor_id}`,
        service: sMap.get(Number(a.service_id)) || `Service #${a.service_id}`,
        status: String(a.status || ""),
        payment_status: isPaid ? "Paid" : "Pending",
        service_amount: round2(Number(a.service_amount || a.service_price || 0)),
        total_amount: round2(tot),
      };
    });

    summary = [
      { label: "Total Bookings", value: appts.length, isCurrency: false, color: "primary" },
      { label: "Paid Bookings", value: paidCount, isCurrency: false, color: "success" },
      { label: "Collected Revenue", value: round2(paidRevenue), isCurrency: true, color: "info" },
    ];
  } else if (type === "clinic-overview") {
    const clinics = await Clinic.find(clinicFilter).lean<Array<Record<string, unknown>>>();
    const cids = clinics.map((c) => Number(c.id)).filter(Boolean);
    const vendorIds = Array.from(new Set(clinics.map((c) => Number(c.vendor_id || 0)).filter(Boolean)));
    const appts = await Appointment.find({
      ...apptTenantFilter,
      ...(cids.length ? { clinic_id: { $in: cids } } : {}),
    }).lean<Array<Record<string, unknown>>>();
    const apptIds = appts.map((a) => Number(a.id)).filter(Boolean);

    const [vendors, comms, billings] = await Promise.all([
      vendorIds.length ? User.find({ id: { $in: vendorIds } }).lean<Array<Record<string, unknown>>>() : [],
      apptIds.length
        ? CommissionEarning.find({
            commissionable_type: "Modules\\Appointment\\Models\\Appointment",
            commissionable_id: { $in: apptIds },
            deleted_at: null,
          }).lean<Array<Record<string, unknown>>>()
        : [],
      apptIds.length ? BillingRecord.find({ appointment_id: { $in: apptIds } }).lean<Array<Record<string, unknown>>>() : [],
    ]);
    const vendorMap = new Map(vendors.map((v) => [Number(v.id), `${v.first_name || ""} ${v.last_name || ""}`.trim()]));
    const billMap = new Map(billings.map((b) => [Number(b.appointment_id), b]));

    let grandAppts = 0;
    let grandDocPay = 0;
    let grandAdminPay = 0;
    let grandClinicPay = 0;
    let grandIncome = 0;

    rows = clinics.map((c) => {
      const cid = Number(c.id);
      const mine = appts.filter((a) => Number(a.clinic_id) === cid);
      const nonCancelled = mine.filter((a) => a.status !== "cancelled");
      const aIds = new Set(nonCancelled.map((a) => Number(a.id)));
      const completed = mine.filter((a) => a.status === "checkout").length;

      const cComms = comms.filter((cm) => aIds.has(Number(cm.commissionable_id)));
      const doctorPay = round2(
        cComms.filter((cm) => cm.user_type === "doctor").reduce((s, cm) => s + Number(cm.commission_amount || 0), 0)
      );
      const adminPay = round2(
        cComms.filter((cm) => cm.user_type === "admin").reduce((s, cm) => s + Number(cm.commission_amount || 0), 0)
      );
      const vendorPay = round2(
        cComms.filter((cm) => cm.user_type === "vendor").reduce((s, cm) => s + Number(cm.commission_amount || 0), 0)
      );
      const bedCharges = round2(
        nonCancelled.reduce((s, a) => s + Number(billMap.get(Number(a.id))?.bed_charges || 0), 0)
      );
      const clinicPay = round2(vendorPay + bedCharges);
      const totalIncome = round2(
        nonCancelled.reduce(
          (s, a) => s + Number(billMap.get(Number(a.id))?.final_total_amount ?? a.total_amount ?? 0),
          0
        )
      );

      grandAppts += mine.length;
      grandDocPay += doctorPay;
      grandAdminPay += adminPay;
      grandClinicPay += clinicPay;
      grandIncome += totalIncome;

      return {
        id: cid,
        clinic_name: String(c.name || ""),
        clinic_admin: vendorMap.get(Number(c.vendor_id)) || "Platform Admin",
        total_appointments: mine.length,
        completed,
        doctor_commission: doctorPay,
        admin_commission: adminPay,
        clinic_revenue: clinicPay,
        total_income: totalIncome,
      };
    });

    summary = [
      { label: "Active Clinics", value: clinics.length, isCurrency: false, color: "primary" },
      { label: "Total Appointments", value: grandAppts, isCurrency: false, color: "info" },
      { label: "Doctor Commission", value: round2(grandDocPay), isCurrency: true, color: "warning" },
      { label: "Admin + Clinic Income", value: round2(grandAdminPay + grandClinicPay || grandIncome), isCurrency: true, color: "success" },
    ];
  } else if (["doctor-payout", "vendor-payout", "pharma-payout"].includes(type)) {
    const role = type.replace("-payout", "");
    const staffQuery: Record<string, unknown> = { user_type: role, deleted_at: null };
    if (!scope.isSuperAdmin) {
      if (scope.isVendor) {
        if (role === "vendor") staffQuery.id = session.id;
        else if (role === "doctor") staffQuery.id = { $in: scope.doctorIds.length ? scope.doctorIds : [-1] };
        else if (role === "pharma") staffQuery.id = { $in: scope.pharmaIds.length ? scope.pharmaIds : [-1] };
      } else {
        staffQuery.id = session.id;
      }
    }

    const staffList = await User.find(staffQuery).sort({ id: 1 }).lean<Array<Record<string, unknown>>>();
    const allowedEmpIds = staffList.map((u) => Number(u.id)).filter(Boolean);
    staffOptions = staffList.map((u) => ({
      id: Number(u.id),
      name: `${u.first_name || ""} ${u.last_name || ""}`.trim() || `User #${u.id}`,
    }));

    const payoutQuery: Record<string, unknown> = {
      user_type: role,
      deleted_at: null,
      ...(employeeFilter
        ? { employee_id: allowedEmpIds.includes(employeeFilter) ? employeeFilter : -1 }
        : !scope.isSuperAdmin
        ? { employee_id: { $in: allowedEmpIds.length ? allowedEmpIds : [-1] } }
        : {}),
    };
    if (from || to) {
      const r: Record<string, string> = {};
      if (from) r.$gte = from;
      if (to) r.$lte = to;
      payoutQuery.payment_date = r;
    }

    const payouts = await EmployeeEarning.find(payoutQuery)
      .sort({ id: -1 })
      .limit(500)
      .lean<Array<Record<string, unknown>>>();

    const uids = Array.from(new Set(payouts.map((p) => Number(p.employee_id || 0)).filter(Boolean)));
    const users = uids.length ? await User.find({ id: { $in: uids } }).lean<Array<Record<string, unknown>>>() : [];
    const uMap = new Map(users.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));

    let totalPaid = 0;
    rows = payouts.map((p) => {
      const amt = round2(Number(p.total_amount || p.commission_amount || 0));
      totalPaid += amt;
      return {
        id: Number(p.id),
        payment_date: String(p.payment_date || String(p.created_at || "").slice(0, 10)),
        recipient: uMap.get(Number(p.employee_id)) || `User #${p.employee_id}`,
        payment_type: String(p.payment_type || "bank").toUpperCase(),
        total_amount: amt,
        description: String(p.description || "Commission Payout"),
      };
    });

    summary = [
      { label: "Total Payout Entries", value: rows.length, isCurrency: false, color: "primary" },
      { label: "Total Disbursed", value: round2(totalPaid), isCurrency: true, color: "success" },
    ];
  }

  if (exportFmt === "csv" || exportFmt === "xlsx") {
    const cols = rows.length ? Object.keys(rows[0]).map((k) => ({ key: k, header: k.toUpperCase() })) : [{ key: "id", header: "ID" }];
    const exp = await buildExportBuffer({
      sheetName: type,
      columns: cols,
      rows,
      format: exportFmt,
    });
    return new NextResponse(new Uint8Array(exp.buffer), {
      headers: {
        "Content-Type": exp.contentType,
        "Content-Disposition": `attachment; filename="MedicsOnline-${type}.${exp.extension}"`,
      },
    });
  }

  return NextResponse.json({
    status: true,
    currency,
    summary,
    staff_options: staffOptions,
    data: rows,
  });
}

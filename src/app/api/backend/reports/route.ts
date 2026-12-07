import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getPrimaryCurrency } from "@/lib/settings";
import { buildExportBuffer } from "@/lib/excel";
import {
  Appointment,
  Clinic,
  CommissionEarning,
  EmployeeEarning,
  User,
  ClinicsService,
} from "@/models";

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") || "commission-revenue";
  const from = sp.get("from") || "";
  const to = sp.get("to") || "";
  const exportFmt = sp.get("export"); // csv | xlsx
  const currency = await getPrimaryCurrency();

  let rows: Array<Record<string, unknown>> = [];

  if (type === "commission-revenue") {
    const comms = await CommissionEarning.find({}).sort({ id: -1 }).limit(500).lean<Array<Record<string, unknown>>>();
    const uids = Array.from(new Set(comms.map((c) => Number(c.employee_id || 0)).filter(Boolean)));
    const users = await User.find({ id: { $in: uids } }).lean<Array<Record<string, unknown>>>();
    const uMap = new Map(users.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
    rows = comms.map((c) => ({
      id: Number(c.id),
      recipient: uMap.get(Number(c.employee_id)) || `User #${c.employee_id}`,
      role: String(c.user_type || ""),
      reference_id: Number(c.commissionable_id || 0),
      amount: Number(c.commission_amount || 0),
      status: String(c.commission_status || "pending"),
      date: c.created_at ? new Date(String(c.created_at)).toISOString().slice(0, 10) : "",
    }));
  } else if (type === "appointment-overview") {
    const q: Record<string, unknown> = { deleted_at: null };
    if (from || to) {
      const r: Record<string, string> = {};
      if (from) r.$gte = from;
      if (to) r.$lte = to;
      q.appointment_date = r;
    }
    const appts = await Appointment.find(q).sort({ id: -1 }).limit(500).lean<Array<Record<string, unknown>>>();
    const [users, clinics, services] = await Promise.all([
      User.find({}).lean<Array<Record<string, unknown>>>(),
      Clinic.find({}).lean<Array<Record<string, unknown>>>(),
      ClinicsService.find({}).lean<Array<Record<string, unknown>>>(),
    ]);
    const uMap = new Map(users.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
    const cMap = new Map(clinics.map((c) => [Number(c.id), String(c.name || "")]));
    const sMap = new Map(services.map((s) => [Number(s.id), String(s.name || "")]));
    rows = appts.map((a) => ({
      id: Number(a.id),
      date: String(a.appointment_date || ""),
      time: String(a.appointment_time || ""),
      patient: uMap.get(Number(a.user_id)) || `Patient #${a.user_id}`,
      doctor: uMap.get(Number(a.doctor_id)) || `Doctor #${a.doctor_id}`,
      clinic: cMap.get(Number(a.clinic_id)) || `Clinic #${a.clinic_id}`,
      service: sMap.get(Number(a.service_id)) || `Service #${a.service_id}`,
      status: String(a.status || ""),
      amount: Number(a.total_amount || 0),
    }));
  } else if (type === "clinic-overview") {
    const [clinics, appts] = await Promise.all([
      Clinic.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      Appointment.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    ]);
    rows = clinics.map((c) => {
      const cid = Number(c.id);
      const mine = appts.filter((a) => Number(a.clinic_id) === cid);
      const completed = mine.filter((a) => a.status === "checkout").length;
      const cancelled = mine.filter((a) => a.status === "cancelled").length;
      const revenue = mine
        .filter((a) => a.status !== "cancelled")
        .reduce((s, a) => s + Number(a.total_amount || 0), 0);
      return {
        id: cid,
        clinic_name: String(c.name || ""),
        email: String(c.email || ""),
        phone: String(c.contact_number || ""),
        total_appointments: mine.length,
        completed,
        cancelled,
        total_revenue: Math.round(revenue * 100) / 100,
      };
    });
  } else if (["doctor-payout", "vendor-payout", "pharma-payout"].includes(type)) {
    const role = type.replace("-payout", "");
    const payouts = await EmployeeEarning.find({ user_type: role })
      .sort({ id: -1 })
      .limit(500)
      .lean<Array<Record<string, unknown>>>();
    const uids = Array.from(new Set(payouts.map((p) => Number(p.employee_id || 0)).filter(Boolean)));
    const users = await User.find({ id: { $in: uids } }).lean<Array<Record<string, unknown>>>();
    const uMap = new Map(users.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));
    rows = payouts.map((p) => ({
      id: Number(p.id),
      recipient: uMap.get(Number(p.employee_id)) || `User #${p.employee_id}`,
      payment_date: String(p.payment_date || ""),
      payment_type: String(p.payment_type || "bank"),
      amount: Number(p.total_amount || p.commission_amount || 0),
      description: String(p.description || ""),
    }));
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

  return NextResponse.json({ status: true, currency, data: rows });
}

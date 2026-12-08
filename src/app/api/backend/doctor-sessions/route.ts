import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { hasResourcePermission, resolveTenantScope } from "@/lib/rbac";
import { DoctorSession, DoctorHoliday, Clinic, User, createWithAutoId } from "@/models";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(user, "doctor-sessions", "view")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const scope = await resolveTenantScope(user);
  const reqClinicId = Number(request.nextUrl.searchParams.get("clinic_id") || 0);
  const reqDoctorId = Number(request.nextUrl.searchParams.get("doctor_id") || (scope.isDoctor ? user.id : 0));

  const clinicFilter: Record<string, unknown> = { deleted_at: null };
  if (!scope.isSuperAdmin || !scope.multiVendorEnabled) {
    clinicFilter.id = { $in: scope.clinicIds.length ? scope.clinicIds : [-1] };
  }
  const doctorFilter: Record<string, unknown> = { user_type: "doctor", deleted_at: null };
  if (scope.isDoctor) {
    doctorFilter.id = user.id;
  } else if (!scope.isSuperAdmin) {
    doctorFilter.id = { $in: scope.doctorIds.length ? scope.doctorIds : [-1] };
  }

  const [clinics, doctors] = await Promise.all([
    Clinic.find(clinicFilter).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    User.find(doctorFilter).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
  ]);

  const allowedClinicIds = clinics.map((c) => Number(c.id));
  const allowedDoctorIds = doctors.map((d) => Number(d.id));
  const activeClinicId = allowedClinicIds.includes(reqClinicId) ? reqClinicId : allowedClinicIds[0] || 0;
  const activeDoctorId = allowedDoctorIds.includes(reqDoctorId) ? reqDoctorId : allowedDoctorIds[0] || 0;

  if (!activeClinicId || !activeDoctorId) {
    return NextResponse.json({
      status: true,
      clinics: clinics.map((c) => ({ id: c.id, name: c.name })),
      doctors: doctors.map((d) => ({ id: d.id, name: `Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim() })),
      selected_clinic_id: activeClinicId,
      selected_doctor_id: activeDoctorId,
      schedule: [],
      all_sessions: [],
      holidays: [],
    });
  }

  const [sessions, holidays] = await Promise.all([
    DoctorSession.find({
      deleted_at: null,
      clinic_id: activeClinicId,
      doctor_id: activeDoctorId,
    })
      .sort({ id: 1 })
      .lean<Array<Record<string, unknown>>>(),
    DoctorHoliday.find({
      doctor_id: activeDoctorId,
    })
      .sort({ date: -1, id: -1 })
      .lean<Array<Record<string, unknown>>>(),
  ]);

  // Build normalized 7-day array when specific clinic+doctor selected
  const schedule = DAYS.map((day) => {
    const found = sessions.find((s) => String(s.day || "").toLowerCase() === day.toLowerCase());
    let breaks: Array<{ start_break: string; end_break: string }> = [];
    if (found?.breaks) {
      try {
        breaks = typeof found.breaks === "string" ? JSON.parse(found.breaks) : (found.breaks as typeof breaks);
      } catch {
        breaks = [];
      }
    }
    return {
      day,
      start_time: String(found?.start_time || "09:00").slice(0, 5),
      end_time: String(found?.end_time || "18:00").slice(0, 5),
      is_holiday: Number(found?.is_holiday ?? (day === "Sunday" ? 1 : 0)),
      breaks,
    };
  });

  return NextResponse.json({
    status: true,
    clinics: clinics.map((c) => ({ id: c.id, name: c.name })),
    doctors: doctors.map((d) => ({ id: d.id, name: `Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim() })),
    selected_clinic_id: activeClinicId,
    selected_doctor_id: activeDoctorId,
    schedule,
    all_sessions: sessions,
    holidays,
  });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(user, "doctor-sessions", "edit")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const scope = await resolveTenantScope(user);
  const body = await request.json();

  if (body.action === "add_holiday") {
    const doctorId = scope.isDoctor ? user.id : Number(body.doctor_id || 0);
    if (!doctorId || !body.date) {
      return NextResponse.json({ status: false, message: "doctor_id and date are required." }, { status: 422 });
    }
    if (!scope.isSuperAdmin && !scope.isDoctor && !scope.doctorIds.includes(doctorId)) {
      return NextResponse.json({ status: false, message: "Forbidden: doctor outside your clinic scope." }, { status: 403 });
    }
    await createWithAutoId(DoctorHoliday, "doctor_holidays", {
      doctor_id: doctorId,
      date: String(body.date),
      start_time: String(body.start_time || "00:00"),
      end_time: String(body.end_time || "23:59"),
    });
    return NextResponse.json({ status: true, message: "Doctor holiday added." });
  }

  if (body.action === "delete_holiday") {
    const hol = await DoctorHoliday.findOne({ id: Number(body.id) }).lean<{ doctor_id?: number }>();
    if (!hol) return NextResponse.json({ status: false, message: "Holiday not found." }, { status: 404 });
    if (!scope.isSuperAdmin) {
      if (scope.isDoctor && Number(hol.doctor_id) !== user.id) {
        return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
      }
      if (!scope.isDoctor && !scope.doctorIds.includes(Number(hol.doctor_id))) {
        return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
      }
    }
    await DoctorHoliday.deleteOne({ id: Number(body.id) });
    return NextResponse.json({ status: true, message: "Doctor holiday removed." });
  }

  const clinicId = Number(body.clinic_id);
  const doctorId = scope.isDoctor ? user.id : Number(body.doctor_id || user.id);
  const schedule = (body.schedule || []) as Array<{
    day: string;
    start_time: string;
    end_time: string;
    is_holiday: number;
    breaks?: Array<{ start_break: string; end_break: string }>;
  }>;

  if (!clinicId || !doctorId) {
    return NextResponse.json({ status: false, message: "clinic_id and doctor_id required." }, { status: 422 });
  }
  if (!scope.isSuperAdmin) {
    if (!scope.clinicIds.includes(clinicId) || !scope.doctorIds.includes(doctorId)) {
      return NextResponse.json({ status: false, message: "Forbidden: clinic or doctor outside your scope." }, { status: 403 });
    }
  }

  for (const row of schedule) {
    const existing = await DoctorSession.findOne({
      clinic_id: clinicId,
      doctor_id: doctorId,
      day: new RegExp(`^${row.day}$`, "i"),
    }).lean<{ id: number }>();

    const payload = {
      clinic_id: clinicId,
      doctor_id: doctorId,
      day: row.day,
      start_time: `${row.start_time}:00`,
      end_time: `${row.end_time}:00`,
      is_holiday: Number(row.is_holiday || 0),
      breaks: JSON.stringify(row.breaks || []),
      updated_at: new Date(),
    };

    if (existing) {
      await DoctorSession.updateOne({ id: existing.id }, { $set: payload });
    } else {
      await createWithAutoId(DoctorSession, "doctor_session", payload);
    }
  }

  return NextResponse.json({ status: true, message: "Doctor weekly sessions saved." });
}

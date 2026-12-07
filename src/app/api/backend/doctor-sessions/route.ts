import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { DoctorSession, Clinic, User, createWithAutoId } from "@/models";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const clinicId = Number(request.nextUrl.searchParams.get("clinic_id") || 0);
  const doctorId = Number(request.nextUrl.searchParams.get("doctor_id") || (user.roles.includes("doctor") ? user.id : 0));

  const [clinics, doctors] = await Promise.all([
    Clinic.find({ deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    User.find({ user_type: "doctor", deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
  ]);

  const filter: Record<string, unknown> = { deleted_at: null };
  if (clinicId) filter.clinic_id = clinicId;
  if (doctorId) filter.doctor_id = doctorId;

  const sessions = await DoctorSession.find(filter).sort({ id: 1 }).lean<Array<Record<string, unknown>>>();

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
    schedule,
    all_sessions: sessions,
  });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await request.json();
  const clinicId = Number(body.clinic_id);
  const doctorId = Number(body.doctor_id || user.id);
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

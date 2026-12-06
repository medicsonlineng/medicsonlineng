import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { Doctor, DoctorBooking, DoctorSchedule, FamilyMember, Hospital } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { issueUserEmailVerification } from "@/lib/auth/email-verification";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PaymentGatewayConst, WEEKDAYS } from "@/lib/constants";
import DoctorBookingFormClient from "@/components/frontend/DoctorBookingFormClient";

export const dynamic = "force-dynamic";

function parseOffDays(raw: string | null | undefined): number[] {
  if (!raw) return [];
  const nameToId = new Map(WEEKDAYS.map((w) => [w.name.toLowerCase(), w.id]));
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((token) => {
      const asNum = Number(token);
      if (!Number.isNaN(asNum) && asNum >= 0 && asNum <= 6) return asNum;
      const byName = nameToId.get(token.toLowerCase());
      return byName !== undefined ? byName : NaN;
    })
    .filter((n) => !Number.isNaN(n));
}

export default async function DoctorBookingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/get-service/${slug}`)}`);

  await connectDB();
  if (!user.email_verified) {
    const settings = await getBasicSettings();
    const issued = await issueUserEmailVerification(user, settings, { reuseIfActive: true });
    redirect(
      `/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(`/get-service/${slug}`)}`
    );
  }
  const doctor = await Doctor.findOne({ slug, status: 1 }).lean();
  if (!doctor) notFound();

  const hospital = await Hospital.findOne({
    _id: doctor.hospital_id,
    status: true,
    deleted_at: null,
  })
    .select("_id")
    .lean();
  if (!hospital) notFound();

  const todayStr = new Date().toISOString().slice(0, 10);
  const [schedules, activeBookings, currency, familyMembers] = await Promise.all([
    DoctorSchedule.find({ doctor_id: doctor._id, status: true }).lean(),
    DoctorBooking.find({
      doctor_id: doctor._id,
      date: { $gte: todayStr },
      status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
    })
      .select("date schedule_id")
      .lean(),
    getDefaultCurrency(),
    FamilyMember.find({ user_id: user._id }).sort({ createdAt: -1 }).lean(),
  ]);

  const offDays = parseOffDays(doctor.off_days);

  return (
    <DoctorBookingFormClient
      doctor={{
        _id: doctor._id.toString(),
        name: doctor.name,
        title: doctor.title,
        qualification: doctor.qualification,
        specialty: doctor.specialty,
        address: doctor.address,
        fees: Number(doctor.fees || 0),
        off_days: offDays,
        imageUrl: getPublicAssetUrl(doctor.image, "doctor"),
      }}
      schedules={schedules.map((s) => ({
        _id: s._id.toString(),
        day: s.day,
        from_time: s.from_time,
        to_time: s.to_time,
        max_client: s.max_client,
      }))}
      existingBookings={activeBookings.map((b) => ({
        date: b.date,
        schedule_id: b.schedule_id.toString(),
      }))}
      userEmail={user.email}
      userDefaults={{
        name: `${user.firstname} ${user.lastname || ""}`.trim(),
        phone: user.full_mobile || user.mobile || "",
      }}
      familyMembers={familyMembers.map((m) => ({
        _id: m._id.toString(),
        name: m.name,
        relationship: m.relationship,
        gender: m.gender,
        age: String(m.age ?? ""),
        age_type: m.age_type,
        phone: m.phone || "",
      }))}
      currencyCode={currency.code}
    />
  );
}

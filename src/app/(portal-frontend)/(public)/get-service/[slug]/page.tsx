import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { Doctor, DoctorSchedule } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { getDefaultCurrency } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import DoctorBookingFormClient from "@/components/frontend/DoctorBookingFormClient";

export const dynamic = "force-dynamic";

export default async function DoctorBookingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  const { slug } = await params;
  await connectDB();
  const doctor = await Doctor.findOne({ slug, status: 1 }).lean();
  if (!doctor) notFound();

  const [schedules, currency] = await Promise.all([
    DoctorSchedule.find({ doctor_id: doctor._id, status: true }).lean(),
    getDefaultCurrency(),
  ]);

  const offDays = (doctor.off_days || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => !Number.isNaN(n));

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
      userEmail={user.email}
      currencyCode={currency.code}
    />
  );
}

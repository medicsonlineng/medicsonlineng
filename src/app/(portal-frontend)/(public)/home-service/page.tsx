import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { Hospital } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { issueUserEmailVerification } from "@/lib/auth/email-verification";
import { getBasicSettings, getDefaultCurrency, getSiteSection } from "@/lib/data/site-data";
import { SiteSectionConst } from "@/lib/constants";
import HomeServiceFormClient from "@/components/frontend/HomeServiceFormClient";

export const dynamic = "force-dynamic";

export default async function HomeServicePage({
  searchParams,
}: {
  searchParams: Promise<{ hospital?: string }>;
}) {
  const [{ hospital: preselectHospitalId }, user] = await Promise.all([
    searchParams,
    getAuthenticatedUser(),
  ]);
  const dest = preselectHospitalId
    ? `/home-service?hospital=${encodeURIComponent(preselectHospitalId)}`
    : "/home-service";
  if (!user) {
    redirect(`/login?redirect=${encodeURIComponent(dest)}`);
  }

  await connectDB();
  if (!user.email_verified) {
    const settings = await getBasicSettings();
    const issued = await issueUserEmailVerification(user, settings, { reuseIfActive: true });
    redirect(
      `/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(dest)}`
    );
  }
  const [hospitals, contact, currency] = await Promise.all([
    Hospital.find({ status: true, deleted_at: null }).select("hospital_name").lean(),
    getSiteSection(SiteSectionConst.CONTACT_SECTION),
    getDefaultCurrency(),
  ]);

  return (
    <HomeServiceFormClient
      hospitals={hospitals.map((h) => ({
        _id: h._id.toString(),
        hospital_name: h.hospital_name,
      }))}
      initialHospitalId={preselectHospitalId || ""}
      userEmail={user.email}
      contactInfo={{
        address: String(contact?.address || ""),
        email: String(contact?.email || ""),
        phone: String(contact?.phone || ""),
      }}
      currencyCode={currency.code}
    />
  );
}

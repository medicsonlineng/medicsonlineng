import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { FamilyMember, Hospital, UserAddress } from "@/lib/models";
import { formatUserAddressLine } from "@/lib/booking/engagement";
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
  const [hospitals, contact, currency, familyMembers, savedAddresses] = await Promise.all([
    Hospital.find({ status: true, deleted_at: null }).select("hospital_name").lean(),
    getSiteSection(SiteSectionConst.CONTACT_SECTION),
    getDefaultCurrency(),
    FamilyMember.find({ user_id: user._id }).sort({ createdAt: -1 }).lean(),
    UserAddress.find({ user_id: user._id }).sort({ is_default: -1, createdAt: -1 }).lean(),
  ]);

  return (
    <HomeServiceFormClient
      hospitals={hospitals.map((h) => ({
        _id: h._id.toString(),
        hospital_name: h.hospital_name,
      }))}
      initialHospitalId={preselectHospitalId || ""}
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
      savedAddresses={savedAddresses.map((a) => ({
        _id: a._id.toString(),
        label: a.label,
        recipient_name: a.name,
        phone: a.phone,
        formatted: formatUserAddressLine(a),
        is_default: a.is_default,
      }))}
      contactInfo={{
        address: String(contact?.address || ""),
        email: String(contact?.email || ""),
        phone: String(contact?.phone || ""),
      }}
      currencyCode={currency.code}
    />
  );
}

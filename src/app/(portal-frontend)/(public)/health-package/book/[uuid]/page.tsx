import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { FamilyMember, HealthPackage, Hospital, UserAddress } from "@/lib/models";
import { formatUserAddressLine } from "@/lib/booking/engagement";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { issueUserEmailVerification } from "@/lib/auth/email-verification";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { calculateBookingCharges, getTransactionSettingBySlug } from "@/lib/payments";
import HealthPackageBookingClient from "./HealthPackageBookingClient";

export const dynamic = "force-dynamic";

export default async function HealthPackageBookPage({
  params,
}: {
  params: Promise<{ uuid: string }>;
}) {
  const { uuid } = await params;
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect(`/login?redirect=${encodeURIComponent(`/health-package/book/${uuid}`)}`);
  }

  await connectDB();
  if (!user.email_verified) {
    const settings = await getBasicSettings();
    const issued = await issueUserEmailVerification(user, settings, { reuseIfActive: true });
    redirect(
      `/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(`/health-package/book/${uuid}`)}`
    );
  }
  const pkg = await HealthPackage.findOne({ uuid, status: true }).lean();
  if (!pkg) {
    redirect("/health-package");
  }

  const [hospital, cur, trxSetting, familyMembers, savedAddresses] = await Promise.all([
    Hospital.findById(pkg.hospital_id).select("hospital_name").lean(),
    getDefaultCurrency(),
    getTransactionSettingBySlug("health-package"),
    FamilyMember.find({ user_id: user._id }).sort({ createdAt: -1 }).lean(),
    UserAddress.find({ user_id: user._id }).sort({ is_default: -1, createdAt: -1 }).lean(),
  ]);
  if (!hospital) {
    redirect("/health-package");
  }

  const effectivePrice =
    pkg.offer_price != null && Number(pkg.offer_price) > 0
      ? Number(pkg.offer_price)
      : Number(pkg.regular_price || 0);
  const charges = calculateBookingCharges(effectivePrice, trxSetting);

  return (
    <HealthPackageBookingClient
      pkg={{
        _id: pkg._id.toString(),
        uuid: pkg.uuid,
        name: pkg.name,
        title: pkg.title,
        description: pkg.description || "",
        regular_price: Number(pkg.regular_price || 0),
        offer_price:
          pkg.offer_price != null && Number(pkg.offer_price) > 0
            ? Number(pkg.offer_price)
            : null,
        effectivePrice,
        hospitalName: hospital.hospital_name,
      }}
      userDefaults={{
        name: `${user.firstname} ${user.lastname || ""}`.trim(),
        email: user.email,
        mobile: user.full_mobile || user.mobile || "",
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
      charges={{
        totalCharge: charges.totalCharge,
        payablePrice: charges.payablePrice,
      }}
      currencyCode={cur.code}
    />
  );
}

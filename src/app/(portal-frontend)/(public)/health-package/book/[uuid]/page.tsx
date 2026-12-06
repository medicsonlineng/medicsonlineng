import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { Branch, HealthPackage, Hospital } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { issueUserEmailVerification } from "@/lib/auth/email-verification";
import { formatHospitalLocation, getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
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

  const [hospital, branches, cur, trxSetting] = await Promise.all([
    Hospital.findById(pkg.hospital_id).select("hospital_name address").lean(),
    Branch.find({ hospital_id: pkg.hospital_id, status: true }).select("name").lean(),
    getDefaultCurrency(),
    getTransactionSettingBySlug("health-package"),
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
        hospitalLocation: formatHospitalLocation(
          hospital.address as { address?: string; city?: string; state?: string; country?: string } | null
        ),
        branchNames: branches.map((b) => b.name),
      }}
      userDefaults={{
        name: `${user.firstname} ${user.lastname || ""}`.trim(),
        email: user.email,
        mobile: user.full_mobile || user.mobile || "",
      }}
      charges={{
        totalCharge: charges.totalCharge,
        payablePrice: charges.payablePrice,
      }}
      currencyCode={cur.code}
    />
  );
}

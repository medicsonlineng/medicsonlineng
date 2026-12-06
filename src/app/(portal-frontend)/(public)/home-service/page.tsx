import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { Branch, Hospital } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { issueUserEmailVerification } from "@/lib/auth/email-verification";
import { formatHospitalLocation, getBasicSettings, getDefaultCurrency, getSiteSection } from "@/lib/data/site-data";
import { SiteSectionConst } from "@/lib/constants";
import HomeServiceFormClient from "@/components/frontend/HomeServiceFormClient";

export const dynamic = "force-dynamic";

export default async function HomeServicePage({
  searchParams,
}: {
  searchParams: Promise<{ hospital?: string; investigation?: string }>;
}) {
  const [{ hospital: preselectHospitalId, investigation: preselectInvestigationId }, user] = await Promise.all([
    searchParams,
    getAuthenticatedUser(),
  ]);
  const destParams = new URLSearchParams();
  if (preselectHospitalId) destParams.set("hospital", preselectHospitalId);
  if (preselectInvestigationId) destParams.set("investigation", preselectInvestigationId);
  const dest = destParams.toString() ? `/home-service?${destParams.toString()}` : "/home-service";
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
  const [hospitals, branches, contact, currency] = await Promise.all([
    Hospital.find({ status: true, deleted_at: null }).select("hospital_name address").lean(),
    Branch.find({ status: true }).select("hospital_id name").lean(),
    getSiteSection(SiteSectionConst.CONTACT_SECTION),
    getDefaultCurrency(),
  ]);
  const branchesByHospital = new Map<string, string[]>();
  for (const br of branches) {
    const hid = br.hospital_id?.toString() || "";
    if (!hid) continue;
    const arr = branchesByHospital.get(hid) || [];
    arr.push(br.name);
    branchesByHospital.set(hid, arr);
  }

  return (
    <HomeServiceFormClient
      hospitals={hospitals.map((h) => ({
        _id: h._id.toString(),
        hospital_name: h.hospital_name,
        location: formatHospitalLocation(
          h.address as { address?: string; city?: string; state?: string; country?: string } | null
        ),
        branchNames: branchesByHospital.get(h._id.toString()) || [],
      }))}
      initialHospitalId={preselectHospitalId || ""}
      initialInvestigationId={preselectInvestigationId || ""}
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

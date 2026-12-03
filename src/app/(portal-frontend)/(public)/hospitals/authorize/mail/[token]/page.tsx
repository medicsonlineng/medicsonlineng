import { redirect } from "next/navigation";
import { getAuthenticatedHospital } from "@/lib/auth/helpers";
import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export const dynamic = "force-dynamic";

export default async function HospitalMailVerifyPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const hospital = await getAuthenticatedHospital(undefined, { allowUnverified2FA: true });
  if (!hospital) redirect("/hospitals/login");
  if (hospital.email_verified) redirect("/hospitals/dashboard");

  const { token } = await params;
  const settings = await getBasicSettings();
  const hPrimary = settings.hospital_base_color || "#7A5FFF";
  const hSecondary = settings.hospital_secondary_color || "#552DD3";

  return (
    <div
      className="hospital-theme-root"
      style={
        {
          "--primary-color": hPrimary,
          "--secondary-color": hSecondary,
        } as React.CSSProperties
      }
    >
      <PortalForgotResetClient
        portal="hospital"
        mode="verify-mail"
        token={token}
        email={hospital.email}
        logoUrl={getPublicAssetUrl(settings.hospital_site_logo, "image-assets")}
      />
    </div>
  );
}

import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export default async function HospitalForgotPage() {
  const settings = await getBasicSettings();
  return (
    <PortalForgotResetClient
      portal="hospital"
      mode="forgot"
      logoUrl={getPublicAssetUrl(settings.hospital_site_logo, "image-assets")}
    />
  );
}

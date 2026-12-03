import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export default async function HospitalForgotVerifyPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const settings = await getBasicSettings();
  return (
    <PortalForgotResetClient
      portal="hospital"
      mode="verify-forgot"
      token={token}
      logoUrl={getPublicAssetUrl(settings.hospital_site_logo, "image-assets")}
    />
  );
}

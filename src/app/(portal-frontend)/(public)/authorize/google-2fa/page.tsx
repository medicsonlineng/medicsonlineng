import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export default async function UserGoogle2FAPage() {
  const settings = await getBasicSettings();
  return (
    <PortalForgotResetClient
      portal="user"
      mode="verify-2fa"
      logoUrl={getPublicAssetUrl(settings.site_logo, "image-assets")}
    />
  );
}

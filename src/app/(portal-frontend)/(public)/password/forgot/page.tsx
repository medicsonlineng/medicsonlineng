import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export default async function UserForgotPasswordPage() {
  const settings = await getBasicSettings();
  return (
    <PortalForgotResetClient
      portal="user"
      mode="forgot"
      logoUrl={getPublicAssetUrl(settings.site_logo, "image-assets")}
    />
  );
}

import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export default async function UserForgotResetPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const settings = await getBasicSettings();
  return (
    <PortalForgotResetClient
      portal="user"
      mode="reset"
      token={token}
      logoUrl={getPublicAssetUrl(settings.site_logo, "image-assets")}
    />
  );
}

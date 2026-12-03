import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export const dynamic = "force-dynamic";

export default async function UserGoogle2FAPage() {
  const user = await getAuthenticatedUser(undefined, { allowUnverified2FA: true });
  if (!user) redirect("/login");

  const settings = await getBasicSettings();
  return (
    <PortalForgotResetClient
      portal="user"
      mode="verify-2fa"
      logoUrl={getPublicAssetUrl(settings.site_logo, "image-assets")}
    />
  );
}

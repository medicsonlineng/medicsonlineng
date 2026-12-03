import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export const dynamic = "force-dynamic";

export default async function UserMailVerifyPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const user = await getAuthenticatedUser(undefined, { allowUnverified2FA: true });
  if (!user) redirect("/login");
  if (user.email_verified) redirect("/user/dashboard");

  const { token } = await params;
  const settings = await getBasicSettings();
  return (
    <PortalForgotResetClient
      portal="user"
      mode="verify-mail"
      token={token}
      email={user.email}
      logoUrl={getPublicAssetUrl(settings.site_logo, "image-assets")}
    />
  );
}

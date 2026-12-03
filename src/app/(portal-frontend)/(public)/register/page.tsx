import { getBasicSettings } from "@/lib/data/site-data";
import { PortalLoginRegisterClient } from "@/components/frontend/AuthPortalClient";

export const dynamic = "force-dynamic";

export default async function UserRegisterPage() {
  const settings = await getBasicSettings();
  return (
    <PortalLoginRegisterClient
      portal="user"
      initialTab="register"
      registrationEnabled={Boolean(settings.user_registration)}
      agreePolicy={Boolean(settings.agree_policy)}
      securePassword={Boolean(settings.secure_password)}
    />
  );
}

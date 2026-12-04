import { getBasicSettings } from "@/lib/data/site-data";
import { sanitizeRedirectPath } from "@/lib/auth/email-verification";
import { PortalLoginRegisterClient } from "@/components/frontend/AuthPortalClient";

export const dynamic = "force-dynamic";

export default async function UserRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const [settings, sp] = await Promise.all([getBasicSettings(), searchParams]);
  const safeRedirect = sanitizeRedirectPath(sp?.redirect, "");
  return (
    <PortalLoginRegisterClient
      portal="user"
      initialTab="register"
      registrationEnabled={Boolean(settings.user_registration)}
      agreePolicy={Boolean(settings.agree_policy)}
      securePassword={Boolean(settings.secure_password)}
      redirectTo={safeRedirect || undefined}
    />
  );
}

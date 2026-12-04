import { getBasicSettings } from "@/lib/data/site-data";
import { sanitizeRedirectPath } from "@/lib/auth/email-verification";
import { PortalLoginRegisterClient } from "@/components/frontend/AuthPortalClient";

export const dynamic = "force-dynamic";

export default async function HospitalRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const [settings, sp] = await Promise.all([getBasicSettings(), searchParams]);
  const safeRedirect = sanitizeRedirectPath(sp?.redirect, "");
  return (
    <PortalLoginRegisterClient
      portal="hospital"
      initialTab="register"
      registrationEnabled={Boolean(settings.hospital_registration)}
      agreePolicy={Boolean(settings.hospital_agree_policy)}
      securePassword={Boolean(settings.hospital_secure_password)}
      redirectTo={safeRedirect || undefined}
    />
  );
}

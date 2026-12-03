import { getBasicSettings } from "@/lib/data/site-data";
import { PortalLoginRegisterClient } from "@/components/frontend/AuthPortalClient";

export const dynamic = "force-dynamic";

export default async function HospitalRegisterPage() {
  const settings = await getBasicSettings();
  return (
    <PortalLoginRegisterClient
      portal="hospital"
      initialTab="register"
      registrationEnabled={Boolean(settings.hospital_registration)}
      agreePolicy={Boolean(settings.hospital_agree_policy)}
      securePassword={Boolean(settings.hospital_secure_password)}
    />
  );
}

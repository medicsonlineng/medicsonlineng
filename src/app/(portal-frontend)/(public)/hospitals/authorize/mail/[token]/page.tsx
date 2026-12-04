import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { HospitalAuthorization } from "@/lib/models";
import { getAuthenticatedHospital } from "@/lib/auth/helpers";
import {
  getResendCooldownSeconds,
  isOtpExpired,
  issueHospitalEmailVerification,
  sanitizeRedirectPath,
} from "@/lib/auth/email-verification";
import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export const dynamic = "force-dynamic";

export default async function HospitalMailVerifyPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ redirect?: string }>;
}) {
  const [{ token }, sp, hospital] = await Promise.all([
    params,
    searchParams,
    getAuthenticatedHospital(undefined, { allowUnverified2FA: true }),
  ]);
  const safeRedirect = sanitizeRedirectPath(sp?.redirect, "/hospitals/dashboard");
  if (!hospital) redirect("/hospitals/login");
  if (hospital.email_verified) redirect(safeRedirect);

  await connectDB();
  const settings = await getBasicSettings();
  const authRec = await HospitalAuthorization.findOne({
    token,
    hospital_id: hospital._id,
  });

  if (!authRec || isOtpExpired(authRec.createdAt, settings)) {
    const issued = await issueHospitalEmailVerification(hospital, settings, {
      reuseIfActive: true,
    });
    if (issued.record.token !== token) {
      const target =
        safeRedirect !== "/hospitals/dashboard"
          ? `/hospitals/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(safeRedirect)}`
          : `/hospitals/authorize/mail/${issued.record.token}`;
      redirect(target);
    }
  }

  const activeRec =
    authRec && !isOtpExpired(authRec.createdAt, settings)
      ? authRec
      : await HospitalAuthorization.findOne({ hospital_id: hospital._id }).sort({
          createdAt: -1,
        });

  const initialCooldownSeconds = activeRec
    ? getResendCooldownSeconds(activeRec.createdAt)
    : 0;

  const hPrimary = settings.hospital_base_color || "#7A5FFF";
  const hSecondary = settings.hospital_secondary_color || "#552DD3";

  return (
    <div
      className="hospital-theme-root"
      style={
        {
          "--primary-color": hPrimary,
          "--secondary-color": hSecondary,
        } as React.CSSProperties
      }
    >
      <PortalForgotResetClient
        portal="hospital"
        mode="verify-mail"
        token={activeRec?.token || token}
        email={hospital.email}
        logoUrl={getPublicAssetUrl(settings.hospital_site_logo, "image-assets")}
        initialCooldownSeconds={initialCooldownSeconds}
        redirectTo={safeRedirect !== "/hospitals/dashboard" ? safeRedirect : undefined}
      />
    </div>
  );
}

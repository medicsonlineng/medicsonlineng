import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { UserAuthorization } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import {
  getResendCooldownSeconds,
  isOtpExpired,
  issueUserEmailVerification,
  sanitizeRedirectPath,
} from "@/lib/auth/email-verification";
import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { PortalForgotResetClient } from "@/components/frontend/AuthPortalClient";

export const dynamic = "force-dynamic";

export default async function UserMailVerifyPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ redirect?: string }>;
}) {
  const [{ token }, sp, user] = await Promise.all([
    params,
    searchParams,
    getAuthenticatedUser(undefined, { allowUnverified2FA: true }),
  ]);
  const safeRedirect = sanitizeRedirectPath(sp?.redirect, "/user/dashboard");
  if (!user) redirect("/login");
  if (user.email_verified) redirect(safeRedirect);

  await connectDB();
  const settings = await getBasicSettings();
  const authRec = await UserAuthorization.findOne({ token, user_id: user._id });

  if (!authRec || isOtpExpired(authRec.createdAt, settings)) {
    const issued = await issueUserEmailVerification(user, settings, {
      reuseIfActive: true,
    });
    if (issued.record.token !== token) {
      const target =
        safeRedirect !== "/user/dashboard"
          ? `/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(safeRedirect)}`
          : `/authorize/mail/${issued.record.token}`;
      redirect(target);
    }
  }

  const activeRec =
    authRec && !isOtpExpired(authRec.createdAt, settings)
      ? authRec
      : await UserAuthorization.findOne({ user_id: user._id }).sort({ createdAt: -1 });

  const initialCooldownSeconds = activeRec
    ? getResendCooldownSeconds(activeRec.createdAt)
    : 0;

  return (
    <PortalForgotResetClient
      portal="user"
      mode="verify-mail"
      token={activeRec?.token || token}
      email={user.email}
      logoUrl={getPublicAssetUrl(settings.site_logo, "image-assets")}
      initialCooldownSeconds={initialCooldownSeconds}
      redirectTo={safeRedirect !== "/user/dashboard" ? safeRedirect : undefined}
    />
  );
}

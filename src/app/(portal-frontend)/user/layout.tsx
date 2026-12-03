import { redirect } from "next/navigation";
import {
  generateOtpCode,
  generateRandomToken,
  getAuthenticatedUser,
} from "@/lib/auth/helpers";
import { getSession } from "@/lib/auth/session";
import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { UserAuthorization, UserNotification } from "@/lib/models";
import { renderOtpEmailHtml, sendEmail } from "@/lib/mail/mailer";
import PortalDashboardShell from "@/components/shared/PortalDashboardShell";

export const dynamic = "force-dynamic";

const USER_NAV = [
  { href: "/user/dashboard", label: "Dashboard", icon: "las la-home" },
  { href: "/user/my-booking", label: "Doctor Bookings", icon: "las la-user-clock" },
  { href: "/user/find-doctor", label: "Find Doctor", icon: "las la-user-md" },
  { href: "/user/service-booking", label: "Service Bookings", icon: "las la-briefcase-medical" },
  { href: "/user/security/google-2fa", label: "Google 2FA", icon: "las la-shield-alt" },
];

export default async function UserPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getAuthenticatedUser(undefined, { allowUnverified2FA: true });
  if (!user) redirect("/login");

  const session = await getSession("user");
  if (user.two_factor_status && session && !session.twoFactorPassed) {
    redirect("/authorize/google-2fa");
  }

  const [settings, notifs] = await Promise.all([
    getBasicSettings(),
    UserNotification.find({ user_id: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  if (settings.email_verification && !user.email_verified) {
    let authRec = await UserAuthorization.findOne({ user_id: user._id }).sort({ createdAt: -1 });
    const expMs = (settings.otp_exp_seconds || 3600) * 1000;
    const isExpired = authRec ? Date.now() - new Date(authRec.createdAt).getTime() > expMs : true;
    if (!authRec || isExpired) {
      await UserAuthorization.deleteMany({ user_id: user._id });
      const code = generateOtpCode(6);
      const token = generateRandomToken(80);
      authRec = await UserAuthorization.create({ user_id: user._id, code, token });
      await sendEmail({
        to: user.email,
        subject: `Account Authorization - ${settings.site_name}`,
        html: renderOtpEmailHtml({
          siteName: settings.site_name,
          recipientName: user.firstname,
          title: "Need to verify your account before accessing your dashboard. Use the 6-digit code below:",
          code,
        }),
      });
    }
    redirect(`/authorize/mail/${authRec.token}`);
  }

  const primary = settings.base_color || "#637DFE";
  const secondary = settings.secondary_color || "#203499";

  return (
    <div
      className="user-theme-root"
      style={
        {
          "--primary-color": primary,
          "--secondary-color": secondary,
        } as React.CSSProperties
      }
    >
      <style>{`
        :root {
          --primary-color: ${primary};
          --secondary-color: ${secondary};
        }
      `}</style>
      <PortalDashboardShell
        portal="user"
        logoUrl={getPublicAssetUrl(settings.site_logo, "image-assets")}
        favLogoUrl={getPublicAssetUrl(settings.site_fav, "image-assets")}
        avatarUrl={getPublicAssetUrl(user.image, "user-profile")}
        profileHref="/user/profile"
        supportHref="/user/support-ticket"
        supportHeading="Need Help?"
        navItems={USER_NAV}
        notifications={notifs.map((n) => ({
          _id: n._id.toString(),
          title: String(n.message?.title || "Notification"),
          subtitle: `${String(n.message?.doctor || "")} ${String(n.message?.success || "")}`.trim(),
          time: new Date(n.createdAt).toLocaleDateString(),
        }))}
      >
        {children}
      </PortalDashboardShell>
    </div>
  );
}

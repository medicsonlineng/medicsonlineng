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
import { extractPublicPusherConfig } from "@/lib/realtime/pusher";
import PortalDashboardShell from "@/components/shared/PortalDashboardShell";

export const dynamic = "force-dynamic";

const USER_NAV = [
  { href: "/user/dashboard", label: "Dashboard", icon: "las la-home" },
  { href: "/user/my-booking", label: "Doctor Bookings", icon: "las la-user-clock" },
  { href: "/user/find-doctor", label: "Find Doctor", icon: "las la-user-md" },
  { href: "/user/service-booking", label: "Service Bookings", icon: "las la-briefcase-medical" },
  { href: "/user/security/google-2fa", label: "Google 2FA", icon: "las la-shield-alt" },
];

function formatRelativeTime(dt: Date | string): string {
  const secs = Math.max(1, Math.floor((Date.now() - new Date(dt).getTime()) / 1000));
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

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
    UserNotification.find({ user_id: user._id }).sort({ createdAt: -1 }).limit(12).lean(),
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
  const { pusherKey, pusherCluster, beamsInstanceId } = extractPublicPusherConfig(settings);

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
        actorId={user._id.toString()}
        pusherKey={pusherKey}
        pusherCluster={pusherCluster}
        beamsInstanceId={settings.push_notification ? beamsInstanceId : undefined}
        logoUrl={getPublicAssetUrl(settings.site_logo, "image-assets")}
        favLogoUrl={getPublicAssetUrl(settings.site_fav, "image-assets")}
        displayName={`${user.firstname || ""} ${user.lastname || ""}`.trim() || user.username || user.email}
      avatarUrl={getPublicAssetUrl(user.image, "user-profile")}
        profileHref="/user/profile"
        supportHref="/user/support-ticket"
        supportHeading="Need Help?"
        navItems={USER_NAV}
        notifications={notifs.map((n) => {
          const msg = (n.message || {}) as Record<string, unknown>;
          const title = String(msg.title || "Notification");
          const parts = [
            msg.doctor ? String(msg.doctor) : "",
            msg.date ? String(msg.date) : "",
            msg.from_time && msg.to_time ? `${msg.from_time} - ${msg.to_time}` : String(msg.from_time || ""),
            msg.success ? String(msg.success) : "",
          ].filter(Boolean);
          const href = title.toLowerCase().includes("home service")
            ? "/user/service-booking"
            : title.toLowerCase().includes("support")
            ? "/user/support-ticket"
            : "/user/my-booking";
          return {
            _id: n._id.toString(),
            title,
            subtitle: parts.join(" · "),
            time: formatRelativeTime(n.createdAt),
            href,
          };
        })}
      >
        {children}
      </PortalDashboardShell>
    </div>
  );
}

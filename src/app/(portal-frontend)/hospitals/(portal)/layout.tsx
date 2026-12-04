import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  generateOtpCode,
  generateRandomToken,
  getAuthenticatedHospital,
} from "@/lib/auth/helpers";
import { getSession } from "@/lib/auth/session";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { DoctorBooking, HospitalAuthorization, ServiceBooking } from "@/lib/models";
import { renderOtpEmailHtml, sendEmail } from "@/lib/mail/mailer";
import { extractPublicPusherConfig } from "@/lib/realtime/pusher";
import PortalDashboardShell from "@/components/shared/PortalDashboardShell";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getBasicSettings();
  const title = settings.hospital_site_name || settings.site_name || "DoctorHub Hospital";
  const subtitle = settings.hospital_site_title || settings.site_title || "Hospital Portal";
  const fav = getPublicAssetUrl(settings.hospital_site_fav || settings.site_fav, "image-assets");
  return {
    title: `${title} - ${subtitle}`,
    icons: { icon: fav, shortcut: fav },
  };
}

const HOSPITAL_NAV = [
  { href: "/hospitals/dashboard", label: "Dashboard", icon: "las la-tachometer-alt" },
  { href: "/hospitals/booking-request", label: "Booking Request", icon: "las la-calendar-check" },
  { href: "/hospitals/home-service-request", label: "Home Service Request", icon: "las la-ambulance" },
  { href: "/hospitals/withdraw-money", label: "Withdraw Money", icon: "las la-hand-holding-usd" },
  { href: "/hospitals/department", label: "Hospital Department", icon: "las la-building" },
  { href: "/hospitals/branch", label: "Hospital Branch", icon: "las la-code-branch" },
  { href: "/hospitals/doctor", label: "Manage Doctor", icon: "las la-user-md" },
  { href: "/hospitals/investigation", label: "Investigation", icon: "las la-vials" },
  { href: "/hospitals/health-package", label: "Health Package", icon: "las la-notes-medical" },
  { href: "/hospitals/authorize/kyc", label: "KYC Verification", icon: "las la-id-card" },
  { href: "/hospitals/security/google-2fa", label: "2FA", icon: "las la-shield-alt" },
];

function formatRelativeTime(dt: Date | string): string {
  const secs = Math.max(1, Math.floor((Date.now() - new Date(dt).getTime()) / 1000));
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

export default async function HospitalPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const hospital = await getAuthenticatedHospital(undefined, { allowUnverified2FA: true });
  if (!hospital) redirect("/hospitals/login");

  const session = await getSession("hospital");
  if (hospital.two_factor_status && session && !session.twoFactorPassed) {
    redirect("/hospitals/authorize/google-2fa");
  }

  const [settings, defCur, recentBookings, recentServices] = await Promise.all([
    getBasicSettings(),
    getDefaultCurrency(),
    DoctorBooking.find({ hospital_id: hospital._id })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
    ServiceBooking.find({ hospital_id: hospital._id })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
  ]);

  if (settings.hospital_email_verification && !hospital.email_verified) {
    let authRec = await HospitalAuthorization.findOne({ hospital_id: hospital._id }).sort({ createdAt: -1 });
    const expMs = (settings.otp_exp_seconds || 3600) * 1000;
    const isExpired = authRec ? Date.now() - new Date(authRec.createdAt).getTime() > expMs : true;
    if (!authRec || isExpired) {
      await HospitalAuthorization.deleteMany({ hospital_id: hospital._id });
      const code = generateOtpCode(6);
      const token = generateRandomToken(80);
      authRec = await HospitalAuthorization.create({ hospital_id: hospital._id, code, token });
      await sendEmail({
        to: hospital.email,
        subject: `Account Authorization - ${settings.hospital_site_name}`,
        html: renderOtpEmailHtml({
          siteName: settings.hospital_site_name,
          recipientName: hospital.hospital_name,
          title: "Need to verify your hospital account before accessing your dashboard. Use this 6-digit code:",
          code,
        }),
      });
    }
    redirect(`/hospitals/authorize/mail/${authRec.token}`);
  }

  const hPrimary = settings.hospital_base_color || "#7A3DDD";
  const hSecondary = settings.hospital_secondary_color || "#D860EC";
  const kycRequired = Boolean(
    settings.hospital_kyc_verification && hospital.kyc_verified !== 1
  );
  const kycPending = hospital.kyc_verified === 2;
  const { pusherKey, pusherCluster, beamsInstanceId } = extractPublicPusherConfig(settings);

  const combinedNotifs = [
    ...recentBookings.map((b) => {
      const bData = (b.booking_data as { data?: { name?: string } } | null)?.data;
      return {
        _id: b._id.toString(),
        createdAt: new Date(b.createdAt).getTime(),
        title: `${bData?.name || "Patient"} (Doctor Booking)`,
        subtitle: `${b.date} · Total: ${Number(b.payable_price || b.price || 0).toFixed(2)} ${defCur.code} · ${b.trx_id}`,
        time: formatRelativeTime(b.createdAt),
        href: "/hospitals/booking-request",
      };
    }),
    ...recentServices.map((s) => {
      const sData = (s.booking_data as { data?: { name?: string } } | null)?.data;
      return {
        _id: `srv-${s._id.toString()}`,
        createdAt: new Date(s.createdAt).getTime(),
        title: `${sData?.name || "Patient"} (Home Service)`,
        subtitle: `${s.date} · Total: ${Number(s.payable_price || s.price || 0).toFixed(2)} ${defCur.code} · ${s.trx_id}`,
        time: formatRelativeTime(s.createdAt),
        href: "/hospitals/home-service-request",
      };
    }),
  ]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 10)
    .map(({ _id, title, subtitle, time, href }) => ({ _id, title, subtitle, time, href }));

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
      <style>{`
        :root, .hospital-theme-root {
          --primary-color: ${hPrimary} !important;
          --secondary-color: ${hSecondary} !important;
        }
      `}</style>
      <PortalDashboardShell
        portal="hospital"
        actorId={hospital._id.toString()}
        pusherKey={pusherKey}
        pusherCluster={pusherCluster}
        beamsInstanceId={settings.hospital_push_notification ? beamsInstanceId : undefined}
        kycRequired={kycRequired}
        kycPending={kycPending}
        logoUrl={getPublicAssetUrl(settings.hospital_site_logo, "image-assets")}
        favLogoUrl={getPublicAssetUrl(settings.hospital_site_fav, "image-assets")}
        avatarUrl={getPublicAssetUrl(hospital.image, "hospital-profile")}
        profileHref="/hospitals/profile"
        supportHref="/hospitals/support-ticket"
        supportHeading="Help Center?"
        navItems={HOSPITAL_NAV}
        notifications={combinedNotifs}
      >
        {children}
      </PortalDashboardShell>
    </div>
  );
}

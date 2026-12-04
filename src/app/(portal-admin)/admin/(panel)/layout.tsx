import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import {
  AdminNotification,
  AdminRole,
  AdminRolePermission,
  UserSupportTicket,
} from "@/lib/models";
import { getAuthenticatedAdmin, isSuperAdmin } from "@/lib/auth/helpers";
import { getSession } from "@/lib/auth/session";
import { getActiveLanguages, getBasicSettings } from "@/lib/data/site-data";
import { extractPublicPusherConfig } from "@/lib/realtime/pusher";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { SupportTicketConst } from "@/lib/constants";
import AdminShell from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getAuthenticatedAdmin(undefined, { allowUnverified2FA: true });
  if (!admin) redirect("/admin/login");

  const session = await getSession("admin");
  if (admin.two_factor_status && session && !session.twoFactorPassed) {
    redirect("/admin/authorize/google-2fa");
  }

  await connectDB();
  const notifFilter = admin.notification_clear_at
    ? { createdAt: { $gt: admin.notification_clear_at } }
    : {};

  const [settings, roles, superFlag, rolePerms, pendingTickets, notifications, dbLangs] =
    await Promise.all([
      getBasicSettings(),
      admin.role_ids?.length
        ? AdminRole.find({ _id: { $in: admin.role_ids } }).lean()
        : Promise.resolve([]),
      isSuperAdmin(admin),
      admin.role_ids?.length
        ? AdminRolePermission.find({
            admin_role_id: { $in: admin.role_ids },
            status: true,
          }).lean()
        : Promise.resolve([]),
      UserSupportTicket.countDocuments({ status: SupportTicketConst.PENDING }),
      AdminNotification.find(notifFilter).sort({ createdAt: -1 }).limit(15).lean(),
      getActiveLanguages(),
    ]);

  const allowedRoutes: string[] | null = superFlag
    ? null
    : Array.from(
        new Set(rolePerms.flatMap((p) => (p.permissions || []).map((x) => x.route)))
      );

  const langList = dbLangs.map((l) => ({ code: l.code, name: l.name }));
  const { pusherKey, pusherCluster, beamsInstanceId } = extractPublicPusherConfig(settings);

  return (
    <AdminShell
      adminId={admin._id.toString()}
      logoUrl={getPublicAssetUrl(settings.site_logo, "image-assets")}
      favUrl={getPublicAssetUrl(settings.site_fav, "image-assets")}
      darkLogoUrl={getPublicAssetUrl(settings.site_logo_dark, "image-assets")}
      darkFavUrl={getPublicAssetUrl(settings.site_fav_dark, "image-assets")}
      adminName={`${admin.firstname} ${admin.lastname}`.trim()}
      adminRole={roles.map((r) => r.name).join(", ") || "Admin"}
      adminAvatar={getPublicAssetUrl(admin.image, "admin-profile")}
      siteName={settings.site_name}
      webVersion={settings.web_version || "1.0.0"}
      pendingTickets={pendingTickets}
      allowedRoutes={allowedRoutes}
      languages={langList}
      pusherKey={pusherKey}
      pusherCluster={pusherCluster}
      beamsInstanceId={beamsInstanceId}
      notifications={notifications.map((n) => ({
        _id: n._id.toString(),
        title: String(n.message?.title || "Admin Notice"),
        subtitle: String(n.message?.subtitle || ""),
        time: String(n.message?.time || new Date(n.createdAt).toLocaleTimeString()),
        href: n.message?.href ? String(n.message.href) : undefined,
      }))}
    >
      {children}
    </AdminShell>
  );
}

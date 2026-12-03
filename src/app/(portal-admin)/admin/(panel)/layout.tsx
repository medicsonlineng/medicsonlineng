import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import {
  AdminNotification,
  AdminRole,
  AdminRolePermission,
  Language,
  UserSupportTicket,
} from "@/lib/models";
import { getAuthenticatedAdmin, isSuperAdmin } from "@/lib/auth/helpers";
import { getSession } from "@/lib/auth/session";
import { getBasicSettings } from "@/lib/data/site-data";
import { DEFAULT_LANGUAGES } from "@/lib/data/defaults";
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
  const [settings, roles, superFlag, rolePerms, pendingTickets, notifications, dbLangs] =
    await Promise.all([
      getBasicSettings(),
      AdminRole.find({ _id: { $in: admin.role_ids || [] } }).lean(),
      isSuperAdmin(admin),
      admin.role_ids?.length
        ? AdminRolePermission.find({
            admin_role_id: { $in: admin.role_ids },
            status: true,
          }).lean()
        : Promise.resolve([]),
      UserSupportTicket.countDocuments({ status: SupportTicketConst.PENDING }),
      AdminNotification.find().sort({ createdAt: -1 }).limit(12).lean(),
      Language.find().sort({ createdAt: 1 }).lean(),
    ]);

  const allowedRoutes: string[] | null = superFlag
    ? null
    : Array.from(
        new Set(rolePerms.flatMap((p) => (p.permissions || []).map((x) => x.route)))
      );

  const langList =
    dbLangs.length > 0
      ? dbLangs.map((l) => ({ code: l.code, name: l.name }))
      : DEFAULT_LANGUAGES.map((l) => ({ code: l.code, name: l.name }));

  return (
    <AdminShell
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
      notifications={notifications.map((n) => ({
        _id: n._id.toString(),
        title: String(n.message?.title || "Admin Notice"),
        time: String(n.message?.time || new Date(n.createdAt).toLocaleTimeString()),
      }))}
    >
      {children}
    </AdminShell>
  );
}

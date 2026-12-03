import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import {
  AdminNotification,
  AdminRole,
  UserSupportTicket,
} from "@/lib/models";
import { getAuthenticatedAdmin } from "@/lib/auth/helpers";
import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { SupportTicketConst } from "@/lib/constants";
import AdminShell from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) redirect("/admin/login");

  await connectDB();
  const [settings, roles, pendingTickets, notifications] = await Promise.all([
    getBasicSettings(),
    AdminRole.find({ _id: { $in: admin.role_ids || [] } }).lean(),
    UserSupportTicket.countDocuments({ status: SupportTicketConst.PENDING }),
    AdminNotification.find().sort({ createdAt: -1 }).limit(12).lean(),
  ]);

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

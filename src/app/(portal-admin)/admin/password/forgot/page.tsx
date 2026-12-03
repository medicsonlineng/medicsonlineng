import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import AdminAuthClient from "@/components/admin/AdminAuthClient";

export default async function AdminForgotPasswordPage() {
  const settings = await getBasicSettings();
  return (
    <AdminAuthClient
      mode="forgot"
      logoUrl={getPublicAssetUrl(settings.site_logo_dark || settings.site_logo, "image-assets")}
      siteName={settings.site_name}
    />
  );
}

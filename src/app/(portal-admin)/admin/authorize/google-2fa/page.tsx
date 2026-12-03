import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import AdminAuthClient from "@/components/admin/AdminAuthClient";

export default async function AdminGoogle2FAVerifyPage() {
  const settings = await getBasicSettings();
  return (
    <AdminAuthClient
      mode="2fa"
      logoUrl={getPublicAssetUrl(settings.site_logo_dark || settings.site_logo, "image-assets")}
      siteName={settings.site_name}
    />
  );
}

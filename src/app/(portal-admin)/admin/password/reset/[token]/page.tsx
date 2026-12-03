import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import AdminAuthClient from "@/components/admin/AdminAuthClient";

export default async function AdminResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const settings = await getBasicSettings();
  return (
    <AdminAuthClient
      mode="reset"
      token={token}
      logoUrl={getPublicAssetUrl(settings.site_logo_dark || settings.site_logo, "image-assets")}
      siteName={settings.site_name}
    />
  );
}

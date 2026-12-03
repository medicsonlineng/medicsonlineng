import { getBasicSettings, getSystemMaintenance } from "@/lib/data/site-data";
import MaintenanceView from "@/components/shared/MaintenanceView";

export const dynamic = "force-dynamic";

export default async function PortalFrontendLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, maintenance] = await Promise.all([
    getBasicSettings(),
    getSystemMaintenance(),
  ]);

  const primary = settings.base_color || "#637DFE";
  const secondary = settings.secondary_color || "#203499";

  return (
    <>
      <link rel="stylesheet" href="/frontend/css/fontawesome-all.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/bootstrap.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/swiper.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/odometer.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/line-awesome.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/animate.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/nice-select.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/flatpickr.min.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/style.css" precedence="default" />
      <style>{`
        :root {
          --primary-color: ${primary};
          --secondary-color: ${secondary};
        }
        body, h1, h2, h3, h4, h5, h6, .submit-btn {
          font-family: var(--font-montserrat), "Montserrat", sans-serif;
        }
        .cookie-main-wrapper p {
          font-family: var(--font-inter), "Inter", sans-serif;
        }
      `}</style>
      {maintenance?.status ? (
        <MaintenanceView
          title={maintenance.title || "Site Under Maintenance"}
          details={maintenance.details || ""}
        />
      ) : (
        children
      )}
    </>
  );
}

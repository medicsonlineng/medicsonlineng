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
        .sidebar-logo .sidebar-main-logo {
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .sidebar-logo .sidebar-logo-full {
          display: block;
          max-width: 165px;
          height: auto;
        }
        .sidebar-logo .sidebar-logo-mini {
          display: none;
          width: 32px;
          height: 32px;
          object-fit: contain;
          margin: 0 auto;
        }
        @media only screen and (min-width: 1200px) {
          .sidebar.active .sidebar-logo .sidebar-logo-full {
            display: none;
          }
          .sidebar.active .sidebar-logo .sidebar-logo-mini {
            display: block;
          }
          .sidebar.active:hover .sidebar-logo .sidebar-logo-full {
            display: block;
          }
          .sidebar.active:hover .sidebar-logo .sidebar-logo-mini {
            display: none;
          }
        }
        @media only screen and (max-width: 1199px) {
          .sidebar-logo {
            justify-content: space-between;
          }
        }
        .dashboard-card-area .dasboard-card-item .card-icon {
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          line-height: 1;
        }
        .rtl .sidebar {
          left: auto;
        }
        /* Match PHP custom button & modifier background colors */
        .btn--base.bg--warning {
          background: #ff9f43 !important;
          color: #ffffff !important;
        }
        .btn--base.bg--danger {
          background: #ea5455 !important;
          color: #ffffff !important;
        }
        .btn--base.bg--success {
          background: #28c76f !important;
          color: #ffffff !important;
        }
        .btn--base.bg--info {
          background: #1e9ff2 !important;
          color: #ffffff !important;
        }
        .btn--base.bg--primary {
          background: #7367f0 !important;
          color: #ffffff !important;
        }
        .btn--primary,
        .btn--secondary,
        .btn--success,
        .btn--danger,
        .btn--warning,
        .btn--info,
        .btn--dark,
        .btn-edit,
        .btn-cancel,
        .btn-accept {
          color: #ffffff !important;
        }
        .btn-cancel,
        .btn-edit,
        .btn-accept {
          border: none;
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

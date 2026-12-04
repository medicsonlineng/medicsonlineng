import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getBasicSettings, getSystemMaintenance } from "@/lib/data/site-data";
import MaintenanceView from "@/components/shared/MaintenanceView";

export const dynamic = "force-dynamic";

export default async function PortalFrontendLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [settings, maintenance, hdrs] = await Promise.all([
    getBasicSettings(),
    getSystemMaintenance(),
    headers(),
  ]);

  if (settings.force_ssl) {
    const proto = hdrs.get("x-forwarded-proto") || "";
    const host = hdrs.get("host") || "";
    if (
      proto === "http" &&
      host &&
      !host.startsWith("localhost") &&
      !host.startsWith("127.0.0.1")
    ) {
      const nextUrl = hdrs.get("x-invoke-path") || "/";
      redirect(`https://${host}${nextUrl}`);
    }
  }

  const primary = settings.base_color || "#637DFE";
  const secondary = settings.secondary_color || "#203499";

  return (
    <>
      <link rel="stylesheet" href="/frontend/css/fontawesome-all.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/bootstrap.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/swiper.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/line-awesome.css" precedence="default" />
      <link rel="stylesheet" href="/frontend/css/animate.css" precedence="default" />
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
        /* Portal Topbar & Notification Rounded Avatars */
        .header-user-wrapper .header-user-thumb a {
          display: inline-block;
          border-radius: 50% !important;
          overflow: hidden;
        }
        .header-user-wrapper .header-user-thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 50% !important;
        }
        .notification-wrapper .notification-list li .thumb {
          width: 32px !important;
          height: 32px !important;
          border-radius: 50% !important;
          overflow: hidden;
          flex-shrink: 0;
        }
        .notification-wrapper .notification-list li .thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 50%;
        }
        .dashboard-list-user-wrapper .dashboard-list-user-icon {
          border-radius: 50%;
          overflow: hidden;
          flex-shrink: 0;
        }
        .dashboard-list-user-wrapper .dashboard-list-user-icon img {
          width: 45px;
          height: 45px;
          border-radius: 50%;
          object-fit: cover;
        }
        .doctor-list-item .doctor-thumb img,
        .doctor-details-thumb img {
          object-fit: cover;
        }
        /* About Us Client Feedback / Testimonial Section Parity Fixes */
        .testimonial-section {
          margin-left: 0 !important;
        }
        @media (min-width: 1320px) {
          .testimonial-section .container {
            left: auto !important;
            max-width: 1320px !important;
            padding-right: 12px !important;
          }
        }
        .testimonial-section .customer-says .client-img .img-1 {
          width: 70px;
          height: 70px;
          flex-shrink: 0;
          overflow: hidden;
          border-radius: 50%;
          border: 2px solid #ffffff;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
        }
        .testimonial-section .customer-says .client-img .img-1:not(:first-child) {
          margin-left: -14px;
        }
        .testimonial-slider-box {
          margin-left: 20px;
        }
        @media only screen and (max-width: 991px) {
          .testimonial-slider-box {
            margin-left: 0;
          }
        }
        .testimonial-wrapper {
          position: relative;
          overflow: hidden;
          flex-direction: column !important;
          flex-wrap: nowrap !important;
          width: 100%;
        }
        .testimonial-wrapper .testimonial-ratings,
        .testimonial-wrapper > p {
          width: 100%;
        }
        .testimonial-wrapper::after,
        .testimonial-wrapper::before {
          border-top-color: var(--primary-color) !important;
        }
        .testimonial-wrapper .client-details {
          align-items: center;
          gap: 14px;
          margin-top: 12px;
        }
        .testimonial-wrapper .client-details .client-img {
          width: 70px;
          height: 70px;
          flex-shrink: 0;
          overflow: hidden;
          border-radius: 50%;
        }
        .testimonial-wrapper .client-details p {
          color: #525252 !important;
        }
        .testimonial-swiper-pagination {
          position: static !important;
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 6px;
          margin-top: 18px;
        }
        .testimonial-swiper-pagination .swiper-pagination-bullet {
          width: 10px;
          height: 10px;
          background: #cbd5e1 !important;
          opacity: 1 !important;
          transition: all 0.25s ease;
        }
        .testimonial-swiper-pagination .swiper-pagination-bullet-active {
          background: var(--primary-color) !important;
          width: 24px !important;
          border-radius: 6px !important;
        }
        .rtl .sidebar {
          left: auto;
        }
        /* Crisp Agree Policy checkbox alignment matching PHP */
        .custom-check-group {
          display: flex;
          align-items: flex-start;
        }
        .custom-check-group label {
          display: inline-flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 4px;
          padding-left: 26px;
          line-height: 1.4;
          font-size: 14px;
        }
        .custom-check-group label::before {
          position: absolute;
          left: 0;
          top: 2px;
          margin-right: 0;
          width: 18px;
          height: 18px;
          padding: 0;
          border: 1.5px solid #9ca3af;
        }
        .custom-check-group input:checked + label::after {
          left: 6px;
          top: 5px;
        }
        .rtl .custom-check-group label {
          padding-left: 0;
          padding-right: 26px;
        }
        .rtl .custom-check-group label::before {
          left: auto;
          right: 0;
          margin-left: 0;
        }
        .rtl .custom-check-group input:checked + label::after {
          left: auto;
          right: 6px;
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
        /* Fix profile avatar camera badge gradient (invalid background-color in template CSS) */
        .profile-thumb-content .profile-thumb .avatar-edit label {
          background: linear-gradient(90.88deg, var(--primary-color) 0%, var(--secondary-color) 100%) !important;
          color: #ffffff !important;
        }
        /* Match PHP Make Appointment & Home Service age-type inline select badge */
        .appointment-area .age-select .age-input-wrap,
        .booking-area .age-select .age-input-wrap {
          position: relative;
        }
        .appointment-area .age-select .age-input-wrap input,
        .booking-area .age-select .age-input-wrap input {
          padding-right: 108px;
        }
        .appointment-area .age-select .age-input-wrap .age-type,
        .booking-area .age-select .age-input-wrap .age-type {
          position: absolute;
          top: 0;
          right: 0;
          bottom: 0;
          width: 100px;
          background-color: var(--secondary-color);
          border-radius: 0px 5px 5px 0px;
          overflow: hidden;
        }
        .rtl .appointment-area .age-select .age-input-wrap .age-type,
        .rtl .booking-area .age-select .age-input-wrap .age-type {
          right: auto;
          left: 0;
          border-radius: 5px 0px 0px 5px;
        }
        .appointment-area .age-select .age-type select,
        .booking-area .age-select .age-type select {
          width: 100%;
          height: 100%;
          border: none !important;
          border-radius: 0 !important;
          background-color: var(--secondary-color) !important;
          color: #ffffff !important;
          font-weight: 500;
          padding: 0 26px 0 12px !important;
          cursor: pointer;
          appearance: none;
          -webkit-appearance: none;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23ffffff' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E");
          background-repeat: no-repeat;
          background-position: right 10px center;
          box-shadow: none !important;
        }
        .appointment-area .age-select .age-type select option,
        .booking-area .age-select .age-type select option {
          background-color: #ffffff;
          color: #1f2937;
        }
        .appointment-area #datepicker {
          background-color: #ffffff;
          cursor: pointer;
        }
        .appointment-area #scheduleTime {
          display: block;
          margin-top: 6px;
          font-size: 13px;
          font-weight: 500;
          color: #dc2626;
        }
        .appointment-area #availableSlots {
          margin-top: 2px;
          font-size: 13px;
          font-weight: 600;
        }
        /* Password visibility toggle eye alignment (User & Hospital Change Password + Auth forms) */
        .form-group.show_hide_password {
          position: relative;
        }
        .form-group.show_hide_password .show-pass.profile {
          position: absolute;
          top: 47px;
          right: 28px;
          z-index: 4;
          color: #6b7280;
          font-size: 14px;
          line-height: 1;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .rtl .form-group.show_hide_password .show-pass.profile {
          right: auto;
          left: 28px;
        }
        /* Separate Hospital & Portal status filter pills cleanly instead of clumped btn-group */
        .hospital-filter-group {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }
        .hospital-filter-tab {
          background-color: #ffffff;
          color: #4b5563;
          border: 1px solid #d1d5db;
          border-radius: 5px;
          padding: 7px 14px;
          font-size: 12px;
          font-weight: 600;
          line-height: 1.2;
          transition: all 0.2s ease;
          cursor: pointer;
        }
        .hospital-filter-tab:hover {
          border-color: var(--primary-color);
          color: var(--primary-color);
          background-color: #f8fafc;
        }
        /* Mobile hamburger menu & drawer overlay stacking */
        .mobile-nav-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.55);
          z-index: 1045;
        }
        @media only screen and (max-width: 1199px) {
          .header-bottom-area .navbar-collapse.show {
            position: absolute;
            top: calc(100% + 10px);
            left: 0;
            right: 0;
            z-index: 1055;
            background-color: #ffffff !important;
            padding: 16px 20px 22px !important;
            box-shadow: 0 16px 40px rgba(15, 23, 42, 0.18);
            border-radius: 12px;
            max-height: calc(100vh - 90px);
            overflow-y: auto;
          }
          .header-bottom-area .navbar-collapse .main-menu li a {
            padding: 10px 0;
          }
          .body-overlay.active {
            z-index: 1040 !important;
          }
          .sidebar.active {
            z-index: 1050 !important;
          }
        }
        /* Prevent iOS/mobile auto-zoom when focusing inputs & ensure mobile form/footer separation */
        html, body {
          touch-action: manipulation;
        }
        #top {
          min-height: 100dvh;
          display: flex;
          flex-direction: column;
        }
        #top > main {
          flex: 1 0 auto;
          position: relative;
          z-index: 2;
        }
        .footer-section {
          position: relative;
          z-index: 1;
          clear: both;
        }
        /* Fix fixed 100vh on .register-form overflowing into the footer on mobile */
        .register-section {
          padding: 48px 0 64px;
          position: relative;
          z-index: 2;
          overflow-x: clip;
        }
        .register-form {
          height: auto !important;
          min-height: calc(100svh - 220px);
          width: 100%;
        }
        .register-section .register-form .login-form {
          width: 100%;
        }
        .show_hide_password,
        .show_hide_password-2 {
          position: relative;
        }
        .show_hide_password input,
        .show_hide_password-2 input {
          padding-right: 46px !important;
        }
        .register-section .register-form .show_hide_password .show-pass,
        .register-section .show_hide_password-2 .show-pass-2 {
          top: 44px !important;
          right: 24px;
          z-index: 4;
          padding: 4px;
        }
        input,
        textarea,
        select,
        .form--control,
        .form-control {
          max-width: 100%;
          box-sizing: border-box;
          scroll-margin-top: 90px;
          scroll-margin-bottom: 120px;
        }
        input[type="file"].form--control,
        input[type="file"].form-control {
          height: auto !important;
          min-height: 46px;
          padding: 9px 12px !important;
          line-height: 1.4;
          background-color: #ffffff;
          cursor: pointer;
        }
        select.form--control,
        select.form-control {
          height: auto;
          min-height: 46px;
          line-height: 1.4;
          background-color: #ffffff;
          color: #0a0a0a;
        }
        textarea.form--control,
        textarea.form-control {
          height: auto;
          min-height: 110px;
          padding: 12px 16px;
          line-height: 1.5;
        }
        .otp {
          margin: 4px;
          border: 1.5px solid #cbd5e1;
          background-color: #ffffff;
          color: #0a0a0a;
          font-weight: 700;
        }
        .otp:focus {
          border: 2px solid var(--primary-color) !important;
          outline: none;
        }
        .hospital-theme-root .sidebar-logo .sidebar-logo-full {
          max-width: 192px;
        }
        @media only screen and (max-width: 991px) {
          input:not([type="checkbox"]):not([type="radio"]),
          textarea,
          select,
          .form--control,
          .form-control,
          .nice-select {
            font-size: 16px !important;
          }
          .body-wrapper {
            padding-bottom: 72px !important;
          }
          .scrollToTop {
            bottom: 20px;
            right: 16px;
            z-index: 90;
          }
        }
        @media only screen and (max-width: 767px) {
          .register-section {
            padding: 28px 0 56px;
          }
          .register-form {
            min-height: auto;
          }
          .forgot-password-section {
            padding: 36px 0 56px !important;
          }
          .forgot-password-section .forgot-password-area {
            padding: 24px 18px !important;
          }
          .footer-section .footer-area {
            padding-top: 52px;
          }
        }
        @media only screen and (max-width: 400px) {
          .footer-subscribe-box .btn--base {
            padding-left: 14px !important;
            padding-right: 14px !important;
          }
        }
        /* Sticky sidebar logo (full logo & collapsed mini favicon) for User & Hospital portals */
        .sidebar {
          height: 100vh;
          height: 100dvh;
          overflow: hidden !important;
          padding: 0 10px 18px !important;
        }
        .sidebar .sidebar-inner {
          display: flex;
          flex-direction: column;
          justify-content: flex-start !important;
          height: 100%;
          overflow: hidden;
        }
        .sidebar .sidebar-logo {
          flex-shrink: 0;
          padding: 20px 6px 14px;
          margin-bottom: 0;
          background-color: #fcfcfc;
          border-bottom: 1px solid rgba(15, 23, 42, 0.06);
          z-index: 10;
        }
        .sidebar .sidebar-scroll-body {
          flex: 1 1 auto;
          min-height: 0;
          overflow-y: auto;
          overflow-x: hidden;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding-top: 12px;
          scrollbar-width: thin;
        }
        .sidebar .sidebar-scroll-body::-webkit-scrollbar {
          width: 4px;
        }
        .sidebar .sidebar-scroll-body::-webkit-scrollbar-thumb {
          background: rgba(99, 125, 254, 0.25);
          border-radius: 4px;
        }
        @media only screen and (min-width: 1200px) {
          .sidebar.active:not(:hover) .sidebar-logo {
            padding: 18px 0 12px;
          }
          .sidebar.active:hover .sidebar-logo {
            padding: 20px 6px 14px;
          }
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

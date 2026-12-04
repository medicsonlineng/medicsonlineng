export const dynamic = "force-dynamic";

export default function PortalAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <link rel="stylesheet" href="/backend/css/fontawesome-all.min.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/bootstrap.min.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/line-awesome.min.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/animate.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/nice-select.css" precedence="admin" />
      <link rel="stylesheet" href="/backend/css/style.css" precedence="admin" />
      <style>{`
        body, h1, h2, h3, h4, h5, h6, .nav-tabs .nav-link, .submit-btn {
          font-family: var(--font-karla), "Karla", sans-serif;
        }
        .sidebar-logo .sidebar-main-logo {
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .sidebar-logo .sidebar-logo-full {
          display: block;
          max-width: 175px;
          height: auto;
        }
        .sidebar-logo .sidebar-logo-mini {
          display: none;
          width: 30px;
          height: 30px;
          object-fit: contain;
          margin: 0 auto;
        }
        @media only screen and (min-width: 1200px) {
          .body-overlay.mobile-drawer-overlay:not(.active) {
            visibility: hidden !important;
            opacity: 0 !important;
            pointer-events: none !important;
          }
          .sidebar {
            z-index: 100;
          }
          .sidebar.active,
          body.dark-version .sidebar.active {
            width: 60px !important;
          }
          .sidebar.active .sidebar-logo,
          body.dark-sidebar .sidebar.active .sidebar-logo {
            display: flex !important;
            justify-content: center;
          }
          .sidebar.active .sidebar-logo .sidebar-logo-full {
            display: none !important;
          }
          .sidebar.active .sidebar-logo .sidebar-logo-mini {
            display: block !important;
          }
          .sidebar.active:not(:hover) .sidebar-submenu,
          body.dark-sidebar .sidebar.active:not(:hover) .sidebar-submenu {
            display: none !important;
          }
          .sidebar.active:not(:hover) .sidebar-menu .sidebar-menu-item.sidebar-dropdown > a::after,
          body.dark-sidebar .sidebar.active:not(:hover) .sidebar-menu .sidebar-menu-item.sidebar-dropdown > a::after {
            display: none !important;
          }
          .sidebar.active:hover,
          body.dark-version .sidebar.active:hover {
            width: 220px !important;
            z-index: 105;
            box-shadow: 4px 0 18px rgba(0, 0, 0, 0.08);
          }
          body.dark-sidebar .sidebar.active:hover,
          body.dark-version.dark-sidebar .sidebar.active:hover {
            width: 225px !important;
          }
          .sidebar.active:hover .sidebar-logo .sidebar-logo-full {
            display: block !important;
          }
          .sidebar.active:hover .sidebar-logo .sidebar-logo-mini {
            display: none !important;
          }
          .sidebar.active:hover .sidebar-submenu.open {
            display: block !important;
          }
          .sidebar.active .sidebar-user-area .sidebar-user-content,
          .sidebar.active .menu-title,
          .sidebar.active .sidebar-menu-header,
          .sidebar.active .sidebar-item-badge {
            display: none;
          }
          .sidebar.active .sidebar-menu .sidebar-menu-item a {
            justify-content: center;
          }
          .sidebar.active .sidebar-menu .sidebar-menu-item a .menu-icon {
            margin-right: 0;
          }
          .sidebar.active .sidebar-menu .sidebar-menu-item.active a .menu-icon {
            display: block;
          }
          .sidebar.active .sidebar-menu .sidebar-menu-item.active a::before {
            display: none;
          }
          .sidebar.active:hover .sidebar-user-area .sidebar-user-thumb img {
            width: 60px;
            height: 60px;
          }
          .sidebar.active:hover .sidebar-user-area .sidebar-user-content,
          .sidebar.active:hover .menu-title,
          .sidebar.active:hover .sidebar-menu-header,
          .sidebar.active:hover .sidebar-item-badge {
            display: block;
          }
          .sidebar.active:hover .sidebar-menu .sidebar-menu-item a {
            justify-content: flex-start;
          }
          .sidebar.active:hover .sidebar-menu .sidebar-menu-item a .menu-icon {
            margin-right: 10px;
            display: inline-block;
          }
          .sidebar.active:hover .sidebar-menu .sidebar-menu-item.active a .menu-icon {
            display: inline-block;
          }
          .sidebar.active:hover .sidebar-menu .sidebar-menu-item.sidebar-dropdown > a::after {
            display: block !important;
          }
          .navbar-wrapper.active,
          .copyright-wrapper.active {
            margin-left: 105px;
          }
          body.dark-sidebar .navbar-wrapper.active,
          body.dark-sidebar .copyright-wrapper.active {
            margin-left: 100px;
          }
        }
        @media only screen and (max-width: 1199px) {
          .sidebar-logo {
            justify-content: space-between;
          }
          .sidebar.active {
            width: 220px;
            z-index: 998;
          }
          body.dark-sidebar .sidebar.active {
            width: 225px !important;
            z-index: 998;
          }
          .navbar-wrapper.active,
          .copyright-wrapper.active {
            margin-left: 0;
          }
          .body-wrapper.active {
            padding-left: 15px;
          }
        }
        /* Restore PHP Admin button & outline colors clobbered by .btn { color: #ffffff !important } */
        .btn.btn-outline-secondary {
          color: #5a5278 !important;
          border: 1px solid #d5d2e0;
          background-color: #ffffff;
        }
        .btn.btn-outline-secondary:hover,
        .btn.btn-outline-secondary:focus {
          color: #ffffff !important;
          background-color: #5a5278;
          border-color: #5a5278;
        }
        .btn.btn-outline-primary {
          color: #7367f0 !important;
          border: 1px solid #7367f0;
          background-color: transparent;
        }
        .btn.btn-outline-primary:hover,
        .btn.btn-outline-primary:focus {
          color: #ffffff !important;
          background-color: #7367f0;
          border-color: #7367f0;
        }
        .btn.btn-link {
          color: #5a5278 !important;
          text-decoration: none;
        }
        .btn.btn-link.text-danger {
          color: #ea5455 !important;
        }
        .btn--primary {
          background-color: #7367f0 !important;
          color: #ffffff !important;
        }
        .btn--secondary {
          background-color: #868e96 !important;
          color: #ffffff !important;
        }
        .btn--success {
          background-color: #28c76f !important;
          color: #ffffff !important;
        }
        .btn--danger {
          background-color: #ea5455 !important;
          color: #ffffff !important;
        }
        .btn--warning {
          background-color: #ff9f43 !important;
          color: #ffffff !important;
        }
        .btn--info {
          background-color: #1e9ff2 !important;
          color: #ffffff !important;
        }
        .btn--base.bg--primary {
          background: #7367f0 !important;
        }
        .btn--base.bg--info {
          background: #1e9ff2 !important;
        }
        .btn--base.bg--success {
          background: #28c76f !important;
        }
        .btn--base.bg--danger {
          background: #ea5455 !important;
        }
        .btn--base.bg--warning {
          background: #ff9f43 !important;
        }
        body.dark-version .btn.btn-outline-secondary {
          color: #d0d5df !important;
          background-color: #282e38;
          border-color: #3a4250;
        }
        body.dark-version .btn.btn-outline-secondary:hover {
          color: #ffffff !important;
          background-color: #5a5278;
          border-color: #5a5278;
        }
        body.dark-version .btn.btn-outline-primary {
          color: #a99ff7 !important;
          border-color: #7367f0;
        }
        body.dark-version .btn.btn-outline-primary:hover {
          color: #ffffff !important;
          background-color: #7367f0;
        }
        /* Prevent bottom-left mini-sidebar 30px circle avatar from being squished to 10px */
        .header.mini-sidebar {
          padding: 15px 5px;
        }
        .header.mini-sidebar .header-user-bar img {
          border-radius: 50% !important;
          object-fit: cover !important;
        }
        .sidebar-user-area .sidebar-user-thumb {
          display: inline-block;
          width: 60px;
          height: 60px;
          border-radius: 50%;
          overflow: hidden;
          transition: width 0.2s ease, height 0.2s ease;
        }
        .sidebar.active:not(:hover) .sidebar-user-area .sidebar-user-thumb {
          width: 30px;
          height: 30px;
        }
        .sidebar-user-area .sidebar-user-thumb img {
          width: 100%;
          height: 100%;
          max-width: none;
          object-fit: cover;
          border-radius: 50%;
        }
        /* Mini-sidebar popovers light & dark theme */
        .admin-mini-popover {
          position: absolute;
          background: #ffffff;
          color: #343a40;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
          z-index: 1065;
        }
        .admin-mini-popover a {
          color: inherit;
          text-decoration: none;
        }
        .admin-mini-popover a:hover {
          color: #7367f0;
        }
        body.dark-version .admin-mini-popover {
          background: #282e38 !important;
          color: #f7f7f7 !important;
          border-color: #3a4250 !important;
          box-shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
        }
        /* Support ticket chat drawer & list layout (PHP parity + dark mode + closing UX) */
        .support-profile-wrapper {
          overflow-y: auto;
        }
        .support-profile-list li {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 10px;
        }
        .support-profile-list li span {
          float: none !important;
          text-align: right;
          word-break: break-word;
        }
        body.dark-version .support-profile-wrapper {
          background-color: #313844 !important;
          color: #f7f7f7 !important;
          border-color: #3a4250 !important;
        }
        @media only screen and (max-width: 991px) {
          .support-profile-wrapper {
            z-index: 1060 !important;
          }
        }
        /* Complete Dark Mode & Topbar/Sidebar parity */
        @media only screen and (min-width: 1200px) {
          body.dark-version .sidebar.active {
            width: 60px !important;
          }
          body.dark-version .sidebar.active:hover {
            width: 220px !important;
          }
          body.dark-version.dark-sidebar .sidebar.active {
            width: 60px !important;
          }
          body.dark-version.dark-sidebar .sidebar.active:hover {
            width: 225px !important;
          }
        }
        body.dark-version .navbar-wrapper,
        body.dark-version .dashboard-title-part {
          background: #313844 !important;
        }
        body.dark-version.dark-sidebar .sidebar {
          background-color: #1f2530 !important;
        }
        body.dark-topbar .navbar-wrapper,
        body.dark-topbar .dashboard-title-part,
        body.dark-version.dark-topbar .navbar-wrapper,
        body.dark-version.dark-topbar .dashboard-title-part {
          background: #f1f1f1 !important;
        }
        body.dark-topbar .dashboard-title-part .title,
        body.dark-topbar .dashboard-title-part p,
        body.dark-topbar .dashboard-title-part .dashboard-path,
        body.dark-topbar .dashboard-title-part .dashboard-path a,
        body.dark-topbar .dashboard-title-part .dashboard-path span,
        body.dark-topbar .dashboard-title-part .sidebar-menu-bar,
        body.dark-version.dark-topbar .dashboard-title-part .title,
        body.dark-version.dark-topbar .dashboard-title-part p,
        body.dark-version.dark-topbar .dashboard-title-part .dashboard-path,
        body.dark-version.dark-topbar .dashboard-title-part .dashboard-path a,
        body.dark-version.dark-topbar .dashboard-title-part .dashboard-path span,
        body.dark-version.dark-topbar .dashboard-title-part .sidebar-menu-bar,
        body.dark-version.dark-topbar .header-top .title,
        body.dark-version.dark-topbar .header-top .sub-title {
          color: #343a40 !important;
        }
        body.dark-version .bg-white,
        body.dark-version .custom-card.bg-white,
        body.dark-version .booking-details-log.bg-white,
        body.dark-version .card.bg-white {
          background-color: #313844 !important;
          color: #f7f7f7 !important;
          border-color: #3a4250 !important;
        }
        body.dark-version .bg-light,
        body.dark-version form.bg-light,
        body.dark-version div.bg-light {
          background-color: #282e38 !important;
          color: #f7f7f7 !important;
          border-color: #3a4250 !important;
        }
        body.dark-version .border,
        body.dark-version .border-top,
        body.dark-version .border-bottom {
          border-color: #3a4250 !important;
        }
        body.dark-version .text-dark {
          color: #f7f7f7 !important;
        }
        body.dark-version .text-muted {
          color: #9097a7 !important;
        }
        body.dark-version input.form--control,
        body.dark-version select.form--control,
        body.dark-version textarea.form--control,
        body.dark-version .form-control,
        body.dark-version .form-select {
          background-color: #282e38 !important;
          color: #f7f7f7 !important;
          border-color: #3a4250 !important;
        }
        body.dark-version .list-group-item:not(.active) {
          background-color: #282e38 !important;
          color: #d0d5df !important;
          border-color: #3a4250 !important;
        }
        body.dark-version .list-group-item.active {
          background-color: #5a5278 !important;
          border-color: #5a5278 !important;
          color: #ffffff !important;
        }
        body.dark-version .table,
        body.dark-version .table th,
        body.dark-version .table td {
          color: #d0d5df !important;
          border-color: #3a4250 !important;
          background-color: transparent !important;
        }
        body.dark-version .settings-sidebar-area {
          color: #f7f7f7 !important;
        }
        /* Separate btn-group filter buttons cleanly so they never appear merged together */
        .btn-group {
          gap: 6px;
          flex-wrap: wrap;
        }
        .btn-group > .btn,
        .btn-group > button {
          border-radius: 6px !important;
          margin-left: 0 !important;
        }
        /* Admin theme toggle button & layout switchers: high-contrast PHP parity in both light & dark modes */
        .header-top .header-version-bar {
          background-color: #6F6593 !important;
          color: #ffffff !important;
          box-shadow: 0 2px 6px rgba(111, 101, 147, 0.35);
        }
        .header-top .header-version-bar i {
          color: #ffffff !important;
          font-size: 16px !important;
          line-height: 1 !important;
        }
        .mobile-theme-toggle-btn {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background-color: #6F6593;
          color: #ffffff !important;
          border: none;
          cursor: pointer;
          flex-shrink: 0;
        }
        .mobile-theme-toggle-btn i {
          color: #ffffff !important;
          font-size: 16px !important;
        }
        body.dark-version .mobile-theme-toggle-btn {
          background-color: #282e38;
          border: 1px solid #4b5563;
        }
        body.dark-version .header-top .header-version-bar,
        body.dark-min-sidebar .header-top .header-version-bar {
          background-color: #282e38 !important;
          color: #ffffff !important;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
        }
        .settings-sidebar-area .layout-area .layout-tab-switcher {
          background: rgba(90, 82, 120, 0.3);
        }
        body.dark-version .settings-sidebar-area .layout-area .layout-tab-switcher {
          background: rgba(144, 151, 167, 0.35);
        }
        body.dark-version .settings-sidebar-area .layout-area .layout-tab-switcher.active,
        .settings-sidebar-area .layout-area .layout-tab-switcher.active {
          background: #7367f0 !important;
        }
        .settings-sidebar-area .layout-area .layout-tab-switcher::before {
          background: #5a5278;
        }
        body.dark-version .settings-sidebar-area .layout-area .layout-tab-switcher::before {
          background: #d0d5df;
        }
        .settings-sidebar-area .layout-area .layout-tab-switcher.active::before,
        body.dark-version .settings-sidebar-area .layout-area .layout-tab-switcher.active::before {
          background: #ffffff !important;
          border: 2px solid #7367f0;
        }
        .toggle-container .switch-toggles {
          overflow: hidden;
        }
        .toggle-container .switch-toggles .switch {
          font-size: 12px;
          white-space: nowrap;
        }
        /* Rich Text Editor & Admin Modal dark-mode styling */
        .rte-editable:empty::before {
          content: attr(data-placeholder);
          color: #9ca3af;
          pointer-events: none;
        }
        body.dark-version .rte-wrapper {
          border-color: #3a4250 !important;
          background-color: #282e38 !important;
        }
        body.dark-version .rte-toolbar {
          background-color: #313844 !important;
          border-color: #3a4250 !important;
        }
        body.dark-version .rte-editable {
          background-color: #282e38 !important;
          color: #f7f7f7 !important;
        }
        body.dark-version .white-popup {
          background-color: #313844 !important;
          color: #f7f7f7 !important;
          border: 1px solid #3a4250;
        }
        /* Mobile hamburger drawer overlay stacking & prevent input zoom */
        @media only screen and (max-width: 1199px) {
          .body-overlay.active,
          .body-overlay.mobile-drawer-overlay {
            visibility: visible !important;
            opacity: 1 !important;
            z-index: 1040 !important;
          }
          .sidebar.active {
            z-index: 1050 !important;
          }
          .header.active {
            z-index: 1055 !important;
          }
        }
        html, body {
          touch-action: manipulation;
        }
        @media only screen and (max-width: 991px) {
          input,
          textarea,
          select,
          .form--control,
          .form-control,
          .nice-select {
            font-size: 16px !important;
          }
        }
        /* Pin Admin sidebar logo (and mini favicon) + admin profile info to top while menu links scroll */
        .sidebar {
          height: 100vh;
          height: 100dvh;
          padding: 0 !important;
          overflow: hidden !important;
        }
        .sidebar-inner {
          display: flex;
          flex-direction: column;
          height: 100%;
          overflow: hidden;
          padding: 15px 15px 16px;
        }
        .sidebar-logo {
          flex-shrink: 0;
          padding: 2px 2px 12px;
          margin-bottom: 0;
        }
        .sidebar-user-area {
          flex-shrink: 0;
          padding-top: 12px;
          padding-bottom: 14px;
          margin-bottom: 8px;
          border-bottom: 1px solid rgba(90, 82, 120, 0.1);
        }
        body.dark-version .sidebar-user-area,
        body.dark-sidebar .sidebar-user-area {
          border-bottom-color: rgba(255, 255, 255, 0.08);
        }
        .sidebar-menu-wrapper {
          flex: 1 1 auto;
          min-height: 0;
          overflow-y: auto;
          overflow-x: hidden;
          scrollbar-width: thin;
        }
        .sidebar-menu-wrapper::-webkit-scrollbar {
          width: 4px;
        }
        .sidebar-menu-wrapper::-webkit-scrollbar-thumb {
          background: rgba(115, 103, 240, 0.25);
          border-radius: 4px;
        }
        @media only screen and (min-width: 1200px) {
          .sidebar.active:not(:hover) .sidebar-inner {
            padding: 15px 8px 16px;
          }
          .sidebar.active:not(:hover) .sidebar-user-area {
            padding-top: 8px;
            padding-bottom: 10px;
          }
          .sidebar.active:hover .sidebar-inner {
            padding: 15px 15px 16px;
          }
        }
      `}</style>
      {children}
    </>
  );
}

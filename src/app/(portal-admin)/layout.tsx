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
          .sidebar.active:hover {
            width: 220px;
          }
          body.dark-sidebar .sidebar.active:hover {
            width: 225px !important;
          }
          .sidebar.active:hover .sidebar-logo .sidebar-logo-full {
            display: block !important;
          }
          .sidebar.active:hover .sidebar-logo .sidebar-logo-mini {
            display: none !important;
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
          }
          .sidebar.active:hover .sidebar-menu .sidebar-menu-item.active a .menu-icon {
            display: none;
          }
          .sidebar.active:hover .sidebar-menu .sidebar-menu-item.active a::before {
            display: block;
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
      `}</style>
      {children}
    </>
  );
}

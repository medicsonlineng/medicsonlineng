"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";

interface AdminShellProps {
  logoUrl: string;
  favUrl: string;
  darkLogoUrl: string;
  darkFavUrl: string;
  adminName: string;
  adminRole: string;
  adminAvatar: string;
  siteName: string;
  webVersion: string;
  pendingTickets: number;
  notifications: Array<{ _id: string; title: string; time: string }>;
  children: React.ReactNode;
}

const SIDEBAR_GROUPS = [
  {
    header: null,
    items: [{ href: "/admin/dashboard", label: "Dashboard", icon: "las la-rocket" }],
  },
  {
    header: "DEFAULT",
    items: [
      { href: "/admin/currency", label: "Setup Currency", icon: "las la-coins" },
      { href: "/admin/trx-settings", label: "Fees & Charges", icon: "las la-wallet" },
    ],
  },
  {
    header: "LOGS",
    items: [
      { href: "/admin/booking-log", label: "Booking Logs", icon: "las la-calculator" },
      { href: "/admin/money-out", label: "Money Out Logs", icon: "las la-sign-out-alt" },
    ],
  },
  {
    header: "INTERFACE PANEL",
    items: [
      { href: "/admin/users", label: "User Care", icon: "las la-user-edit" },
      { href: "/admin/hospitals", label: "Hospital Care", icon: "las la-hospital-user" },
      { href: "/admin/admins", label: "Admin Care", icon: "las la-user-shield" },
    ],
  },
  {
    header: "SETTINGS",
    items: [
      { href: "/admin/web-settings", label: "Web Settings", icon: "lab la-safari" },
      { href: "/admin/app-settings", label: "App Settings", icon: "las la-mobile" },
      { href: "/admin/languages", label: "Languages", icon: "las la-language" },
      { href: "/admin/system-maintenance", label: "System Maintenance", icon: "las la-tools" },
    ],
  },
  {
    header: "VERIFICATION CENTER",
    items: [{ href: "/admin/setup-email", label: "Setup Email", icon: "las la-envelope-open-text" }],
  },
  {
    header: "SETUP WEB CONTENT",
    items: [
      { href: "/admin/setup-sections", label: "Setup Sections & CMS", icon: "las la-terminal" },
      { href: "/admin/setup-sections?tab=hospital", label: "Hospital Sections", icon: "las la-store" },
      { href: "/admin/setup-sections?tab=pages", label: "Setup Pages & Links", icon: "las la-file-alt" },
      { href: "/admin/setup-sections?tab=extensions", label: "Extensions & KYC", icon: "las la-puzzle-piece" },
    ],
  },
  {
    header: "PAYMENT METHODS",
    items: [
      { href: "/admin/payment-gateways", label: "Automatic & Manual", icon: "las la-funnel-dollar" },
      { href: "/admin/crypto-assets", label: "Crypto Assets", icon: "las la-coins" },
    ],
  },
  {
    header: "NOTIFICATION",
    items: [
      { href: "/admin/push-notification", label: "Push Notification", icon: "las la-bell" },
      { href: "/admin/subscribers", label: "Subscribers", icon: "las la-users" },
      { href: "/admin/contact-messages", label: "Contact Messages", icon: "las la-sms" },
    ],
  },
  {
    header: "BONUS",
    items: [
      { href: "/admin/cookie", label: "GDPR Cookie", icon: "las la-cookie-bite" },
      { href: "/admin/server-info", label: "Server Info", icon: "las la-sitemap" },
    ],
  },
];

export default function AdminShell({
  logoUrl,
  favUrl,
  darkLogoUrl,
  darkFavUrl,
  adminName,
  adminRole,
  adminAvatar,
  siteName,
  webVersion,
  pendingTickets,
  notifications,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, dir } = useI18n();
  const [sidebarActive, setSidebarActive] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Independent Theme Toggles (fixing Laravel's inverted toggle bug)
  const [darkMode, setDarkMode] = useState(false);
  const [lightTopbar, setLightTopbar] = useState(false);
  const [darkSidebar, setDarkSidebar] = useState(false);
  const [darkMinSidebar, setDarkMinSidebar] = useState(false);
  const [rtlDir, setRtlDir] = useState(dir === "rtl");

  useEffect(() => {
    setDarkMode(localStorage.getItem("dh_admin_dark") === "1");
    setLightTopbar(localStorage.getItem("dh_admin_light_topbar") === "1");
    setDarkSidebar(localStorage.getItem("dh_admin_dark_sidebar") === "1");
    setDarkMinSidebar(localStorage.getItem("dh_admin_dark_min") === "1");
    const savedRtl = localStorage.getItem("dh_admin_rtl");
    setRtlDir(savedRtl !== null ? savedRtl === "1" : dir === "rtl");
  }, [dir]);

  useEffect(() => {
    document.body.classList.toggle("dark-version", darkMode);
    document.body.classList.toggle("dark-topbar", lightTopbar);
    document.body.classList.toggle("dark-sidebar", darkSidebar);
    document.body.classList.toggle("dark-min-sidebar", darkMinSidebar);
    document.body.classList.toggle("rtl", rtlDir);
    document.documentElement.dir = rtlDir ? "rtl" : "ltr";
    localStorage.setItem("dh_admin_dark", darkMode ? "1" : "0");
    localStorage.setItem("dh_admin_light_topbar", lightTopbar ? "1" : "0");
    localStorage.setItem("dh_admin_dark_sidebar", darkSidebar ? "1" : "0");
    localStorage.setItem("dh_admin_dark_min", darkMinSidebar ? "1" : "0");
  }, [darkMode, lightTopbar, darkSidebar, darkMinSidebar, rtlDir]);

  const handleLogout = async () => {
    await fetch("/api/auth/admin/logout", { method: "POST" });
    toast.success("Admin logged out.");
    router.push("/admin/login");
    router.refresh();
  };

  const handleCacheClear = async () => {
    const res = await fetch("/api/admin/cache-clear", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (res.ok) toast.success("Application cache cleared!");
  };

  const handleClearNotifications = async () => {
    const res = await fetch("/api/admin/notifications-clear", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      toast.success("Notifications cleared.");
      router.refresh();
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

  const pageTitle =
    SIDEBAR_GROUPS.flatMap((g) => g.items).find((i) => pathname === i.href.split("?")[0])
      ?.label || "Admin Panel";

  return (
    <div className="page-wrapper">
      <div
        id="body-overlay"
        className={`body-overlay ${sidebarActive || settingsOpen ? "active" : ""}`}
        onClick={() => {
          setSidebarActive(false);
          setSettingsOpen(false);
        }}
      />

      {/* Right Settings Drawer (240px slide-in) */}
      <div className={`settings-sidebar-area ${settingsOpen ? "active" : ""}`}>
        <div className="settings-sidebar-header d-flex justify-content-between align-items-center p-3 border-bottom">
          <h5 className="title mb-0">Settings</h5>
          <button
            type="button"
            className="btn btn-sm border-0 bg-transparent"
            onClick={() => setSettingsOpen(false)}
          >
            <i className="las la-times fs-5" />
          </button>
        </div>
        <div className="settings-sidebar-body p-3">
          {[
            { label: "Dark Mode", value: darkMode, set: setDarkMode },
            { label: "Light Topbar", value: lightTopbar, set: setLightTopbar },
            { label: "Dark Sidebar", value: darkSidebar, set: setDarkSidebar },
            { label: "Dark Min Sidebar", value: darkMinSidebar, set: setDarkMinSidebar },
            {
              label: "RTL Direction",
              value: rtlDir,
              set: (val: boolean) => {
                setRtlDir(val);
                localStorage.setItem("dh_admin_rtl", val ? "1" : "0");
              },
            },
          ].map((item) => (
            <div key={item.label} className="d-flex justify-content-between align-items-center mb-3">
              <span className="small fw-semibold">{t(item.label)}</span>
              <input
                type="checkbox"
                checked={item.value}
                onChange={(e) => item.set(e.target.checked)}
                style={{ width: "18px", height: "18px", cursor: "pointer" }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Left Mini-Sidebar (40px icon rail) */}
      <div className={`header mini-sidebar ${sidebarActive ? "active" : ""}`}>
        <div className="header-top d-flex flex-column align-items-center gap-3">
          <button
            type="button"
            title="Toggle Dark Mode"
            onClick={() => setDarkMode((v) => !v)}
            style={{
              width: "30px",
              height: "30px",
              borderRadius: "50%",
              background: "#6F6593",
              color: "#fff",
              border: "none",
            }}
          >
            <i className={darkMode ? "las la-sun" : "las la-moon"} />
          </button>

          <div className="position-relative">
            <button
              type="button"
              title="Search Menu"
              className="border-0 bg-transparent"
              onClick={() => setSearchOpen((v) => !v)}
            >
              <i className="las la-search fs-5" />
            </button>
            {searchOpen && (
              <div
                style={{
                  position: "absolute",
                  left: "36px",
                  top: "-4px",
                  width: "220px",
                  background: "#fff",
                  padding: "8px",
                  borderRadius: "6px",
                  boxShadow: "0 4px 14px rgba(0,0,0,0.18)",
                  zIndex: 999,
                }}
              >
                <input
                  className="form--control"
                  placeholder="Filter sidebar..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            title="Fullscreen"
            className="border-0 bg-transparent"
            onClick={toggleFullscreen}
          >
            <i className="las la-expand fs-5" />
          </button>

          <div className="position-relative">
            <button
              type="button"
              title="Notifications"
              className="border-0 bg-transparent position-relative"
              onClick={() => {
                setNotifOpen((v) => !v);
                setTicketOpen(false);
                setProfileOpen(false);
              }}
            >
              <i className="las la-bell fs-5" />
              {notifications.length > 0 && <span className="bling-area" />}
            </button>
            {notifOpen && (
              <div
                style={{
                  position: "absolute",
                  left: "36px",
                  top: 0,
                  width: "280px",
                  background: "#fff",
                  borderRadius: "8px",
                  boxShadow: "0 6px 24px rgba(0,0,0,0.18)",
                  padding: "12px",
                  zIndex: 1000,
                }}
              >
                <div className="d-flex justify-content-between align-items-center mb-2 border-bottom pb-2">
                  <strong className="small">Notifications</strong>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-danger"
                    onClick={handleClearNotifications}
                  >
                    Clear All
                  </button>
                </div>
                <div style={{ maxHeight: "240px", overflowY: "auto" }}>
                  {notifications.length === 0 ? (
                    <p className="small text-muted mb-0">No notifications.</p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n._id} className="py-2 border-bottom small">
                        <div>{n.title}</div>
                        <small className="text-muted">{n.time}</small>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="position-relative">
            <button
              type="button"
              title="Support Tickets"
              className="border-0 bg-transparent position-relative"
              onClick={() => {
                setTicketOpen((v) => !v);
                setNotifOpen(false);
                setProfileOpen(false);
              }}
            >
              <i className="las la-headset fs-5" />
              {pendingTickets > 0 && (
                <span
                  className="badge bg-danger rounded-pill"
                  style={{ position: "absolute", top: "-6px", right: "-8px", fontSize: "9px" }}
                >
                  {pendingTickets}
                </span>
              )}
            </button>
            {ticketOpen && (
              <div
                style={{
                  position: "absolute",
                  left: "36px",
                  top: 0,
                  width: "210px",
                  background: "#fff",
                  borderRadius: "8px",
                  boxShadow: "0 6px 24px rgba(0,0,0,0.18)",
                  padding: "10px",
                  zIndex: 1000,
                }}
              >
                <strong className="small d-block border-bottom pb-1 mb-2">Support Tickets</strong>
                <Link href="/admin/support-ticket?status=pending" className="d-block py-1 small" onClick={() => setTicketOpen(false)}>Pending ({pendingTickets})</Link>
                <Link href="/admin/support-ticket?status=active" className="d-block py-1 small" onClick={() => setTicketOpen(false)}>Active Tickets</Link>
                <Link href="/admin/support-ticket?status=solved" className="d-block py-1 small" onClick={() => setTicketOpen(false)}>Solved Tickets</Link>
                <Link href="/admin/support-ticket" className="d-block py-1 small" onClick={() => setTicketOpen(false)}>All Tickets</Link>
              </div>
            )}
          </div>
        </div>

        <div className="header-bottom d-flex flex-column align-items-center gap-3 mt-auto">
          <button
            type="button"
            title="Theme Settings"
            className="border-0 bg-transparent"
            onClick={() => setSettingsOpen(true)}
          >
            <i className="las la-cog fs-5" />
          </button>

          <div className="position-relative">
            <button
              type="button"
              className="border-0 bg-transparent p-0"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
                setTicketOpen(false);
              }}
            >
              <img
                src={adminAvatar}
                alt={adminName}
                style={{ width: "30px", height: "30px", borderRadius: "50%", objectFit: "cover" }}
              />
            </button>
            {profileOpen && (
              <div
                style={{
                  position: "absolute",
                  left: "36px",
                  bottom: 0,
                  width: "190px",
                  background: "#fff",
                  borderRadius: "8px",
                  boxShadow: "0 6px 24px rgba(0,0,0,0.18)",
                  padding: "10px",
                  zIndex: 1000,
                }}
              >
                <Link href="/admin/profile" className="d-block py-1 small" onClick={() => setProfileOpen(false)}>Admin Profile</Link>
                <Link href="/admin/profile?tab=password" className="d-block py-1 small" onClick={() => setProfileOpen(false)}>Change Password</Link>
                <Link href="/admin/profile?tab=2fa" className="d-block py-1 small" onClick={() => setProfileOpen(false)}>Google 2FA</Link>
                <button type="button" className="btn btn-link btn-sm text-danger p-0 mt-1" onClick={handleLogout}>
                  Logout
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            title="Logout"
            className="border-0 bg-transparent text-danger"
            onClick={handleLogout}
          >
            <i className="las la-power-off fs-5" />
          </button>
        </div>
      </div>

      {/* Main Admin Sidebar (220px at margin-left: 45px) */}
      <div className={`sidebar ${sidebarActive ? "active" : ""}`}>
        <div className="sidebar-inner">
          <div className="sidebar-logo">
            <Link href="/admin/dashboard" className="sidebar-main-logo">
              <img
                src={darkSidebar || darkMode ? darkLogoUrl : logoUrl}
                alt={siteName}
                className="sidebar-logo-full"
              />
              <img
                src={darkSidebar || darkMode ? darkFavUrl : favUrl}
                alt={siteName}
                className="sidebar-logo-mini"
              />
            </Link>
            <div className="d-xl-none">
              <button
                type="button"
                className="sidebar-menu-bar border-0 bg-transparent"
                style={{ display: "inline-block" }}
                onClick={() => setSidebarActive(false)}
              >
                <i className="fas fa-times" />
              </button>
            </div>
          </div>
          <div className="sidebar-user-area">
            <div className="sidebar-user-thumb">
              <Link href="/admin/profile">
                <img src={adminAvatar} alt={adminName} />
              </Link>
            </div>
            <div className="sidebar-user-content">
              <h6 className="title">{adminName}</h6>
              <span className="sub-title">{adminRole}</span>
            </div>
          </div>

          <div className="sidebar-menu-wrapper">
            <ul className="sidebar-menu">
              {SIDEBAR_GROUPS.map((group, gIdx) => {
                const filtered = group.items.filter(
                  (i) =>
                    !searchTerm ||
                    i.label.toLowerCase().includes(searchTerm.toLowerCase())
                );
                if (filtered.length === 0) return null;
                return (
                  <Fragment key={gIdx}>
                    {group.header && (
                      <li className="sidebar-menu-header">{group.header}</li>
                    )}
                    {filtered.map((item) => {
                      const baseHref = item.href.split("?")[0];
                      const active = pathname === baseHref;
                      return (
                        <li
                          key={item.href}
                          className={`sidebar-menu-item ${active ? "active" : ""}`}
                        >
                          <Link
                            href={item.href}
                            onClick={() => {
                              if (typeof window !== "undefined" && window.innerWidth <= 1199) {
                                setSidebarActive(false);
                              }
                            }}
                          >
                            <i className={`menu-icon ${item.icon}`} />
                            <span className="menu-title">{t(item.label)}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </Fragment>
                );
              })}
              <li className="sidebar-menu-item">
                <a
                  href="#clear-cache"
                  onClick={(e) => {
                    e.preventDefault();
                    handleCacheClear();
                  }}
                >
                  <i className="menu-icon las la-broom" />
                  <span className="menu-title">{t("Clear Cache")}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Main Content Wrapper with overlapping #5a5278 Header Band */}
      <div className={`main-wrapper ${sidebarActive ? "active" : ""}`}>
        <div className="main-body-wrapper">
          <nav className={`navbar-wrapper ${sidebarActive ? "active" : ""}`}>
            <div className="dashboard-title-part">
              <div className="left">
                <div className="icon">
                  <button
                    type="button"
                    className="sidebar-menu-bar"
                    onClick={() => setSidebarActive((v) => !v)}
                  >
                    <i className="fas fa-exchange-alt" />
                  </button>
                </div>
                <div className="content">
                  <h3 className="title">{t(pageTitle)}</h3>
                  <p>{t("Welcome To")} {siteName} {t("Admin Panel")}</p>
                </div>
              </div>
              <div className="right">
                <div className="dashboard-path">
                  <span className="main-path">
                    <Link href="/admin/dashboard">{t("Dashboard")}</Link>
                  </span>
                  <i className="las la-angle-right mx-1" />
                  <span className="active-path">{t(pageTitle)}</span>
                </div>
              </div>
            </div>
          </nav>

          <div className={`body-wrapper ${sidebarActive ? "active" : ""}`}>
            {children}
          </div>
        </div>

        <div className={`copyright-wrapper ${sidebarActive ? "active" : ""}`}>
          <div className="copyright-area d-flex justify-content-between align-items-center">
            <p className="mb-0 small">
              Developed by <strong>{siteName}</strong>
            </p>
            <p className="mb-0 small">v{webVersion}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";
import { useI18n } from "@/components/shared/I18nContext";

interface NavItem {
  href: string;
  label: string;
  icon: string;
}

const HOSPITAL_KYC_GATED_PATHS = [
  "/hospitals/booking-request",
  "/hospitals/home-service-request",
  "/hospitals/withdraw-money",
  "/hospitals/department",
  "/hospitals/branch",
  "/hospitals/doctor",
  "/hospitals/investigation",
  "/hospitals/health-package",
];

export default function PortalDashboardShell({
  portal,
  kycRequired = false,
  kycPending = false,
  logoUrl,
  favLogoUrl,
  avatarUrl,
  profileHref,
  supportHref,
  supportHeading,
  navItems,
  notifications,
  children,
}: {
  portal: "user" | "hospital";
  kycRequired?: boolean;
  kycPending?: boolean;
  logoUrl: string;
  favLogoUrl: string;
  avatarUrl: string;
  profileHref: string;
  supportHref: string;
  supportHeading: string;
  navItems: NavItem[];
  notifications: Array<{ _id: string; title: string; subtitle: string; time: string; href?: string }>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const isKycBlocked =
    portal === "hospital" &&
    kycRequired &&
    HOSPITAL_KYC_GATED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  useEffect(() => {
    if (!notifOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [notifOpen]);

  useEffect(() => {
    if (isKycBlocked) {
      toast.warning(
        kycPending
          ? t("Your KYC information is pending. Please wait for admin confirmation.")
          : t("Please verify your KYC information before any action.")
      );
      router.replace("/hospitals/authorize/kyc");
    }
  }, [isKycBlocked, kycPending, router, t]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      const endpoint =
        portal === "hospital" ? "/api/auth/hospital/logout" : "/api/auth/user/logout";
      await fetch(endpoint, { method: "POST" });
      toast.success("Logged out successfully.");
      router.push(portal === "hospital" ? "/hospitals/login" : "/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
      setLogoutOpen(false);
    }
  };

  const activeNav = navItems.find(
    (n) => pathname === n.href || pathname.startsWith(`${n.href}/`)
  );

  return (
    <div className="page-wrapper">
      <div
        className={`body-overlay ${collapsed ? "active" : ""}`}
        onClick={() => setCollapsed(false)}
      />
      <div className={`sidebar ${collapsed ? "active" : ""}`}>
        <div className="sidebar-inner">
          <div className="sidebar-menu-wrapper">
            <div className="sidebar-logo">
              <Link href="/" className="sidebar-main-logo">
                <img src={logoUrl} alt="Logo" className="sidebar-logo-full" />
                <img src={favLogoUrl} alt="Logo" className="sidebar-logo-mini" />
              </Link>
              <div className="d-xl-none">
                <button
                  type="button"
                  className="sidebar-menu-bar border-0 bg-transparent"
                  style={{ display: "inline-block" }}
                  onClick={() => setCollapsed(false)}
                >
                  <i className="fas fa-times" />
                </button>
              </div>
            </div>
            <ul className="sidebar-menu">
              {navItems.map((item) => {
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li
                    key={item.href}
                    className={`sidebar-menu-item ${isActive ? "active" : ""}`}
                  >
                    <Link
                      href={item.href}
                      onClick={() => {
                        if (typeof window !== "undefined" && window.innerWidth <= 1199) {
                          setCollapsed(false);
                        }
                      }}
                    >
                      <i className={`menu-icon ${item.icon}`} />
                      <span className="menu-title">{t(item.label)}</span>
                    </Link>
                  </li>
                );
              })}
              <li className="sidebar-menu-item">
                <a
                  href="#logout"
                  onClick={(e) => {
                    e.preventDefault();
                    setLogoutOpen(true);
                  }}
                >
                  <i className="menu-icon las la-sign-out-alt" />
                  <span className="menu-title">{t("Logout")}</span>
                </a>
              </li>
            </ul>
          </div>
          <div
            className="sidebar-doc-box bg_img"
            style={{
              backgroundImage: "url(/frontend/images/element/sidebar-bg.webp)",
            }}
          >
            <div className="sidebar-doc-icon">
              <i className="las la-headphones-alt" />
            </div>
            <div className="sidebar-doc-content">
              <h4 className="title">{t(supportHeading)}</h4>
              <p>{t("How can we help you?")}</p>
              <div className="sidebar-doc-btn">
                <Link href={supportHref} className="btn--base w-100">
                  {t("Get Support")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className={`main-wrapper ${collapsed ? "active" : ""}`}>
        <div className="main-body-wrapper">
          <nav className={`navbar-wrapper ${collapsed ? "active" : ""}`}>
          <div className="dashboard-title-part">
            <div className="left">
              <div className="icon">
                <button
                  type="button"
                  className="sidebar-menu-bar"
                  onClick={() => setCollapsed((v) => !v)}
                >
                  <i className="fas fa-exchange-alt" />
                </button>
              </div>
              <div className="dashboard-path">
                <span className="main-path">
                  <Link href={portal === "hospital" ? "/hospitals/dashboard" : "/user/dashboard"}>
                    {t("Dashboard")}
                  </Link>
                </span>
                {activeNav && activeNav.label !== "Dashboard" && (
                  <>
                    <i className="las la-angle-right mx-1" />
                    <span className="active-path">{t(activeNav.label)}</span>
                  </>
                )}
              </div>
            </div>

            <div className="right">
              <div className="header-notification-wrapper" ref={notifRef}>
                <button
                  type="button"
                  className="notification-icon"
                  onClick={() => setNotifOpen((v) => !v)}
                >
                  <i className="las la-bell" />
                </button>
                {notifOpen && (
                  <div className="notification-wrapper active" style={{ display: "block" }}>
                    <div className="notification-header">
                      <h5 className="title">{t("Notification")}</h5>
                    </div>
                    <ul className="notification-list">
                      {notifications.length === 0 ? (
                        <p className="text-center py-3 text-muted small mb-0">{t("No Notification Found!")}</p>
                      ) : (
                        notifications.map((n) => (
                          <li
                            key={n._id}
                            style={n.href ? { cursor: "pointer" } : undefined}
                            onClick={() => {
                              if (n.href) {
                                setNotifOpen(false);
                                router.push(n.href);
                              }
                            }}
                          >
                            <div className="thumb">
                              <img src={avatarUrl} alt="user" />
                            </div>
                            <div className="content">
                              <div className="title-area">
                                <h5 className="title">{n.title}</h5>
                                <span className="time">{n.time}</span>
                              </div>
                              <span className="sub-title">{n.subtitle}</span>
                            </div>
                          </li>
                        ))
                      )}
                    </ul>
                  </div>
                )}
              </div>

              <div className="header-user-wrapper">
                <div className="header-user-thumb">
                  <Link href={profileHref}>
                    <img src={avatarUrl} alt="client" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </nav>

        <div className={`body-wrapper ${collapsed ? "active" : ""}`}>
          {isKycBlocked ? (
            <div className="py-5 text-center text-muted">
              <i className="las la-id-card la-2x d-block mb-2" />
              {t("Redirecting to KYC verification...")}
            </div>
          ) : (
            children
          )}
        </div>
        </div>
      </div>

      <ConfirmModal
        open={logoutOpen}
        onOpenChange={setLogoutOpen}
        title={t("Confirm Logout")}
        description={t("Are you sure you want to log out of your account?")}
        confirmLabel={t("Logout")}
        loading={loggingOut}
        onConfirm={handleLogout}
      />
    </div>
  );
}

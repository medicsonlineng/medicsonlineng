"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import PusherClient from "pusher-js";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";
import PusherBeamsRegistrar from "@/components/shared/PusherBeamsRegistrar";
import { useI18n } from "@/components/shared/I18nContext";

interface NavItem {
  href: string;
  label: string;
  icon: string;
}

interface PortalNotifItem {
  _id: string;
  title: string;
  subtitle: string;
  time: string;
  href?: string;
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

function resolveFallbackBreadcrumb(pathname: string): string | null {
  if (pathname.endsWith("/profile")) return "Profile";
  if (pathname.includes("/support-ticket/create")) return "Create Support Ticket";
  if (pathname.includes("/support-ticket")) return "Support Ticket";
  if (pathname.includes("/withdraw-money/instruction")) return "Withdraw Instructions";
  if (pathname.includes("/withdraw-money/logs")) return "Withdraw Logs";
  return null;
}

export default function PortalDashboardShell({
  portal,
  actorId,
  pusherKey,
  pusherCluster = "ap2",
  beamsInstanceId,
  kycRequired = false,
  kycPending = false,
  kycVerified = false,
  displayName,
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
  actorId?: string;
  pusherKey?: string;
  pusherCluster?: string;
  beamsInstanceId?: string;
  kycRequired?: boolean;
  kycPending?: boolean;
  kycVerified?: boolean;
  displayName?: string;
  logoUrl: string;
  favLogoUrl: string;
  avatarUrl: string;
  profileHref: string;
  supportHref: string;
  supportHeading: string;
  navItems: NavItem[];
  notifications: PortalNotifItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const [notifList, setNotifList] = useState<PortalNotifItem[]>(notifications);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setNotifList(notifications);
  }, [notifications]);

  useEffect(() => {
    const key = pusherKey || process.env.NEXT_PUBLIC_PUSHER_KEY;
    const cluster = pusherKey
      ? pusherCluster || process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2"
      : process.env.NEXT_PUBLIC_PUSHER_CLUSTER || pusherCluster || "ap2";
    if (!key || !actorId) return;

    const channelName = portal === "hospital" ? `hospital.${actorId}` : `user.${actorId}`;
    const eventName = portal === "hospital" ? "hospital-push" : "user-push";
    const pusher = new PusherClient(key, { cluster });
    const channel = pusher.subscribe(channelName);

    channel.bind(eventName, (data: { title?: string; subtitle?: string; href?: string }) => {
      const nextItem: PortalNotifItem = {
        _id: `live-${Date.now()}`,
        title: data?.title || "New Notification",
        subtitle: data?.subtitle || "",
        time: "Just now",
        href: data?.href,
      };
      setNotifList((prev) => [nextItem, ...prev.slice(0, 14)]);
      setHasUnread(true);
      toast.info(nextItem.title, {
        description: nextItem.subtitle || undefined,
      });
    });

    return () => {
      channel.unbind_all();
      pusher.unsubscribe(channelName);
      pusher.disconnect();
    };
  }, [portal, actorId, pusherKey, pusherCluster]);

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
      toast.success(t("Logged out successfully."));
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
  const breadcrumbLabel = activeNav?.label || resolveFallbackBreadcrumb(pathname);

  return (
    <div className="page-wrapper">
      <PusherBeamsRegistrar role={portal} actorId={actorId} instanceId={beamsInstanceId} />
      <div
        className={`body-overlay ${collapsed ? "active" : ""}`}
        onClick={() => setCollapsed(false)}
      />
      <div className={`sidebar ${collapsed ? "active" : ""}`}>
        <div className="sidebar-inner">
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
          <div className="sidebar-scroll-body">
            <div className="sidebar-menu-wrapper">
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
                <div className="dashboard-path d-flex align-items-center flex-wrap gap-2">
                  <span className="main-path">
                    <Link href={portal === "hospital" ? "/hospitals/dashboard" : "/user/dashboard"}>
                      {t("Dashboard")}
                    </Link>
                  </span>
                  {breadcrumbLabel && breadcrumbLabel !== "Dashboard" && (
                    <>
                      <i className="las la-angle-right mx-1" />
                      <span className="active-path">{t(breadcrumbLabel)}</span>
                    </>
                  )}
                  <span
                    className={`portal-identity-pill d-none d-sm-inline-flex ${
                      portal === "hospital" ? "portal-identity-hospital" : ""
                    }`}
                  >
                    <i
                      className={
                        portal === "hospital" ? "las la-hospital-alt" : "las la-user-injured"
                      }
                    />
                    <span>
                      {portal === "hospital" ? t("Hospital Portal") : t("Patient Portal")}
                    </span>
                    {portal === "hospital" && kycVerified && (
                      <i
                        className="las la-check-circle"
                        title={t("KYC Verified")}
                        style={{ color: "#059669" }}
                      />
                    )}
                  </span>
                </div>
              </div>

              <div className="right">
                <div className="header-notification-wrapper" ref={notifRef}>
                  <button
                    type="button"
                    className="notification-icon position-relative"
                    onClick={() => {
                      setNotifOpen((v) => !v);
                      setHasUnread(false);
                    }}
                  >
                    <i className="las la-bell" />
                    {hasUnread && (
                      <span
                        className="bg-danger rounded-circle"
                        style={{
                          position: "absolute",
                          top: "6px",
                          right: "6px",
                          width: "8px",
                          height: "8px",
                        }}
                      />
                    )}
                  </button>
                  {notifOpen && (
                    <div className="notification-wrapper active" style={{ display: "block" }}>
                      <div className="notification-header">
                        <h5 className="title">{t("Notification")}</h5>
                      </div>
                      <ul className="notification-list">
                        {notifList.length === 0 ? (
                          <p className="text-center py-3 text-muted small mb-0">
                            {t("No Notification Found!")}
                          </p>
                        ) : (
                          notifList.map((n) => (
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

                <div className="d-flex align-items-center gap-2">
                  {displayName && (
                    <Link
                      href={profileHref}
                      className="d-none d-md-flex flex-column text-end text-decoration-none me-1"
                      style={{ lineHeight: 1.2 }}
                    >
                      <span
                        className="fw-semibold text-dark"
                        style={{
                          fontSize: "13px",
                          maxWidth: "160px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {displayName}
                      </span>
                      <span
                        style={{
                          fontSize: "11px",
                          color: portal === "hospital" ? "#059669" : "#64748b",
                          fontWeight: 600,
                        }}
                      >
                        {portal === "hospital"
                          ? kycVerified
                            ? t("Verified Hospital")
                            : kycPending
                            ? t("KYC Under Review")
                            : t("Hospital Account")
                          : t("Patient Account")}
                      </span>
                    </Link>
                  )}
                  <div className="header-user-wrapper">
                    <div className="header-user-thumb">
                      <Link href={profileHref}>
                        <img src={avatarUrl} alt={displayName || "client"} />
                      </Link>
                    </div>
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

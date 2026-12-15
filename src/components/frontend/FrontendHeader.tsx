"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { AVAILABLE_LOCALES, type LocaleCode } from "@/lib/i18n-shared";
import { appendRedirectParam } from "@/lib/redirect";
import { PortalDropdown } from "@/components/common/PortalDropdown";

interface HeaderNotif {
  id: string;
  subject: string;
  message: string;
  target_id?: string | null;
  href?: string;
  date_label?: string;
  time_label?: string;
  relative_time?: string;
  read_at: string | null;
  created_at: string;
}

export function FrontendHeader({
  headerConfig,
}: {
  headerConfig: Record<string, unknown>;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    walletBalance,
    unreadNotifications,
    locale,
    theme,
    branding,
    toggleTheme,
    setLocale,
    t,
    formatCurrency,
    refreshAuth,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [notifications, setNotifications] = useState<HeaderNotif[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [loginHref, setLoginHref] = useState(() =>
    appendRedirectParam("/login", pathname || "/")
  );

  const notifBtnRef = useRef<HTMLButtonElement>(null);
  const langBtnRef = useRef<HTMLButtonElement>(null);
  const userBtnRef = useRef<HTMLButtonElement>(null);

  const isPatient = Boolean(user && (user.roles.includes("user") || user.user_type === "user"));
  const isStaff = Boolean(user && !isPatient);

  // Track scroll position for sticky navbar elevation
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const syncLoginHref = useCallback(() => {
    if (typeof window === "undefined") return;
    const fullNow = `${window.location.pathname}${window.location.search}`;
    setLoginHref(appendRedirectParam("/login", fullNow));
  }, []);

  // Close menus on route change and keep login redirect URL synced with current page
  useEffect(() => {
    setMobileOpen(false);
    setLangOpen(false);
    setNotifOpen(false);
    setUserMenuOpen(false);
    syncLoginHref();
  }, [pathname, syncLoginHref]);

  // Close mobile drawer on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const navigateAndClose = (href: string) => {
    setUserMenuOpen(false);
    setNotifOpen(false);
    setLangOpen(false);
    setMobileOpen(false);
    router.push(href);
  };

  const fetchNotifs = useCallback(async () => {
    setLoadingNotifs(true);
    try {
      const res = await fetch("/api/frontend/patient?section=notifications", { cache: "no-store" });
      const d = await res.json();
      if (d.status && Array.isArray(d.data)) {
        setNotifications(d.data.slice(0, 6));
      }
    } catch {
      // ignore
    } finally {
      setLoadingNotifs(false);
    }
  }, []);

  useEffect(() => {
    const onUpdate = () => {
      if (notifOpen) fetchNotifs();
    };
    window.addEventListener("medics:notifications-updated", onUpdate);
    return () => window.removeEventListener("medics:notifications-updated", onUpdate);
  }, [notifOpen, fetchNotifs]);

  const openNotifMenu = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    setLangOpen(false);
    setUserMenuOpen(false);
    if (next) {
      await fetchNotifs();
    }
  };

  const handleMarkAllNotifsRead = async () => {
    await fetch("/api/frontend/patient", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_notifications_read" }),
    });
    setNotifications((prev) => prev.map((x) => ({ ...x, read_at: new Date().toISOString() })));
    await refreshAuth();
    window.dispatchEvent(new Event("medics:notifications-updated"));
  };

  const handleOpenNotif = async (n: HeaderNotif) => {
    if (!n.read_at) {
      await fetch("/api/frontend/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_notification_read", id: n.id }),
      });
      await refreshAuth();
      window.dispatchEvent(new Event("medics:notifications-updated"));
    }
    navigateAndClose(n.href || "/user-notifications");
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setMobileOpen(false);
    router.push(`/search?query=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      await refreshAuth();
      setLogoutModalOpen(false);
      toast.success("Logged out successfully.");
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  // Honor saved PHP/CMS drag-and-drop nav key order when customized, defaulting to Laravel horizontal-nav order
  const navSpecs: Record<string, { label: string; href: string; enabled: boolean }> = {
    appointments: {
      label: t("frontend.my_appointments", "My Appointments"),
      href: "/appointment-list",
      enabled: isPatient && Number(headerConfig.appointments ?? 1) === 1,
    },
    categories: {
      label: t("frontend.categories", "Category"),
      href: "/categories",
      enabled: Number(headerConfig.categories ?? 1) === 1,
    },
    services: {
      label: t("frontend.services", "Services"),
      href: "/services",
      enabled: Number(headerConfig.services ?? 1) === 1,
    },
    clinics: {
      label: t("frontend.clinics", "Clinics"),
      href: "/clinics",
      enabled: Number(headerConfig.clinics ?? 1) === 1,
    },
    doctors: {
      label: t("frontend.doctors", "Doctors"),
      href: "/doctors",
      enabled: Number(headerConfig.doctors ?? 1) === 1,
    },
    incidence: {
      label: t("messages.incidence", "Incidence"),
      href: "/incidence",
      enabled: isPatient && Number(headerConfig.incidence ?? 1) === 1,
    },
  };
  const defaultOrder = ["appointments", "categories", "services", "clinics", "doctors", "incidence"];
  const configKeys = Object.keys(headerConfig).filter((k) => k in navSpecs);
  const orderedKeys = configKeys.length > 0
    ? [...configKeys, ...defaultOrder.filter((k) => !configKeys.includes(k))]
    : defaultOrder;
  const navItems: Array<{ label: string; href: string; enabled: boolean }> = [
    { label: t("frontend.home", "Home"), href: "/", enabled: true },
    ...orderedKeys.map((k) => navSpecs[k]),
  ];

  const headerEnabled =
    Number(headerConfig._status ?? headerConfig.header_setting ?? 1) === 1 &&
    Number(headerConfig.header_setting ?? headerConfig._status ?? 1) === 1;

  return (
    <>
      <header
        className={`header-center-home header-default header-sticky header-one kivi-frontend-header${
          scrolled ? " kivi-header-scrolled" : ""
        }`}
      >
        <nav className="nav navbar navbar-expand-xl iq-navbar header-hover-menu py-xl-0">
          <div className="container-fluid navbar-inner">
            <div className="d-flex align-items-center justify-content-between w-100 landing-header gap-2">
              {/* Left: Mobile Drawer Trigger + MedicsOnline Logo */}
              <div className="d-flex gap-2 gap-md-3 gap-xl-0 align-items-center flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(true);
                    setUserMenuOpen(false);
                    setNotifOpen(false);
                    setLangOpen(false);
                  }}
                  className="d-xl-none btn btn-primary rounded-pill toggle-rounded-btn d-inline-flex align-items-center justify-content-center"
                  style={{ width: 36, height: 36, padding: 0 }}
                  aria-label="Open navigation menu"
                >
                  <i className="ph ph-list font-size-18" />
                </button>
                <Link className="navbar-brand text-primary m-0 p-0 d-flex align-items-center" href="/">
                  <img
                    src={theme === "dark" ? branding.dark_logo : branding.logo}
                    height={38}
                    className="kivi-brand-logo"
                    alt={branding.app_name}
                  />
                </Link>
              </div>

              {/* Center: Exact Laravel Horizontal Nav (Desktop inline, Mobile Slide-In Drawer) */}
              {headerEnabled && (
                <>
                  {mobileOpen && (
                    <div
                      className="d-xl-none"
                      onClick={() => setMobileOpen(false)}
                      style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(15, 23, 42, 0.5)",
                        zIndex: 1180,
                      }}
                    />
                  )}
                  <nav
                    id="navbar_main"
                    className={`mobile-offcanvas nav navbar navbar-expand-xl hover-nav horizontal-nav py-xl-0 ${
                      mobileOpen ? "show kivi-mobile-nav-open" : ""
                    }`}
                  >
                    <div className="container-fluid p-lg-0 flex-column flex-xl-row align-items-stretch align-items-xl-center">
                      <div className="offcanvas-header px-0 pb-3 mb-3 border-bottom d-flex d-xl-none justify-content-between align-items-center w-100">
                        <Link className="navbar-brand m-0 p-0" href="/" onClick={() => setMobileOpen(false)}>
                          <img
                            src={theme === "dark" ? branding.dark_logo : branding.logo}
                            height={34}
                            alt={branding.app_name}
                          />
                        </Link>
                        <button
                          type="button"
                          className="btn-close"
                          onClick={() => setMobileOpen(false)}
                          aria-label="Close navigation menu"
                        />
                      </div>

                      {/* Mobile Search Box inside Drawer */}
                      {headerEnabled && Number(headerConfig.enable_search ?? 1) === 1 && (
                        <form onSubmit={handleSearch} className="d-xl-none mb-3 w-100">
                          <div className="input-group">
                            <input
                              type="text"
                              className="form-control"
                              placeholder={`${t("messages.search", "Search")} doctors, clinics...`}
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            <button type="submit" className="btn btn-primary">
                              <i className="ph ph-magnifying-glass" />
                            </button>
                          </div>
                        </form>
                      )}

                      <ul className="navbar-nav iq-nav-menu list-unstyled w-100" id="header-menu">
                        {navItems
                          .filter((i) => i.enabled)
                          .map((item) => {
                            const active =
                              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

                            return (
                              <li key={item.href} className="nav-item">
                                <Link
                                  href={item.href}
                                  onClick={() => setMobileOpen(false)}
                                  className={`nav-link ${active ? "active" : ""}`}
                                >
                                  <span className="item-name">{item.label}</span>
                                </Link>
                              </li>
                            );
                          })}
                        {isStaff && (
                          <li className="nav-item d-xl-none mt-2 pt-2 border-top">
                            <Link
                              href="/dashboard"
                              onClick={() => setMobileOpen(false)}
                              className="nav-link fw-semibold text-primary"
                            >
                              <span className="item-name">
                                <i className="ph ph-squares-four me-2" />
                                Staff Dashboard
                              </span>
                            </Link>
                          </li>
                        )}
                      </ul>
                    </div>
                  </nav>
                </>
              )}

              {/* Right Toolbar (Search, Theme, Notifications, Language, User Profile / Login) */}
              <div className="right-panel flex-shrink-0">
                <div className="d-flex align-items-center justify-content-end gap-2 gap-md-3">
                  {headerEnabled && Number(headerConfig.enable_search ?? 1) === 1 && (
                    <form onSubmit={handleSearch} className="d-none d-lg-block header-search">
                      <div className="form-group input-group mb-0">
                        <button type="submit" className="btn btn-link bg-body search-submit" aria-label="Search">
                          <i className="ph ph-magnifying-glass" />
                        </button>
                        <input
                          type="text"
                          className="form-control border-0 bg-body"
                          placeholder={`${t("messages.search", "Search")}...`}
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                        />
                      </div>
                    </form>
                  )}

                  <ul className="navbar-nav flex-row align-items-center mb-0 ps-0 gap-2">
                    {/* Theme Toggle */}
                    {headerEnabled && Number(headerConfig.enable_darknight_mode ?? 1) === 1 && (
                      <li className="nav-item theme-scheme-switch">
                        <button
                          type="button"
                          onClick={toggleTheme}
                          className="nav-link btn btn-link d-flex align-items-center justify-content-center change-mode p-1"
                          style={{ width: 34, height: 34 }}
                          title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
                          aria-label="Toggle Light/Dark Mode"
                        >
                          {theme === "dark" ? (
                            <i className="ph ph-sun font-size-20" />
                          ) : (
                            <i className="ph ph-moon font-size-20" />
                          )}
                        </button>
                      </li>
                    )}

                    {/* Patient Notification Bell Popover */}
                    {isPatient && (
                      <li className="nav-item header-notification position-relative">
                        <button
                          ref={notifBtnRef}
                          type="button"
                          onClick={openNotifMenu}
                          className="nav-link btn btn-link btn-action position-relative p-1 d-flex align-items-center justify-content-center"
                          style={{ width: 34, height: 34 }}
                          aria-label="Notifications"
                          aria-expanded={notifOpen}
                        >
                          <i className="ph ph-bell font-size-20" />
                          {unreadNotifications > 0 && (
                            <span className="notification-alert">
                              {unreadNotifications > 99 ? "99+" : unreadNotifications}
                            </span>
                          )}
                        </button>
                        <PortalDropdown
                          open={notifOpen}
                          onClose={() => setNotifOpen(false)}
                          anchorRef={notifBtnRef}
                          width={370}
                          className="p-0 overflow-hidden"
                        >
                          <div className="d-flex justify-content-between align-items-center p-3 border-bottom">
                            <h6 className="mb-0 fw-semibold font-size-14">
                              Notifications ({unreadNotifications})
                            </h6>
                            {unreadNotifications > 0 && (
                              <button
                                type="button"
                                onClick={handleMarkAllNotifsRead}
                                className="btn btn-link p-0 small text-secondary fw-bold text-decoration-none"
                              >
                                Mark all as read
                              </button>
                            )}
                          </div>
                          {loadingNotifs && notifications.length === 0 ? (
                            <div className="text-center py-4">
                              <div className="spinner-border spinner-border-sm text-primary" />
                            </div>
                          ) : notifications.length === 0 ? (
                            <p className="text-muted small text-center py-4 mb-0">No notifications yet.</p>
                          ) : (
                            <ul className="list-unstyled m-0 d-flex flex-column" style={{ maxHeight: 330, overflowY: "auto" }}>
                              {notifications.map((n) => (
                                <li
                                  key={n.id}
                                  onClick={() => handleOpenNotif(n)}
                                  className={`p-3 border-bottom cursor-pointer ${
                                    !n.read_at ? "notify-list-bg" : ""
                                  }`}
                                >
                                  <div className="d-flex align-items-start gap-2">
                                    <span className="kivi-menu-icon flex-shrink-0" style={{ width: 34, height: 34, fontSize: 15 }}>
                                      <i className="ph ph-bell-ringing" />
                                    </span>
                                    <div className="min-w-0 flex-grow-1">
                                      <div className="d-flex justify-content-between align-items-center gap-2 mb-1">
                                        <span className={`font-size-14 text-truncate ${!n.read_at ? "fw-bold notify-unread-title" : "fw-medium notify-read-title"}`}>
                                          {n.subject}
                                        </span>
                                        <div className="d-flex align-items-center gap-1 flex-shrink-0">
                                          {n.target_id && (
                                            <span className="font-size-12 text-primary fw-semibold">
                                              #{n.target_id}
                                            </span>
                                          )}
                                          {!n.read_at && (
                                            <span className="badge rounded-pill bg-primary" style={{ fontSize: 10 }}>New</span>
                                          )}
                                        </div>
                                      </div>
                                      <div className={`text-truncate-2 ${!n.read_at ? "notify-unread-body" : "notify-read-body"}`} style={{ fontSize: 12 }}>
                                        {n.message}
                                      </div>
                                      {(n.date_label || n.created_at) && (
                                        <div className="d-flex justify-content-between text-muted mt-1" style={{ fontSize: 11 }}>
                                          <span>{n.date_label || new Date(n.created_at).toLocaleDateString()}</span>
                                          <span>{n.time_label || new Date(n.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="p-2 px-3 border-top d-flex justify-content-end">
                            <button
                              type="button"
                              onClick={() => navigateAndClose("/user-notifications")}
                              className="btn btn-sm btn-primary"
                            >
                              View All
                            </button>
                          </div>
                        </PortalDropdown>
                      </li>
                    )}

                    {/* Language Switcher */}
                    {headerEnabled && Number(headerConfig.enable_language ?? 1) === 1 && (
                      <li className="nav-item dropdown-language-wrapper position-relative">
                        <button
                          ref={langBtnRef}
                          type="button"
                          onClick={() => {
                            setLangOpen((o) => !o);
                            setNotifOpen(false);
                            setUserMenuOpen(false);
                          }}
                          className="btn bg-body text-body gap-1 gap-md-2 px-2 px-md-3 dropdown-toggle d-flex align-items-center border"
                          style={{ height: 36 }}
                          aria-expanded={langOpen}
                        >
                          <img
                            src={`/flags/${locale}.png`}
                            alt={locale}
                            width={18}
                            height={13}
                            className="img-fluid"
                          />
                          <span className="d-none d-sm-inline fw-semibold">{locale.toUpperCase()}</span>
                        </button>
                        <PortalDropdown
                          open={langOpen}
                          onClose={() => setLangOpen(false)}
                          anchorRef={langBtnRef}
                          width={210}
                          className="p-2"
                        >
                          {(Object.keys(AVAILABLE_LOCALES) as LocaleCode[]).map((loc) => (
                            <button
                              key={loc}
                              type="button"
                              className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-3 py-2 rounded"
                              onClick={() => {
                                setLangOpen(false);
                                setLocale(loc);
                              }}
                            >
                              <img src={AVAILABLE_LOCALES[loc].flag} alt={loc} width={20} />
                              <span className="small fw-medium">{AVAILABLE_LOCALES[loc].title}</span>
                              {loc === locale && (
                                <span className="ms-auto text-primary">
                                  <i className="ph-fill ph-check-fat" />
                                </span>
                              )}
                            </button>
                          ))}
                        </PortalDropdown>
                      </li>
                    )}

                    {/* Logged-in User Profile Menu (Portaled, Viewport-Clamped, 100% Tappable) */}
                    {user ? (
                      <li className="nav-item flex-shrink-0 dropdown-user-wrapper position-relative d-flex align-items-center gap-2">
                        {isStaff && (
                          <Link href="/dashboard" className="btn btn-primary btn-sm px-3 d-none d-sm-inline-flex align-items-center">
                            Dashboard
                          </Link>
                        )}
                        <button
                          ref={userBtnRef}
                          type="button"
                          className="nav-link dropdown-user btn btn-link p-0 d-flex align-items-center"
                          onClick={() => {
                            setUserMenuOpen((o) => !o);
                            setLangOpen(false);
                            setNotifOpen(false);
                          }}
                          aria-label="Open user menu"
                          aria-expanded={userMenuOpen}
                        >
                          <img
                            src={user.profile_image || "/img/avatar/avatar.webp"}
                            className="img-fluid user-image rounded-circle border"
                            style={{ width: 38, height: 38, objectFit: "cover" }}
                            alt={user.full_name}
                          />
                        </button>

                        <PortalDropdown
                          open={userMenuOpen}
                          onClose={() => setUserMenuOpen(false)}
                          anchorRef={userBtnRef}
                          width={340}
                          className="p-3"
                        >
                          <div className="p-2 pb-3 d-flex justify-content-between align-items-center gap-3 mb-2 border-bottom">
                            <div className="d-inline-flex align-items-center gap-3 min-w-0">
                              <img
                                src={user.profile_image || "/img/avatar/avatar.webp"}
                                className="rounded-circle flex-shrink-0 border"
                                style={{ width: 46, height: 46, objectFit: "cover" }}
                                alt={user.full_name}
                              />
                              <div className="min-w-0">
                                <h6 className="mb-1 text-truncate fw-semibold">{user.full_name}</h6>
                                <span className="font-size-13 text-muted d-block text-truncate">{user.email}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => navigateAndClose(isStaff ? "/app/my-profile" : "/edit-profile")}
                              className="btn btn-sm btn-light flex-shrink-0"
                              title="Edit Profile"
                            >
                              <i className="ph ph-pencil" />
                            </button>
                          </div>

                          {isStaff ? (
                            <ul className="d-flex flex-column gap-1 list-unstyled m-0 p-0">
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/dashboard")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded"
                                >
                                  <span className="kivi-menu-icon"><i className="ph ph-squares-four" /></span>
                                  <span>
                                    <span className="d-block fw-semibold font-size-14">My Dashboard</span>
                                    <small className="text-muted">Open staff portal</small>
                                  </span>
                                </button>
                              </li>
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/app/appointments")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded"
                                >
                                  <span className="kivi-menu-icon"><i className="ph ph-calendar-check" /></span>
                                  <span>
                                    <span className="d-block fw-semibold font-size-14">Appointments</span>
                                    <small className="text-muted">Manage clinic bookings</small>
                                  </span>
                                </button>
                              </li>
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/app/my-profile")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded"
                                >
                                  <span className="kivi-menu-icon"><i className="ph ph-user" /></span>
                                  <span>
                                    <span className="d-block fw-semibold font-size-14">My Profile</span>
                                    <small className="text-muted">Update account details</small>
                                  </span>
                                </button>
                              </li>
                              <li className="pt-2 mt-1 border-top">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUserMenuOpen(false);
                                    setLogoutModalOpen(true);
                                  }}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded text-danger"
                                >
                                  <span className="kivi-menu-icon text-danger"><i className="ph ph-sign-out" /></span>
                                  <span className="fw-semibold font-size-14 text-danger">{t("frontend.logout", "Logout")}</span>
                                </button>
                              </li>
                            </ul>
                          ) : (
                            <ul className="d-flex flex-column gap-1 list-unstyled m-0 p-0">
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/patient-dashboard")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded"
                                >
                                  <span className="kivi-menu-icon"><i className="ph ph-squares-four" /></span>
                                  <span>
                                    <span className="d-block fw-semibold font-size-14">My Dashboard</span>
                                    <small className="text-muted">Overview &amp; quick links</small>
                                  </span>
                                </button>
                              </li>
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/wallet-history")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center justify-content-between gap-2 px-2 py-2 rounded"
                                >
                                  <span className="d-flex align-items-center gap-3">
                                    <span className="kivi-menu-icon"><i className="ph ph-wallet" /></span>
                                    <span className="fw-semibold font-size-14">{t("frontend.wallet_balance", "Wallet Balance")}</span>
                                  </span>
                                  <b className="text-success font-size-14">{formatCurrency(walletBalance)}</b>
                                </button>
                              </li>
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/appointment-list")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded"
                                >
                                  <span className="kivi-menu-icon"><i className="ph ph-calendar-check" /></span>
                                  <span>
                                    <span className="d-block fw-semibold font-size-14">{t("frontend.my_appointments", "My Appointments")}</span>
                                    <small className="text-muted">View &amp; manage bookings</small>
                                  </span>
                                </button>
                              </li>
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/manage-profile")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded"
                                >
                                  <span className="kivi-menu-icon"><i className="ph ph-users-three" /></span>
                                  <span>
                                    <span className="d-block fw-semibold font-size-14">{t("frontend.other_patient", "Other Patients")}</span>
                                    <small className="text-muted">Manage family members</small>
                                  </span>
                                </button>
                              </li>
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/encounter-list")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded"
                                >
                                  <span className="kivi-menu-icon"><i className="ph ph-speedometer" /></span>
                                  <span>
                                    <span className="d-block fw-semibold font-size-14">{t("frontend.encounter", "Encounters")}</span>
                                    <small className="text-muted">Clinical history &amp; reports</small>
                                  </span>
                                </button>
                              </li>
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/medicine-list")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded"
                                >
                                  <span className="kivi-menu-icon"><i className="ph ph-pill" /></span>
                                  <span>
                                    <span className="d-block fw-semibold font-size-14">My Prescriptions</span>
                                    <small className="text-muted">Prescribed medicines</small>
                                  </span>
                                </button>
                              </li>
                              <li>
                                <button
                                  type="button"
                                  onClick={() => navigateAndClose("/account-setting")}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded"
                                >
                                  <span className="kivi-menu-icon"><i className="ph ph-lock" /></span>
                                  <span>
                                    <span className="d-block fw-semibold font-size-14">{t("frontend.setting", "Account Settings")}</span>
                                    <small className="text-muted">Change password &amp; security</small>
                                  </span>
                                </button>
                              </li>
                              <li className="pt-2 mt-1 border-top">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUserMenuOpen(false);
                                    setLogoutModalOpen(true);
                                  }}
                                  className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-3 px-2 py-2 rounded text-danger"
                                >
                                  <span className="kivi-menu-icon text-danger"><i className="ph ph-sign-out" /></span>
                                  <span className="fw-semibold font-size-14 text-danger">{t("frontend.logout", "Logout")}</span>
                                </button>
                              </li>
                            </ul>
                          )}
                        </PortalDropdown>
                      </li>
                    ) : (
                      <li className="nav-item">
                        <Link
                          href={loginHref}
                          onMouseEnter={syncLoginHref}
                          onFocus={syncLoginHref}
                          className="btn btn-secondary login-btn px-3 px-md-4"
                        >
                          {t("frontend.login", "Login")}
                        </Link>
                      </li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </nav>
      </header>

      {/* Logout Confirmation Modal (Exact KiviCare header.blade.php SVG & classes) */}
      {logoutModalOpen && (
        <>
          <div className="react-modal-backdrop" style={{ zIndex: 2040 }} onClick={() => setLogoutModalOpen(false)} />
          <div className="modal fade show d-block" style={{ zIndex: 2050 }} tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered modal-md">
              <div className="modal-content section-bg">
                <div className="modal-body modal-body-inner text-center p-4 p-md-5 position-relative">
                  <button
                    type="button"
                    className="btn-close position-absolute top-0 end-0 m-3"
                    onClick={() => setLogoutModalOpen(false)}
                    aria-label="Close"
                  />
                  <svg width="78" height="78" viewBox="0 0 87 86" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path
                      d="M40.8125 72.5625C40.8125 73.2753 40.5294 73.9588 40.0253 74.4629C39.5213 74.9669 38.8378 75.25 38.125 75.25H16.625C15.9122 75.25 15.2287 74.9669 14.7247 74.4629C14.2206 73.9588 13.9375 73.2753 13.9375 72.5625V13.4375C13.9375 12.7247 14.2206 12.0412 14.7247 11.5372C15.2287 11.0331 15.9122 10.75 16.625 10.75H38.125C38.8378 10.75 39.5213 11.0331 40.0253 11.5372C40.5294 12.0412 40.8125 12.7247 40.8125 13.4375C40.8125 14.1503 40.5294 14.8338 40.0253 15.3378C39.5213 15.8419 38.8378 16.125 38.125 16.125H19.3125V69.875H38.125C38.8378 69.875 39.5213 70.1581 40.0253 70.6621C40.5294 71.1662 40.8125 71.8497 40.8125 72.5625ZM77.6514 41.0986L64.2139 27.6611C63.838 27.2848 63.359 27.0285 62.8374 26.9246C62.3158 26.8208 61.7751 26.874 61.2838 27.0776C60.7924 27.2812 60.3725 27.626 60.0773 28.0683C59.782 28.5106 59.6246 29.0307 59.625 29.5625V40.3125H38.125C37.4122 40.3125 36.7287 40.5956 36.2247 41.0997C35.7206 41.6037 35.4375 42.2872 35.4375 43C35.4375 43.7128 35.7206 44.3963 36.2247 44.9004C36.7287 45.4044 37.4122 45.6875 38.125 45.6875H59.625V56.4375C59.6246 56.9693 59.782 57.4894 60.0773 57.9317C60.3725 58.374 60.7924 58.7188 61.2838 58.9224C61.7751 59.126 62.3158 59.1792 62.8374 59.0754C63.359 58.9715 63.838 58.7152 64.2139 58.3389L77.6514 44.9014C77.9013 44.6518 78.0995 44.3554 78.2348 44.0292C78.37 43.7029 78.4396 43.3532 78.4396 43C78.4396 42.6468 78.37 42.2971 78.2348 41.9708C78.0995 41.6446 77.9013 41.3482 77.6514 41.0986Z"
                      fill="#5670CC"
                    />
                  </svg>
                  <h6 className="font-size-18 mt-4 mb-2">Are you sure you want to log out?</h6>
                  <p className="mb-0 font-size-14 text-muted">
                    You can always log back in anytime to access your account and continue where you left off.
                  </p>
                  <div className="d-flex align-items-center justify-content-center gap-3 mt-4">
                    <button
                      type="button"
                      className="btn btn-secondary px-4"
                      onClick={() => setLogoutModalOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn-light px-4"
                      disabled={loggingOut}
                      onClick={handleLogout}
                    >
                      {loggingOut ? "Logging out..." : "Logout"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { AVAILABLE_LOCALES, type LocaleCode } from "@/lib/i18n";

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
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isPatient = Boolean(user && (user.roles.includes("user") || user.user_type === "user"));
  const isStaff = Boolean(user && !isPatient);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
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

  const navItems: Array<{ label: string; href: string; enabled: boolean }> = [
    { label: t("frontend.home", "Home"), href: "/", enabled: true },
    { label: t("frontend.categories", "Category"), href: "/categories", enabled: Number(headerConfig.categories ?? 1) === 1 },
    { label: t("frontend.services", "Services"), href: "/services", enabled: Number(headerConfig.services ?? 1) === 1 },
    { label: t("frontend.clinics", "Clinics"), href: "/clinics", enabled: Number(headerConfig.clinics ?? 1) === 1 },
    { label: t("frontend.doctors", "Doctors"), href: "/doctors", enabled: Number(headerConfig.doctors ?? 1) === 1 },
    {
      label: t("frontend.appointments", "Appointments"),
      href: "/appointment-list",
      enabled: isPatient && Number(headerConfig.appointments ?? 1) === 1,
    },
    {
      label: t("messages.incidence", "Incidence"),
      href: "/incidence",
      enabled: isPatient && Number(headerConfig.incidence ?? 1) === 1,
    },
  ];

  return (
    <>
      <header className="header-center-home header-default header-sticky header-one">
        <nav className="nav navbar navbar-expand-xl navbar-light iq-navbar header-hover-menu py-xl-0">
          <div className="container-fluid navbar-inner">
            <div className="d-flex align-items-center justify-content-between w-100 landing-header">
              <div className="d-flex gap-3 gap-xl-0 align-items-center">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="d-xl-none btn btn-primary rounded-pill toggle-rounded-btn"
                  aria-label="Open menu"
                >
                  <i className="ph ph-arrow-right" />
                </button>
                <Link className="navbar-brand text-primary" href="/">
                  <img
                    src={theme === "dark" ? branding.dark_logo : branding.logo}
                    height={40}
                    alt={branding.app_name}
                  />
                </Link>
              </div>

              {/* Horizontal Nav (Exact KiviCare horizontal-nav) */}
              {Number(headerConfig.header_setting ?? 1) === 1 && (
                <nav
                  id="navbar_main"
                  className={`mobile-offcanvas nav navbar navbar-expand-xl hover-nav horizontal-nav ${
                    mobileOpen ? "show" : ""
                  }`}
                >
                  <div className="container-fluid p-lg-0">
                    <div className="offcanvas-header px-0 d-xl-none">
                      <Link className="navbar-brand" href="/">
                        <img src={branding.logo} height={36} alt={branding.app_name} />
                      </Link>
                      <button
                        type="button"
                        className="btn-close"
                        onClick={() => setMobileOpen(false)}
                        aria-label="Close"
                      />
                    </div>
                    <ul className="navbar-nav iq-nav-menu list-unstyled" id="header-menu">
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
                    </ul>
                  </div>
                </nav>
              )}

              <div className="right-panel">
                <div className="d-flex align-items-center justify-content-end gap-md-3 gap-2">
                  {Number(headerConfig.enable_search ?? 1) === 1 && (
                    <form onSubmit={handleSearch} className="d-none d-lg-block header-search">
                      <div className="form-group input-group mb-0">
                        <button type="submit" className="btn btn-link bg-body search-submit">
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
                    {Number(headerConfig.enable_darknight_mode ?? 1) === 1 && (
                      <li className="nav-item theme-scheme-switch">
                        <button
                          type="button"
                          onClick={toggleTheme}
                          className="nav-link btn btn-link d-flex align-items-center change-mode p-1"
                          title="Toggle Light/Dark Mode"
                        >
                          {theme === "dark" ? (
                            <i className="ph ph-sun font-size-20" />
                          ) : (
                            <i className="ph ph-moon font-size-20" />
                          )}
                        </button>
                      </li>
                    )}

                    {isPatient && (
                      <li className="nav-item header-notification">
                        <Link href="/user-notifications" className="nav-link btn-action position-relative">
                          <i className="ph ph-bell font-size-20" />
                          {unreadNotifications > 0 && (
                            <span className="notification-alert">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>
                          )}
                        </Link>
                      </li>
                    )}

                    {Number(headerConfig.enable_language ?? 1) === 1 && (
                      <li className="nav-item dropdown dropdown-language-wrapper position-relative">
                        <button
                          type="button"
                          onClick={() => {
                            setLangOpen((o) => !o);
                            setUserMenuOpen(false);
                          }}
                          className="btn bg-body text-body gap-2 px-md-3 px-2 dropdown-toggle d-flex align-items-center"
                        >
                          <img
                            src={`/flags/${locale}.png`}
                            alt={locale}
                            width={20}
                            height={14}
                            className="img-fluid"
                          />
                          <span>{locale.toUpperCase()}</span>
                        </button>
                        {langOpen && (
                          <div className="dropdown-menu dropdown-menu-end dropdown-menu-language show mt-1">
                            {(Object.keys(AVAILABLE_LOCALES) as LocaleCode[]).map((loc) => (
                              <button
                                key={loc}
                                type="button"
                                className="dropdown-item"
                                onClick={() => {
                                  setLangOpen(false);
                                  setLocale(loc);
                                }}
                              >
                                <span className="d-flex align-items-center gap-3">
                                  <img src={AVAILABLE_LOCALES[loc].flag} alt={loc} width={20} />
                                  <span>{AVAILABLE_LOCALES[loc].title}</span>
                                  {loc === locale && (
                                    <span className="ms-auto text-primary">
                                      <i className="ph-fill ph-check-fat" />
                                    </span>
                                  )}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    )}

                    {isPatient && user ? (
                      <li className="nav-item flex-shrink-0 dropdown dropdown-user-wrapper position-relative">
                        <button
                          type="button"
                          className="nav-link dropdown-user btn btn-link p-0"
                          onClick={() => {
                            setUserMenuOpen((o) => !o);
                            setLangOpen(false);
                          }}
                        >
                          <img
                            src={user.profile_image || "/img/avatar/avatar.webp"}
                            className="img-fluid user-image rounded-circle"
                            alt={user.full_name}
                          />
                        </button>
                        {userMenuOpen && (
                          <div className="dropdown-menu dropdown-menu-end dropdown-user-menu shadow show">
                            <div className="p-3 d-flex justify-content-between align-items-center gap-3 rounded mb-3 pb-3 border-bottom">
                              <div className="d-inline-flex align-items-center gap-3">
                                <img
                                  src={user.profile_image || "/img/avatar/avatar.webp"}
                                  className="img-fluid dropdown-user-menu-image rounded-circle"
                                  alt={user.full_name}
                                />
                                <div>
                                  <h6 className="mb-1">{user.full_name}</h6>
                                  <span className="font-size-14 text-muted">{user.email}</span>
                                </div>
                              </div>
                              <Link
                                href="/edit-profile"
                                onClick={() => setUserMenuOpen(false)}
                                className="link-body-emphasis"
                              >
                                <i className="ph ph-pencil" />
                              </Link>
                            </div>
                            <ul className="d-flex flex-column gap-3 list-inline m-0 p-0">
                              <li className="user-fields">
                                <Link
                                  href="/wallet-history"
                                  onClick={() => setUserMenuOpen(false)}
                                  className="link-body-emphasis font-size-14 d-flex align-items-center justify-content-between"
                                >
                                  <span className="d-flex align-items-center gap-3">
                                    <span className="user-droup-down-img"><i className="ph ph-wallet" /></span>
                                    <h6 className="fw-semibold m-0">{t("frontend.wallet_balance", "Wallet Balance")}</h6>
                                  </span>
                                  <b className="text-success">{formatCurrency(walletBalance)}</b>
                                </Link>
                              </li>
                              <li className="user-fields">
                                <Link
                                  href="/manage-profile"
                                  onClick={() => setUserMenuOpen(false)}
                                  className="link-body-emphasis font-size-14 d-flex align-items-center gap-3"
                                >
                                  <span className="user-droup-down-img"><i className="ph ph-users-three" /></span>
                                  <span>
                                    <h6 className="fw-semibold m-0">{t("frontend.other_patient", "Other Patients")}</h6>
                                    <small className="text-muted">Manage family members</small>
                                  </span>
                                </Link>
                              </li>
                              <li className="user-fields">
                                <Link
                                  href="/appointment-list"
                                  onClick={() => setUserMenuOpen(false)}
                                  className="link-body-emphasis font-size-14 d-flex align-items-center gap-3"
                                >
                                  <span className="user-droup-down-img"><i className="ph ph-calendar-check" /></span>
                                  <span>
                                    <h6 className="fw-semibold m-0">{t("frontend.my_appointments", "My Appointments")}</h6>
                                    <small className="text-muted">View all appointments</small>
                                  </span>
                                </Link>
                              </li>
                              <li className="user-fields">
                                <Link
                                  href="/encounter-list"
                                  onClick={() => setUserMenuOpen(false)}
                                  className="link-body-emphasis font-size-14 d-flex align-items-center gap-3"
                                >
                                  <span className="user-droup-down-img"><i className="ph ph-speedometer" /></span>
                                  <span>
                                    <h6 className="fw-semibold m-0">{t("frontend.encounter", "Encounters")}</h6>
                                    <small className="text-muted">Clinical history &amp; reports</small>
                                  </span>
                                </Link>
                              </li>
                              <li className="user-fields">
                                <Link
                                  href="/medicine-list"
                                  onClick={() => setUserMenuOpen(false)}
                                  className="link-body-emphasis font-size-14 d-flex align-items-center gap-3"
                                >
                                  <span className="user-droup-down-img"><i className="ph ph-pill" /></span>
                                  <span>
                                    <h6 className="fw-semibold m-0">My Prescriptions</h6>
                                    <small className="text-muted">Prescribed medicines</small>
                                  </span>
                                </Link>
                              </li>
                              <li className="user-fields">
                                <Link
                                  href="/account-setting"
                                  onClick={() => setUserMenuOpen(false)}
                                  className="link-body-emphasis font-size-14 d-flex align-items-center gap-3"
                                >
                                  <span className="user-droup-down-img"><i className="ph ph-lock" /></span>
                                  <span>
                                    <h6 className="fw-semibold m-0">{t("frontend.setting", "Account Settings")}</h6>
                                    <small className="text-muted">Change password &amp; security</small>
                                  </span>
                                </Link>
                              </li>
                              <li className="user-fields">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUserMenuOpen(false);
                                    setLogoutModalOpen(true);
                                  }}
                                  className="btn btn-link p-0 link-body-emphasis font-size-14 d-flex align-items-center gap-3 text-decoration-none"
                                >
                                  <span className="user-droup-down-img"><i className="ph ph-sign-out" /></span>
                                  <h6 className="fw-semibold mb-0">{t("frontend.logout", "Logout")}</h6>
                                </button>
                              </li>
                            </ul>
                          </div>
                        )}
                      </li>
                    ) : isStaff ? (
                      <li className="nav-item">
                        <Link href="/home" className="btn btn-primary">
                          Dashboard
                        </Link>
                      </li>
                    ) : (
                      <li className="nav-item">
                        <Link href="/login" className="btn btn-secondary login-btn">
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

      {/* Logout Confirmation Modal (Exact KiviCare SVG + styling) */}
      {logoutModalOpen && (
        <>
          <div className="react-modal-backdrop" onClick={() => setLogoutModalOpen(false)} />
          <div className="modal fade show d-block" tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered modal-md">
              <div className="modal-content section-bg">
                <div className="modal-body modal-body-inner text-center p-4">
                  <div className="d-flex justify-content-end">
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setLogoutModalOpen(false)}
                    />
                  </div>
                  <i className="ph ph-sign-out text-primary" style={{ fontSize: 64 }} />
                  <h6 className="font-size-18 mt-3">Are you sure you want to log out?</h6>
                  <p className="mb-0 font-size-14 text-muted">
                    You can always log back in anytime to access your account and continue where you left off.
                  </p>
                  <div className="d-flex align-items-center justify-content-center gap-3 mt-4">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setLogoutModalOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn-light"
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

"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import type { AuthSessionUser } from "@/lib/auth";
import { AVAILABLE_LOCALES, type LocaleCode } from "@/lib/i18n-shared";
import {
  canAccessBackendPath,
  getPrimaryBackendRole,
  getRoleDashboardPath,
} from "@/lib/role-access";
import { GlobalBookingOffcanvas } from "./GlobalBookingOffcanvas";
import { PortalDropdown } from "@/components/common/PortalDropdown";

interface NavChild {
  title: string;
  href: string;
  icon: string;
  show: boolean;
}

interface NavGroup {
  section?: string;
  title?: string;
  href?: string;
  icon?: string;
  show: boolean;
  blurred?: boolean;
  children?: NavChild[];
}

export function BackendShell({
  children,
  initialForbidden = false,
  initialPath = "",
  initialUser = null,
}: {
  children: React.ReactNode;
  initialForbidden?: boolean;
  initialPath?: string;
  initialUser?: AuthSessionUser | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user: ctxUser,
    unreadNotifications,
    locale,
    theme,
    branding,
    flags,
    customization,
    toggleTheme,
    setLocale,
    hasRole,
    hasPermission,
    refreshAuth,
    hydrateUser,
  } = useApp();
  const user = ctxUser ?? initialUser;

  useEffect(() => {
    if (initialUser && !ctxUser) {
      hydrateUser(initialUser);
    }
  }, [initialUser, ctxUser, hydrateUser]);

  const [sidebarMini, setSidebarMini] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    bed: pathname.includes("/bed-"),
    encounter: pathname.includes("/encounter") || pathname.includes("/problems") || pathname.includes("/observation"),
    doctor: pathname.includes("/doctor"),
    location: pathname.includes("/city") || pathname.includes("/state") || pathname.includes("/country"),
    notifications: pathname.includes("/notification"),
    logs: pathname.includes("/backups"),
  });
  const [showGlobalBooking, setShowGlobalBooking] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [notifItems, setNotifItems] = useState<Array<{
    id: string;
    subject: string;
    message: string;
    target_id?: string | null;
    href: string;
    user_name: string;
    user_avatar?: string;
    date_label?: string;
    time_label?: string;
    relative_time?: string;
    read_at: string | null;
    created_at: string;
  }>>([]);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const notifBtnRef = useRef<HTMLButtonElement>(null);
  const langBtnRef = useRef<HTMLButtonElement>(null);
  const profileBtnRef = useRef<HTMLButtonElement>(null);

  const fetchBackendNotifs = useCallback(async () => {
    setLoadingNotifs(true);
    try {
      const res = await fetch("/api/backend/notifications?limit=5", { cache: "no-store" });
      const d = await res.json();
      if (d.status && Array.isArray(d.data)) {
        setNotifItems(d.data.slice(0, 5));
      }
    } catch {
      // ignore
    } finally {
      setLoadingNotifs(false);
    }
  }, []);

  const openBackendNotifMenu = async () => {
    const next = !showNotifMenu;
    setShowNotifMenu(next);
    setShowLangMenu(false);
    setShowProfileMenu(false);
    if (next) {
      await fetchBackendNotifs();
    }
  };

  const markAllBackendNotifsRead = async () => {
    await fetch("/api/backend/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_all_read" }),
    });
    setNotifItems((prev) => prev.map((x) => ({ ...x, read_at: new Date().toISOString() })));
    await refreshAuth();
    window.dispatchEvent(new Event("medics:notifications-updated"));
  };

  const handleOpenBackendNotif = async (n: { id: string; href: string; read_at: string | null }) => {
    if (!n.read_at) {
      await fetch("/api/backend/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_read", id: n.id }),
      });
      await refreshAuth();
      window.dispatchEvent(new Event("medics:notifications-updated"));
    }
    setShowNotifMenu(false);
    router.push(n.href || "/app/notifications");
  };

  const primaryRole = getPrimaryBackendRole(user);
  const isAdmin = primaryRole === "admin" || primaryRole === "demo_admin";
  const isStrictAdmin = primaryRole === "admin";
  const isVendor = primaryRole === "vendor";
  const isDoctor = primaryRole === "doctor";
  const isReceptionist = primaryRole === "receptionist";
  const isPharma = primaryRole === "pharma";

  const dashboardHref = user ? getRoleDashboardPath(user) : "/app";
  const currentPath = pathname || initialPath || "/app";
  const clientDenied = Boolean(
    initialForbidden ||
      (user &&
        !canAccessBackendPath(user, currentPath, {
          multiVendorEnabled: flags.multiVendor,
          pharmaActive: flags.pharmaActive,
        }))
  );

  useEffect(() => {
    document.documentElement.classList.add("theme-fs-md");
    return () => {
      document.documentElement.classList.remove("theme-fs-md");
    };
  }, []);

  useEffect(() => {
    if (!user || !clientDenied) return;
    const isDashPath = [
      "/app",
      "/app/dashboard",
      "/app/vendor-dashboard",
      "/app/doctor-dashboard",
      "/app/receptionist-dashboard",
      "/app/pharma-dashboard",
    ].includes(currentPath);
    if (isDashPath && dashboardHref !== currentPath) {
      router.replace(dashboardHref);
    }
  }, [user, clientDenied, currentPath, dashboardHref, router]);

  const toggleGroup = (key: string) => {
    setOpenMenus((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    await refreshAuth();
    toast.success("Logged out.");
    router.push("/admin/login");
  };

  // Exact GenerateMenus.php Spatie RBAC Sidebar Hierarchy
  const menuItems: Array<NavGroup & { key: string }> = [
    { key: "sec_main", section: "MAIN", show: true },
    { key: "dashboard", title: "Dashboard", href: dashboardHref, icon: "ph ph-squares-four", show: true },
    {
      key: "appointments",
      title: "Appointments",
      href: "/app/appointments",
      icon: "ph ph-sliders-horizontal",
      show: hasPermission("view_clinic_appointment_list"),
    },
    {
      key: "bed",
      title: "Bed Management",
      icon: "ph ph-bed",
      show: !isPharma && hasPermission(["view_bed_master", "view_bed_type", "view_allocations"]),
      children: [
        { title: "Bed Allocation", href: "/app/bed-allocation", icon: "ph ph-bed", show: hasPermission("view_allocations") },
        { title: "All Beds", href: "/app/bed-master", icon: "ph ph-bed", show: hasPermission("view_bed_master") },
        { title: "Bed Type", href: "/app/bed-type", icon: "ph ph-squares-four", show: isAdmin && hasPermission("view_bed_type") },
        { title: "Bed Status", href: "/app/bed-status", icon: "ph ph-calendar-check", show: hasPermission(["view_bed_master", "view_allocations"]) },
      ],
    },
    {
      key: "encounter",
      title: "Encounter",
      icon: "ph ph-clock-counter-clockwise",
      show: !isPharma && hasPermission(["view_encounter", "view_encounter_template"]),
      children: [
        { title: "Encounter List", href: "/app/encounter", icon: "ph ph-list-bullets", show: hasPermission("view_encounter") },
        { title: "Encounter Template", href: "/app/encounter-template", icon: "ph ph-layout", show: isAdmin && hasPermission("view_encounter_template") },
        { title: "Problems", href: "/app/problems", icon: "ph ph-warning-diamond", show: isAdmin && hasPermission("view_constant") },
        { title: "Observations", href: "/app/observation", icon: "ph ph-eye", show: isAdmin && hasPermission("view_constant") },
      ],
    },

    // CLINIC CENTER
    {
      key: "sec_clinic",
      section: "CLINIC CENTER",
      show:
        !isPharma &&
        hasPermission(["view_clinics_center", "view_clinics_category", "view_clinics_service", "view_doctors", "view_doctors_session", "view_specialization", "view_reviews"]),
    },
    {
      key: "clinics",
      title: "Clinics",
      href: "/app/clinics",
      icon: "ph ph-hospital",
      show: !isReceptionist && !isPharma && hasPermission("view_clinics_center"),
    },
    {
      key: "categories",
      title: "Categories",
      href: "/app/category",
      icon: "ph ph-list-bullets",
      show: isAdmin && hasPermission("view_clinics_category"),
    },
    {
      key: "services",
      title: "Services",
      href: "/app/services",
      icon: "ph ph-first-aid-kit",
      show: !isPharma && hasPermission("view_clinics_service"),
    },
    {
      key: "doctor",
      title: "Doctor",
      icon: "ph ph-stethoscope",
      show: !isDoctor && !isPharma && hasPermission(["view_doctors", "view_doctors_session"]),
      children: [
        { title: "Doctors", href: "/app/doctor", icon: "ph ph-stethoscope", show: hasPermission("view_doctors") },
        { title: "Doctor Sessions", href: "/app/doctor-session", icon: "ph ph-clock", show: hasPermission("view_doctors_session") },
      ],
    },
    {
      key: "doc_session_self",
      title: "My Sessions",
      href: "/app/doctor-session",
      icon: "ph ph-clock",
      show: isDoctor && hasPermission("view_doctors_session"),
    },
    {
      key: "specializations",
      title: "Specializations",
      href: "/app/specializations",
      icon: "ph ph-calendar-heart",
      show: isAdmin && hasPermission("view_specialization"),
    },
    {
      key: "reviews",
      title: "Reviews",
      href: "/app/doctors-review",
      icon: "ph ph-star",
      show: (isAdmin || isVendor || isDoctor) && hasPermission("view_reviews"),
    },

    // USERS
    {
      key: "sec_user",
      section: "USER",
      show: !isPharma && hasPermission(["view_customer", "view_clinic_receptionist_list", "view_vendor_list"]),
    },
    {
      key: "customers",
      title: "Patients",
      href: "/app/customers",
      icon: "ph ph-users",
      show: !isPharma && hasPermission("view_customer"),
    },
    {
      key: "receptionist",
      title: "Receptionists",
      href: "/app/receptionist",
      icon: "ph ph-user-circle-gear",
      show: (isAdmin || isVendor) && hasPermission("view_clinic_receptionist_list"),
    },
    {
      key: "multivendors",
      title: "Clinic Admins",
      href: "/app/multivendors",
      icon: "ph ph-user-square",
      show: flags.multiVendor && isAdmin && hasPermission("view_vendor_list"),
    },

    // PHARMA ADDON
    {
      key: "sec_pharma",
      section: "PHARMA",
      show:
        (isAdmin || isVendor || isPharma) &&
        hasPermission(["view_pharma", "view_prescription", "view_medicine", "view_expired_medicine", "view_purchased_order", "view_suppliers"]),
    },
    {
      key: "pharma_users",
      title: "Pharma Staff",
      href: "/app/pharma",
      icon: "ph ph-asclepius",
      show: (isAdmin || isVendor) && hasPermission("view_pharma"),
      blurred: !flags.pharmaActive,
    },
    {
      key: "prescriptions",
      title: "Prescriptions",
      href: "/app/prescription",
      icon: "ph ph-notepad",
      show: (isAdmin || isVendor || isPharma) && flags.pharmaActive && hasPermission("view_prescription"),
    },
    {
      key: "pharma_billing",
      title: "Pharma Billing",
      href: "/app/pharma/billing-records",
      icon: "ph ph-receipt",
      show: (isAdmin || isVendor) && flags.pharmaActive && hasPermission(["view_pharma_billing_record", "view_prescription"]),
    },
    {
      key: "medicines",
      title: "All Medicines",
      href: "/app/medicine",
      icon: "ph ph-pill",
      show: (isAdmin || isVendor || isPharma) && hasPermission("view_medicine"),
      blurred: !flags.pharmaActive,
    },
    {
      key: "expired_meds",
      title: "Expired Medicines",
      href: "/app/expired-medicine",
      icon: "ph ph-clock-countdown",
      show: (isAdmin || isVendor || isPharma) && hasPermission("view_expired_medicine"),
      blurred: !flags.pharmaActive,
    },
    {
      key: "order_medicine",
      title: "Purchase Orders",
      href: "/app/order-medicine",
      icon: "ph ph-shopping-cart",
      show: (isAdmin || isVendor || isPharma) && hasPermission("view_purchased_order"),
      blurred: !flags.pharmaActive,
    },
    {
      key: "suppliers",
      title: "Suppliers",
      href: "/app/suppliers",
      icon: "ph ph-handshake",
      show: (isAdmin || isVendor || isPharma) && hasPermission("view_suppliers"),
      blurred: !flags.pharmaActive,
    },
    {
      key: "supplier_type",
      title: "Supplier Types",
      href: "/app/supplier-type",
      icon: "ph ph-tag",
      show: isAdmin && hasPermission("view_suppliers"),
      blurred: !flags.pharmaActive,
    },
    {
      key: "med_cat",
      title: "Medicine Category",
      href: "/app/medicine-category",
      icon: "ph ph-list-bullets",
      show: isAdmin && hasPermission("view_medicine"),
      blurred: !flags.pharmaActive,
    },
    {
      key: "med_form",
      title: "Medicine Form",
      href: "/app/medicine-form",
      icon: "ph ph-syringe",
      show: isAdmin && hasPermission("view_medicine"),
      blurred: !flags.pharmaActive,
    },
    {
      key: "manufacturers",
      title: "Manufacturers",
      href: "/app/manufacturers",
      icon: "ph ph-factory",
      show: isAdmin && hasPermission("view_medicine"),
      blurred: !flags.pharmaActive,
    },

    // FINANCE
    {
      key: "sec_finance",
      section: "FINANCE",
      show:
        isAdmin ||
        hasPermission([
          "view_tax",
          "view_billing_record",
          "view_pharma_billing_record",
          "view_doctor_earning",
          "view_doctor_payouts",
          "view_pharma_payout",
          "view_vendor_earning",
          "view_vendor_payouts",
        ]),
    },
    {
      key: "commissions",
      title: "Commissions",
      href: "/app/commissions",
      icon: "ph ph-sliders-horizontal",
      show: isAdmin,
    },
    {
      key: "tax",
      title: "Taxes",
      href: "/app/tax",
      icon: "ph ph-percent",
      show: isAdmin && hasPermission("view_tax"),
    },
    {
      key: "billing",
      title: "Billing Records",
      href: isPharma ? "/app/pharma/billing-records" : "/app/billing-record",
      icon: "ph ph-invoice",
      show: hasPermission(isPharma ? "view_pharma_billing_record" : "view_billing_record"),
    },
    {
      key: "doctor_earnings",
      title: isDoctor ? "My Earnings" : "Doctor Earnings",
      href: "/app/earnings",
      icon: "ph ph-currency-dollar",
      show: (isAdmin || isVendor || isDoctor) && hasPermission(["view_doctor_earning", "view_doctor_payouts"]),
    },
    {
      key: "pharma_earnings",
      title: isPharma ? "My Pharma Earnings" : "Pharma Earnings",
      href: "/app/earning",
      icon: "ph ph-credit-card",
      show: (isAdmin || isVendor || isPharma) && flags.pharmaActive && hasPermission("view_pharma_payout"),
    },
    {
      key: "vendor_earnings",
      title: isVendor ? "My Hospital Earnings" : "Vendor Earnings",
      href: "/app/vendor-earnings",
      icon: "ph ph-user-circle-check",
      show: (isAdmin || isVendor) && flags.multiVendor && hasPermission(["view_vendor_earning", "view_vendor_payouts"]),
    },

    // REPORTS
    {
      key: "sec_reports",
      section: "REPORTS",
      show: (isAdmin || isVendor || isPharma) && hasPermission(["view_vendor_payouts", "view_doctor_payouts", "view_pharma_payout", "view_request_service"]),
    },
    {
      key: "rev_breakdown",
      title: "Revenue Breakdown",
      href: "/app/commission-revenue",
      icon: "ph ph-percent",
      show: isVendor || isAdmin,
    },
    {
      key: "appt_overview",
      title: "Appointment Overview",
      href: "/app/appointment-overview",
      icon: "ph ph-file-magnifying-glass",
      show: isAdmin || isVendor,
    },
    {
      key: "clinic_overview",
      title: "Clinic Overview",
      href: "/app/clinic-overview",
      icon: "ph ph-map-pin-plus",
      show: isAdmin || isVendor,
    },
    {
      key: "req_service",
      title: "Request Service",
      href: "/app/requestservices",
      icon: "ph ph-share",
      show: flags.multiVendor && (isAdmin || isVendor) && hasPermission("view_request_service"),
    },
    {
      key: "doc_payout",
      title: "Doctor Payout",
      href: "/app/doctor-payout-report",
      icon: "ph ph-hand-coins",
      show: (isAdmin || isVendor) && hasPermission("view_doctor_payouts"),
    },
    {
      key: "pharma_payout",
      title: "Pharma Payout",
      href: "/app/payout/pharma-payout-report",
      icon: "ph ph-currency-circle-dollar",
      show: (isAdmin || isVendor || isPharma) && flags.pharmaActive && hasPermission("view_pharma_payout"),
    },
    {
      key: "vendor_payout",
      title: "Vendor Payout",
      href: "/app/vendor-payout-report",
      icon: "ph ph-currency-dollar-simple",
      show: isAdmin && flags.multiVendor && hasPermission("view_vendor_payouts"),
    },

    // ACCOUNT (for non-Super-Admin roles: Notifications + My Profile without System Settings)
    { key: "sec_account", section: "ACCOUNT", show: !isAdmin },
    {
      key: "staff_notifications",
      title: "Notifications",
      href: "/app/notifications",
      icon: "ph ph-bell",
      show: !isAdmin,
    },
    {
      key: "staff_profile",
      title: "My Profile",
      href: "/app/my-profile",
      icon: "ph ph-user-circle",
      show: !isAdmin,
    },

    // SYSTEM (Strictly Super Admin Only)
    { key: "sec_system", section: "SYSTEM", show: isAdmin },
    {
      key: "sys_svc",
      title: "System Services",
      href: "/app/system-service",
      icon: "ph ph-airplay",
      show: isAdmin && flags.multiVendor && hasPermission("view_system_service"),
    },
    { key: "plugins", title: "Plugins", href: "/app/plugins", icon: "ph ph-puzzle-piece", show: isAdmin },
    { key: "incidence", title: "Incidence Reports", href: "/app/incidence", icon: "ph ph-warning-circle", show: isAdmin },
    {
      key: "settings",
      title: "Settings",
      href: "/app/settings",
      icon: "ph ph-gear-six",
      show: isAdmin,
    },
    { key: "blog", title: "Blogs", href: "/app/blog", icon: "ph ph-pencil-simple", show: isAdmin },
    {
      key: "location",
      title: "Locations",
      icon: "ph ph-map-pin-line",
      show: isAdmin,
      children: [
        { title: "Cities", href: "/app/city", icon: "ph ph-city", show: isAdmin },
        { title: "States", href: "/app/state", icon: "ph ph-map-trifold", show: isAdmin },
        { title: "Countries", href: "/app/country", icon: "ph ph-globe-hemisphere-east", show: isAdmin },
      ],
    },
    { key: "pages", title: "Pages", href: "/app/pages", icon: "ph ph-note", show: isAdmin },
    { key: "mobile_app", title: "Mobile App", href: "/app/settings/mobile-app", icon: "ph ph-device-mobile", show: isAdmin },
    { key: "app_banners", title: "App Banners", href: "/app/app-banners", icon: "ph ph-exam", show: isAdmin },
    { key: "custom_forms", title: "Custom Forms", href: "/app/settings/customform", icon: "ph ph-table", show: isAdmin },
    {
      key: "notifications",
      title: "Notifications",
      icon: "ph ph-bell",
      show: isAdmin,
      children: [
        { title: "Notification List", href: "/app/notifications", icon: "ph ph-list-bullets", show: isAdmin },
        { title: "Templates", href: "/app/notification-templates", icon: "ph ph-layout", show: isAdmin },
      ],
    },
    {
      key: "frontend_setting",
      title: "Frontend Setting",
      href: "/app/frontend-setting",
      icon: "ph ph-layout",
      show: isAdmin,
    },
    { key: "faqs", title: "FAQs", href: "/app/faqs", icon: "ph ph-question", show: isAdmin },
    {
      key: "logs",
      title: "Backups & Logs",
      icon: "ph ph-database",
      show: isAdmin,
      children: [
        { title: "DB Backups", href: "/app/backups", icon: "ph ph-cloud-arrow-down", show: isAdmin },
        { title: "Activity Logs", href: "/app/backups/logs", icon: "ph ph-clock-clockwise", show: isAdmin },
      ],
    },
    {
      key: "access_control",
      title: "Access Control",
      href: "/app/permission-role",
      icon: "ph ph-shield-check",
      show: isStrictAdmin,
    },
  ];

  const isHoverMode = customization.sidebar_type.includes("sidebar-hover");
  const isBoxedMode = customization.sidebar_type.includes("sidebar-boxed");
  const effectiveSidebarMini =
    sidebarMini || customization.sidebar_type.includes("sidebar-mini") || isHoverMode;
  const sidebarHidden = customization.sidebar_show === "sidebar-none";
  const navbarHidden = customization.navbar_show.includes("iq-navbar-none");
  const darkSidebarSurface =
    theme === "dark" ||
    customization.sidebar_color === "sidebar-dark" ||
    customization.sidebar_color === "sidebar-color";
  const navStyle = customization.header_navbar || "navs-default";
  const sidebarExtraClasses = [
    customization.sidebar_color || "sidebar-white",
    customization.sidebar_menu_style || "sidebar-default navs-rounded-all",
    ...(customization.sidebar_type || []).filter((c) => c !== "sidebar-mini"),
    sidebarHidden ? "sidebar-none d-none" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`backend-wrapper ${effectiveSidebarMini ? "sidebar-mini" : ""} ${customization.card_style || ""}`}>
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebar && (
        <div
          className="d-xl-none react-offcanvas-backdrop"
          style={{ zIndex: 1025 }}
          onClick={() => setMobileSidebar(false)}
        />
      )}

      {/* Hope UI Left Sidebar */}
      <aside
        data-toggle="main-sidebar"
        className={`sidebar sidebar-base ${sidebarExtraClasses} kivi-backend-sidebar ${
          effectiveSidebarMini ? "sidebar-mini" : ""
        } ${mobileSidebar ? "sidebar-open" : ""}`}
      >
        <div className="sidebar-header d-flex align-items-center border-bottom justify-content-between px-3 py-3">
          <Link
            href={dashboardHref}
            className="navbar-brand d-flex align-items-center justify-content-center m-0 p-0"
            title={branding.app_name}
          >
            <img
              className="kivi-logo-mini"
              src={darkSidebarSurface ? branding.dark_mini_logo : branding.mini_logo}
              width={32}
              height={32}
              style={{ width: 32, height: 32, objectFit: "contain" }}
              alt={branding.app_name}
            />
            <img
              className="kivi-logo-full"
              src={darkSidebarSurface ? branding.dark_logo : branding.logo}
              height={34}
              style={{ height: 34, width: "auto", objectFit: "contain" }}
              alt={branding.app_name}
            />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarMini((m) => !m)}
            className="kivi-sidebar-toggle-btn btn btn-sm btn-primary rounded-circle p-0 d-none d-xl-flex align-items-center justify-content-center shadow-sm"
            title={sidebarMini ? "Expand Sidebar" : "Collapse Sidebar"}
            aria-label={sidebarMini ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            <i className={`ph ${sidebarMini ? "ph-arrow-right" : "ph-arrow-left"}`} />
          </button>
          <button
            type="button"
            onClick={() => setMobileSidebar(false)}
            className="btn btn-sm btn-light d-xl-none"
            aria-label="Close Sidebar"
          >
            <i className="ph ph-x" />
          </button>
        </div>

        <div className={`sidebar-body pt-2 pb-5 ${effectiveSidebarMini ? "px-1" : "px-2"}`}>
          <ul className="navbar-nav iq-main-menu list-unstyled" id="sidebar-menu">
            {menuItems
              .filter((m) => m.show)
              .map((item) => {
                if (item.section) {
                  return (
                    <li key={item.key} className="nav-item static-item mt-3 mb-1 px-3">
                      <span
                        className="default-icon text-uppercase text-muted fw-bold"
                        style={{ fontSize: 11, letterSpacing: "0.06em" }}
                      >
                        {item.section}
                      </span>
                      <hr className="mini-icon my-1 opacity-25" />
                    </li>
                  );
                }

                if (item.children) {
                  const isOpen = Boolean(openMenus[item.key]);
                  const visibleChildren = item.children.filter((c) => c.show);
                  if (visibleChildren.length === 0) return null;
                  const groupHasActive = visibleChildren.some(
                    (ch) => pathname === ch.href || pathname.startsWith(`${ch.href}/`)
                  );
                  return (
                    <li key={item.key} className={`nav-item mb-1 ${groupHasActive ? "active" : ""}`}>
                      <button
                        type="button"
                        title={item.title}
                        aria-expanded={isOpen}
                        onClick={() => {
                          if (sidebarMini && !isHoverMode) {
                            setSidebarMini(false);
                            setOpenMenus((prev) => ({ ...prev, [item.key]: true }));
                          } else {
                            toggleGroup(item.key);
                          }
                        }}
                        className={`nav-link w-100 d-flex align-items-center justify-content-between px-3 py-2 border-0 text-start ${
                          groupHasActive ? "active fw-semibold" : ""
                        }`}
                      >
                        <i className={`${item.icon} fs-5 kivi-nav-icon flex-shrink-0`} />
                        <span className="item-name ms-2 me-auto">{item.title}</span>
                        <i className={`ph ${isOpen ? "ph-caret-down" : "ph-caret-right"} small kivi-nav-icon kivi-nav-caret`} />
                      </button>
                      {isOpen && (
                        <ul className="sub-nav list-unstyled ps-4 mt-1">
                          {visibleChildren.map((ch) => {
                            const active = pathname === ch.href || pathname.startsWith(`${ch.href}/`);
                            return (
                              <li key={ch.href} className={`nav-item mb-1 ${active ? "active" : ""}`}>
                                <Link
                                  href={ch.href}
                                  onClick={() => setMobileSidebar(false)}
                                  className={`nav-link d-flex align-items-center gap-2 px-3 py-1 ${
                                    active ? "active" : ""
                                  }`}
                                >
                                  <i className={`${ch.icon} kivi-nav-icon flex-shrink-0`} />
                                  <span className="item-name small">{ch.title}</span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                }

                const active =
                  item.href === "/app"
                    ? pathname === "/app" || pathname === "/app/dashboard"
                    : Boolean(item.href && (pathname === item.href || pathname.startsWith(`${item.href}/`)));

                return (
                  <li key={item.key} className={`nav-item mb-1 ${active ? "active" : ""} ${item.blurred ? "blurred-menu" : ""}`}>
                    <Link
                      href={item.href || "#"}
                      onClick={() => setMobileSidebar(false)}
                      title={item.blurred ? "Pharma plugin deactivated" : item.title}
                      className={`nav-link d-flex align-items-center gap-2 px-3 py-2 ${
                        active ? "active" : ""
                      }`}
                    >
                      <i className={`${item.icon} fs-5 kivi-nav-icon flex-shrink-0`} />
                      <span className="item-name">{item.title}</span>
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={`main-content kivi-backend-main ${effectiveSidebarMini ? "is-mini" : ""} ${
          isBoxedMode && !sidebarHidden ? "has-boxed-sidebar" : ""
        }`}
        style={sidebarHidden ? { marginLeft: 0 } : undefined}
      >
        {/* Top Hope UI Navbar */}
        {!navbarHidden ? (
        <nav
          className={`nav navbar navbar-expand-lg iq-navbar kivi-backend-navbar ${navStyle} ${
            navStyle === "navs-sticky" ? "sticky-top menu-sticky" : ""
          } border-bottom px-3 px-md-4 py-2`}
        >
          <div className="container-fluid p-0 d-flex align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileSidebar(true)}
                className="btn btn-sm btn-primary d-xl-none"
              >
                <i className="ph ph-list" />
              </button>

              {/* Horizontal Quick Links (GenerateHorizontalMenus.php parity) */}
              <div className="d-none d-lg-flex align-items-center gap-2">
                <Link href={dashboardHref} className={`btn btn-sm ${pathname === dashboardHref ? "btn-primary" : "btn-light"}`}>
                  <i className="ph ph-squares-four me-1" /> Dashboard
                </Link>
                {!isReceptionist && !isPharma && (
                  <Link href="/app/clinics" className={`btn btn-sm ${pathname.startsWith("/app/clinics") ? "btn-primary" : "btn-light"}`}>
                    <i className="ph ph-hospital me-1" /> Clinics
                  </Link>
                )}
                {!isPharma && hasPermission("view_clinic_appointment_list") && (
                  <Link href="/app/appointments" className={`btn btn-sm ${pathname.startsWith("/app/appointments") ? "btn-primary" : "btn-light"}`}>
                    <i className="ph ph-sliders-horizontal me-1" /> Appointments
                  </Link>
                )}
                {!isPharma && hasPermission("view_encounter") && (
                  <Link href="/app/encounter" className={`btn btn-sm ${pathname.startsWith("/app/encounter") ? "btn-primary" : "btn-light"}`}>
                    <i className="ph ph-clock-counter-clockwise me-1" /> Encounters
                  </Link>
                )}
                {isPharma && flags.pharmaActive && (
                  <>
                    <Link href="/app/prescription" className={`btn btn-sm ${pathname.startsWith("/app/prescription") ? "btn-primary" : "btn-light"}`}>
                      <i className="ph ph-notepad me-1" /> Prescriptions
                    </Link>
                    <Link href="/app/medicine" className={`btn btn-sm ${pathname.startsWith("/app/medicine") ? "btn-primary" : "btn-light"}`}>
                      <i className="ph ph-pill me-1" /> Medicines
                    </Link>
                  </>
                )}
              </div>
            </div>

            <div className="d-flex align-items-center gap-2">
              {!isPharma && (
                <button
                  type="button"
                  onClick={() => setShowGlobalBooking(true)}
                  className="btn btn-sm btn-secondary d-flex align-items-center gap-1"
                >
                  <i className="ph ph-plus-circle" />
                  <span className="d-none d-sm-inline">Appointment</span>
                </button>
              )}

              <Link href="/" target="_blank" className="btn btn-sm btn-light" title="View Public Site">
                <i className="ph ph-globe" />
              </Link>

              <button type="button" onClick={toggleTheme} className="btn btn-sm btn-light" title="Toggle Theme">
                <i className={`ph ${theme === "dark" ? "ph-sun" : "ph-moon"}`} />
              </button>

              {/* Admin Notification Bell Dropdown matching PHP backend/includes/header.blade.php */}
              <div className="position-relative">
                <button
                  ref={notifBtnRef}
                  type="button"
                  onClick={openBackendNotifMenu}
                  className="btn btn-sm btn-primary btn-icon rounded-pill position-relative d-flex align-items-center justify-content-center"
                  style={{ width: 34, height: 34 }}
                  title="Notifications"
                  aria-label="Admin Notifications"
                  aria-expanded={showNotifMenu}
                >
                  <i className="ph ph-bell" />
                  {unreadNotifications > 0 && (
                    <span
                      className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-secondary"
                      style={{ fontSize: 10 }}
                    >
                      {unreadNotifications > 99 ? "99+" : unreadNotifications}
                    </span>
                  )}
                </button>
                <PortalDropdown
                  open={showNotifMenu}
                  onClose={() => setShowNotifMenu(false)}
                  anchorRef={notifBtnRef}
                  width={360}
                  className="p-0 overflow-hidden"
                >
                  <div className="d-flex justify-content-between align-items-center p-3 border-bottom">
                    <h6 className="mb-0 fw-semibold font-size-14">
                      All Notifications ({unreadNotifications})
                    </h6>
                    {unreadNotifications > 0 && (
                      <button
                        type="button"
                        onClick={markAllBackendNotifsRead}
                        className="btn btn-link p-0 small text-primary fw-semibold text-decoration-none"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>
                  {loadingNotifs && notifItems.length === 0 ? (
                    <div className="text-center py-4">
                      <div className="spinner-border spinner-border-sm text-primary" />
                    </div>
                  ) : notifItems.length === 0 ? (
                    <p className="text-muted small text-center py-4 mb-0">No notifications yet.</p>
                  ) : (
                    <div className="d-flex flex-column" style={{ maxHeight: 330, overflowY: "auto" }}>
                      {notifItems.map((n) => {
                        const isUnread = !n.read_at;
                        return (
                          <div
                            key={n.id}
                            onClick={() => handleOpenBackendNotif(n)}
                            className={`p-3 border-bottom cursor-pointer ${isUnread ? "notify-list-bg" : ""}`}
                          >
                            <div className="d-flex justify-content-between align-items-center mb-1 gap-2">
                              <h6 className={`mb-0 font-size-14 text-truncate ${isUnread ? "fw-bold notify-unread-title" : "fw-medium notify-read-title"}`}>
                                {n.subject}
                              </h6>
                              {n.target_id && (
                                <span className={`font-size-13 text-primary flex-shrink-0 ${isUnread ? "fw-bold" : "fw-normal"}`}>
                                  #{n.target_id}
                                </span>
                              )}
                            </div>
                            <div className="d-flex align-items-start gap-2">
                              <span
                                className="rounded-pill bg-primary-subtle text-primary d-inline-flex align-items-center justify-content-center flex-shrink-0 fw-bold"
                                style={{ width: 32, height: 32, fontSize: 13 }}
                              >
                                {(n.user_name || "U").charAt(0).toUpperCase()}
                              </span>
                              <div className="min-w-0 flex-grow-1">
                                <p className={`mb-1 font-size-13 ${isUnread ? "fw-semibold notify-unread-body" : "notify-read-body"}`}>
                                  {n.message}
                                </p>
                                <div className="d-flex justify-content-between font-size-11 text-muted">
                                  <span>{n.date_label || (n.created_at ? new Date(n.created_at).toLocaleDateString() : "")}</span>
                                  <span>{n.time_label || (n.created_at ? new Date(n.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "")}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="p-2 px-3 border-top d-flex align-items-center justify-content-between">
                    {unreadNotifications > 0 ? (
                      <button
                        type="button"
                        onClick={markAllBackendNotifsRead}
                        className="btn btn-link p-0 small text-primary fw-semibold text-decoration-none"
                      >
                        Mark all read
                      </button>
                    ) : (
                      <span className="small text-muted">All caught up</span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotifMenu(false);
                        router.push("/app/notifications");
                      }}
                      className="btn btn-sm btn-primary"
                    >
                      View All
                    </button>
                  </div>
                </PortalDropdown>
              </div>

              {/* Language Switcher */}
              <div className="position-relative">
                <button
                  ref={langBtnRef}
                  type="button"
                  className="btn btn-sm btn-light d-flex align-items-center gap-1"
                  onClick={() => {
                    setShowLangMenu((o) => !o);
                    setShowProfileMenu(false);
                    setShowNotifMenu(false);
                  }}
                >
                  <img src={`/flags/${locale}.png`} width={18} alt={locale} />
                  <span className="d-none d-md-inline">{locale.toUpperCase()}</span>
                </button>
                <PortalDropdown
                  open={showLangMenu}
                  onClose={() => setShowLangMenu(false)}
                  anchorRef={langBtnRef}
                  width={200}
                  className="p-2"
                >
                  {(Object.keys(AVAILABLE_LOCALES) as LocaleCode[]).map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-2 px-3 py-2 rounded"
                      onClick={() => {
                        setShowLangMenu(false);
                        setLocale(loc);
                      }}
                    >
                      <img src={AVAILABLE_LOCALES[loc].flag} width={18} alt={loc} />
                      <span className="small fw-medium">{AVAILABLE_LOCALES[loc].title}</span>
                    </button>
                  ))}
                </PortalDropdown>
              </div>

              {/* Profile Menu */}
              <div className="position-relative">
                <button
                  ref={profileBtnRef}
                  type="button"
                  className="btn btn-sm btn-light d-flex align-items-center gap-2"
                  onClick={() => {
                    setShowProfileMenu((o) => !o);
                    setShowLangMenu(false);
                    setShowNotifMenu(false);
                  }}
                >
                  <img
                    src={user?.profile_image || "/img/avatar/avatar.webp"}
                    width={28}
                    height={28}
                    className="rounded-circle object-fit-cover"
                    alt="User"
                  />
                  <div className="d-none d-md-block text-start lh-1">
                    <div className="small fw-semibold">{user?.full_name || "Staff"}</div>
                    <small className="text-muted text-capitalize" style={{ fontSize: 11 }}>
                      {user?.roles?.[0] || user?.user_type || ""}
                    </small>
                  </div>
                </button>
                <PortalDropdown
                  open={showProfileMenu}
                  onClose={() => setShowProfileMenu(false)}
                  anchorRef={profileBtnRef}
                  width={270}
                  className="p-2"
                >
                  <div className="bg-primary-subtle rounded p-2 mb-2 d-flex align-items-center gap-2">
                    <img
                      src={user?.profile_image || "/img/avatar/avatar.webp"}
                      width={36}
                      height={36}
                      className="rounded-circle object-fit-cover flex-shrink-0"
                      alt={user?.full_name || "Staff"}
                    />
                    <div className="min-w-0">
                      <div className="fw-semibold small text-primary text-truncate">{user?.full_name || "Staff"}</div>
                      <div className="text-muted text-truncate" style={{ fontSize: 11 }}>{user?.email || ""}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      router.push(dashboardHref);
                    }}
                    className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-2 px-3 py-2 rounded small fw-medium"
                  >
                    <i className="ph ph-squares-four" /> Dashboard
                  </button>
                  {!isPharma ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        router.push("/app/appointments");
                      }}
                      className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-2 px-3 py-2 rounded small fw-medium"
                    >
                      <i className="ph ph-calendar-check" /> Appointments
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        router.push("/app/prescription");
                      }}
                      className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-2 px-3 py-2 rounded small fw-medium"
                    >
                      <i className="ph ph-notepad" /> Prescriptions
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      router.push("/app/my-profile");
                    }}
                    className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-2 px-3 py-2 rounded small fw-medium"
                  >
                    <i className="ph ph-user" /> My Profile
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        router.push("/app/settings");
                      }}
                      className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-2 px-3 py-2 rounded small fw-medium"
                    >
                      <i className="ph ph-gear-six" /> Settings
                    </button>
                  )}
                  <div className="border-top my-1" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      handleLogout();
                    }}
                    className="kivi-portal-menu-item btn btn-link w-100 text-start text-decoration-none d-flex align-items-center gap-2 px-3 py-2 rounded small fw-semibold text-danger"
                  >
                    <i className="ph ph-sign-out" /> Logout
                  </button>
                </PortalDropdown>
              </div>
            </div>
          </div>
        </nav>
        ) : (
          !sidebarHidden && (
            <button
              type="button"
              onClick={() => setMobileSidebar(true)}
              className="btn btn-sm btn-primary position-fixed d-xl-none shadow"
              style={{ top: 12, left: 12, zIndex: 1055 }}
              aria-label="Open Sidebar"
            >
              <i className="ph ph-list" />
            </button>
          )
        )}

        <div className="container-fluid content-inner py-4 flex-grow-1" id="page_layout">
          {clientDenied ? (
            <div className="card border-0 shadow-sm p-5 text-center mx-auto my-5" style={{ maxWidth: 540 }}>
              <div className="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle bg-danger-subtle text-danger" style={{ width: 64, height: 64 }}>
                <i className="ph ph-shield-warning fs-1" />
              </div>
              <h4 className="fw-bold mb-2">403 — Access Restricted</h4>
              <p className="text-muted mb-4">
                Your current role (<strong className="text-capitalize">{primaryRole || "staff"}</strong>) does not have permission to access this administrative or restricted module.
              </p>
              <div>
                <Link href={dashboardHref} className="btn btn-primary px-4">
                  <i className="ph ph-arrow-left me-1" /> Return to My Dashboard
                </Link>
              </div>
            </div>
          ) : (
            children
          )}
        </div>

        <footer
          className={`footer border-top py-3 px-4 mt-auto ${
            customization.footer_style === "sticky"
              ? "sticky"
              : customization.footer_style === "glass"
              ? "glass"
              : ""
          }`}
        >
          <div className="d-flex justify-content-between align-items-center small text-muted">
            <span>© {new Date().getFullYear()} {branding.app_name}. All Rights Reserved.</span>
            <span>MedicsOnline Clinic Management System v1.9.1</span>
          </div>
        </footer>
      </div>

      {/* Global "+ Appointment" Slide-Over Booking Drawer */}
      <GlobalBookingOffcanvas
        open={showGlobalBooking}
        onClose={() => setShowGlobalBooking(false)}
      />
    </div>
  );
}

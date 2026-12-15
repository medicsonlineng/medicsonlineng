import React from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import {
  canAccessBackendPath,
  getRoleDashboardPath,
  isBackendStaff,
  isSuperAdminRole,
} from "@/lib/rbac";
import { getSettingsMap, isPluginActive } from "@/lib/settings";
import { BackendShell } from "@/components/backend/BackendShell";

const DASHBOARD_PATHS = [
  "/app",
  "/app/dashboard",
  "/app/vendor-dashboard",
  "/app/doctor-dashboard",
  "/app/receptionist-dashboard",
  "/app/pharma-dashboard",
];

export default async function BackendAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/admin/login");
  }
  if (!isBackendStaff(user)) {
    redirect("/");
  }

  const reqHeaders = await headers();
  const rawPathname = reqHeaders.get("x-pathname") || "/app";
  const pathname = rawPathname.split("?")[0].replace(/\/+$/, "") || "/app";

  const [settings, pharmaActive] = await Promise.all([
    getSettingsMap(),
    isPluginActive("pharma"),
  ]);
  const multiVendorEnabled =
    String(settings.view_clinic_admin ?? settings.multi_vendor ?? "1") !== "0";

  const roleHome = getRoleDashboardPath(user);
  const allowed = canAccessBackendPath(user, pathname, {
    multiVendorEnabled,
    pharmaActive,
  });

  if (!allowed) {
    const isDashboardTarget = DASHBOARD_PATHS.includes(pathname);
    if (isDashboardTarget || (!isSuperAdminRole(user) && (pathname === "/app" || pathname === "/app/dashboard"))) {
      redirect(roleHome);
    }
  }

  return (
    <>
      <link rel="stylesheet" href="/css/icon.min.css" />
      <link rel="stylesheet" href="/css/libs.min.css" />
      <link rel="stylesheet" href="/css/backend.css" />
      <link rel="stylesheet" href="/css/custom.css" />
      <link rel="stylesheet" href="/custom-css/dashboard.css" />
      <link rel="stylesheet" href="/css/customizer.css" />
      <BackendShell initialForbidden={!allowed} initialPath={pathname} initialUser={user}>
        {allowed ? children : null}
      </BackendShell>
    </>
  );
}

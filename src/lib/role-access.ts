export type BackendRole = "admin" | "demo_admin" | "vendor" | "doctor" | "receptionist" | "pharma";

export interface RoleAccessUser {
  id: number;
  user_type: string;
  roles: string[];
  permissions?: string[];
}

export interface RoleAccessFlags {
  multiVendorEnabled?: boolean;
  pharmaActive?: boolean;
}

export const BACKEND_ROLES: BackendRole[] = [
  "admin",
  "demo_admin",
  "vendor",
  "doctor",
  "receptionist",
  "pharma",
];

/**
 * Canonical PHP-parity role resolver matching BackendController & GenerateMenus.
 */
export function getPrimaryBackendRole(user: RoleAccessUser | null | undefined): BackendRole | null {
  if (!user) return null;
  const roleSet = new Set([...(user.roles || []), user.user_type].map((r) => String(r || "").toLowerCase()));
  if (roleSet.has("admin")) return "admin";
  if (roleSet.has("demo_admin")) return "demo_admin";
  if (roleSet.has("vendor")) return "vendor";
  if (roleSet.has("doctor")) return "doctor";
  if (roleSet.has("receptionist")) return "receptionist";
  if (roleSet.has("pharma")) return "pharma";
  return null;
}

export function isSuperAdminRole(user: RoleAccessUser | null | undefined): boolean {
  const role = getPrimaryBackendRole(user);
  return role === "admin" || role === "demo_admin";
}

export function isStrictAdminRole(user: RoleAccessUser | null | undefined): boolean {
  return getPrimaryBackendRole(user) === "admin";
}

export function getRoleDashboardPath(user: RoleAccessUser | null | undefined): string {
  const role = getPrimaryBackendRole(user);
  switch (role) {
    case "admin":
    case "demo_admin":
      return "/app";
    case "vendor":
      return "/app/vendor-dashboard";
    case "doctor":
      return "/app/doctor-dashboard";
    case "receptionist":
      return "/app/receptionist-dashboard";
    case "pharma":
      return "/app/pharma-dashboard";
    default:
      return "/";
  }
}

interface RoutePolicy {
  prefix: string;
  roles: BackendRole[];
  requiresMultiVendor?: boolean;
  requiresPharma?: boolean;
  permission?: string;
}

/**
 * Ordered most-specific-first route rules for all /app/* pages.
 * Super Admin (admin / demo_admin) owns all system settings, CMS, locations, global catalogs,
 * tax definitions, backups, notification templates, plugins, and role permissions.
 */
const ROUTE_POLICIES: RoutePolicy[] = [
  // Role dashboards
  { prefix: "/app/vendor-dashboard", roles: ["vendor"] },
  { prefix: "/app/doctor-dashboard", roles: ["doctor"] },
  { prefix: "/app/receptionist-dashboard", roles: ["receptionist"] },
  { prefix: "/app/pharma-dashboard", roles: ["pharma"], requiresPharma: true },
  { prefix: "/app/dashboard", roles: ["admin", "demo_admin"] },

  // System settings (Super Admin ONLY — strict admin required for payment-method / app-configuration unless permitted)
  { prefix: "/app/settings/payment-method", roles: ["admin", "demo_admin"], permission: "setting_payment_method" },
  { prefix: "/app/settings/app-configuration", roles: ["admin", "demo_admin"], permission: "setting_other_setting" },
  { prefix: "/app/bodychart-setting", roles: ["admin", "demo_admin"], permission: "setting_body_chart" },
  { prefix: "/app/settings", roles: ["admin", "demo_admin"] },

  // Access control & system administration (Super Admin ONLY)
  { prefix: "/app/permission-role", roles: ["admin"] },
  { prefix: "/app/plugins", roles: ["admin", "demo_admin"] },
  { prefix: "/app/notification-templates", roles: ["admin", "demo_admin"] },
  { prefix: "/app/backups", roles: ["admin", "demo_admin"] },
  { prefix: "/app/frontend-setting", roles: ["admin", "demo_admin"] },

  // Platform multi-vendor admin management (Super Admin + Vendor self-view for Hospital Earnings)
  { prefix: "/app/multivendors", roles: ["admin", "demo_admin"], requiresMultiVendor: true },
  { prefix: "/app/vendor-earnings", roles: ["admin", "demo_admin", "vendor"], requiresMultiVendor: true },
  { prefix: "/app/vendor-payout-report", roles: ["admin", "demo_admin", "vendor"], requiresMultiVendor: true },

  // Master taxonomies & CMS & Geo (Super Admin ONLY)
  { prefix: "/app/system-service", roles: ["admin", "demo_admin"] },
  { prefix: "/app/category", roles: ["admin", "demo_admin"] },
  { prefix: "/app/specializations", roles: ["admin", "demo_admin"] },
  { prefix: "/app/problems", roles: ["admin", "demo_admin"] },
  { prefix: "/app/observation", roles: ["admin", "demo_admin"] },
  { prefix: "/app/encounter-template", roles: ["admin", "demo_admin"] },
  { prefix: "/app/bed-type", roles: ["admin", "demo_admin"] },
  { prefix: "/app/commissions", roles: ["admin", "demo_admin"] },
  { prefix: "/app/tax", roles: ["admin", "demo_admin"] },
  { prefix: "/app/medicine-category", roles: ["admin", "demo_admin"], requiresPharma: true },
  { prefix: "/app/medicine-form", roles: ["admin", "demo_admin"], requiresPharma: true },
  { prefix: "/app/supplier-type", roles: ["admin", "demo_admin"], requiresPharma: true },
  { prefix: "/app/manufacturers", roles: ["admin", "demo_admin"], requiresPharma: true },
  { prefix: "/app/pages", roles: ["admin", "demo_admin"] },
  { prefix: "/app/blog", roles: ["admin", "demo_admin"] },
  { prefix: "/app/faqs", roles: ["admin", "demo_admin"] },
  { prefix: "/app/app-banners", roles: ["admin", "demo_admin"] },
  { prefix: "/app/incidence", roles: ["admin", "demo_admin"] },
  { prefix: "/app/country", roles: ["admin", "demo_admin"] },
  { prefix: "/app/state", roles: ["admin", "demo_admin"] },
  { prefix: "/app/city", roles: ["admin", "demo_admin"] },

  // Clinic & Clinical Staff Operations (tenant-scoped for non-admins)
  { prefix: "/app/requestservices", roles: ["admin", "demo_admin", "vendor"], requiresMultiVendor: true },
  { prefix: "/app/receptionist", roles: ["admin", "demo_admin", "vendor"] },
  { prefix: "/app/pharma/billing-records", roles: ["admin", "demo_admin", "vendor", "pharma"], requiresPharma: true },
  { prefix: "/app/pharma", roles: ["admin", "demo_admin", "vendor"], requiresPharma: true },
  { prefix: "/app/clinics", roles: ["admin", "demo_admin", "vendor", "doctor"] },
  { prefix: "/app/services", roles: ["admin", "demo_admin", "vendor", "doctor", "receptionist"] },
  { prefix: "/app/appointments", roles: ["admin", "demo_admin", "vendor", "doctor", "receptionist"] },
  { prefix: "/app/encounter", roles: ["admin", "demo_admin", "vendor", "doctor", "receptionist"] },
  { prefix: "/app/bed-allocation", roles: ["admin", "demo_admin", "vendor", "doctor", "receptionist"] },
  { prefix: "/app/bed-master", roles: ["admin", "demo_admin", "vendor", "doctor", "receptionist"] },
  { prefix: "/app/bed-status", roles: ["admin", "demo_admin", "vendor", "doctor", "receptionist"] },
  { prefix: "/app/customers", roles: ["admin", "demo_admin", "vendor", "doctor", "receptionist"] },
  { prefix: "/app/doctor-session", roles: ["admin", "demo_admin", "vendor", "doctor", "receptionist"] },
  { prefix: "/app/doctors-review", roles: ["admin", "demo_admin", "vendor", "doctor"] },
  { prefix: "/app/doctor-payout-report", roles: ["admin", "demo_admin", "vendor", "doctor"] },
  { prefix: "/app/doctor", roles: ["admin", "demo_admin", "vendor", "receptionist"] },

  // Pharmacy Operations (when Pharma plugin active)
  { prefix: "/app/prescription", roles: ["admin", "demo_admin", "vendor", "pharma"], requiresPharma: true },
  { prefix: "/app/medicine", roles: ["admin", "demo_admin", "vendor", "pharma"], requiresPharma: true },
  { prefix: "/app/expired-medicine", roles: ["admin", "demo_admin", "vendor", "pharma"], requiresPharma: true },
  { prefix: "/app/order-medicine", roles: ["admin", "demo_admin", "vendor", "pharma"], requiresPharma: true },
  { prefix: "/app/suppliers", roles: ["admin", "demo_admin", "vendor", "pharma"], requiresPharma: true },
  { prefix: "/app/earning", roles: ["admin", "demo_admin", "vendor", "pharma"], requiresPharma: true },
  { prefix: "/app/payout", roles: ["admin", "demo_admin", "vendor", "pharma"], requiresPharma: true },

  // Billing, Earnings & Reports
  { prefix: "/app/billing-record", roles: ["admin", "demo_admin", "vendor", "doctor", "receptionist"] },
  { prefix: "/app/earnings", roles: ["admin", "demo_admin", "vendor", "doctor"] },
  { prefix: "/app/commission-revenue", roles: ["admin", "demo_admin", "vendor"] },
  { prefix: "/app/appointment-overview", roles: ["admin", "demo_admin", "vendor"] },
  { prefix: "/app/clinic-overview", roles: ["admin", "demo_admin", "vendor"] },

  // Account
  { prefix: "/app/notifications", roles: BACKEND_ROLES },
  { prefix: "/app/my-profile", roles: BACKEND_ROLES },
];

export function canAccessBackendPath(
  user: RoleAccessUser | null | undefined,
  rawPathname: string,
  flags: RoleAccessFlags = {}
): boolean {
  const role = getPrimaryBackendRole(user);
  if (!role || !user) return false;

  const pathname = (rawPathname || "/app").split("?")[0].replace(/\/+$/, "") || "/app";
  if (pathname === "/app") {
    return role === "admin" || role === "demo_admin";
  }

  const multiVendor = flags.multiVendorEnabled !== false;
  const pharmaOn = flags.pharmaActive !== false;

  for (const policy of ROUTE_POLICIES) {
    if (pathname === policy.prefix || pathname.startsWith(`${policy.prefix}/`)) {
      if (!policy.roles.includes(role)) return false;
      if (policy.requiresMultiVendor && !multiVendor) return false;
      if (policy.requiresPharma && !pharmaOn) return false;
      if (
        policy.permission &&
        role === "demo_admin" &&
        user.permissions &&
        user.permissions.length > 0 &&
        !user.permissions.includes(policy.permission)
      ) {
        return false;
      }
      return true;
    }
  }

  // Fallback for any unknown /app subroute: Super Admin only
  return role === "admin" || role === "demo_admin";
}

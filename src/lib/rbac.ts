import type { AuthSessionUser } from "@/lib/auth";
import { getSettingsMap } from "@/lib/settings";
import {
  Appointment,
  Clinic,
  ClinicServiceMapping,
  Doctor,
  DoctorClinicMapping,
  DoctorServiceMapping,
  PatientEncounter,
  Receptionist,
  User,
} from "@/models";

import {
  hasPermission,
  RESOURCE_PERMISSIONS,
  SUPER_ADMIN_ONLY_RESOURCES,
  type CrudAction,
  type ResourcePermissionSpec,
} from "./rbac-shared";
import {
  canAccessBackendPath,
  getPrimaryBackendRole,
  getRoleDashboardPath,
  isStrictAdminRole,
  isSuperAdminRole,
} from "./role-access";

export {
  hasPermission,
  RESOURCE_PERMISSIONS,
  SUPER_ADMIN_ONLY_RESOURCES,
  canAccessBackendPath,
  getPrimaryBackendRole,
  getRoleDashboardPath,
  isStrictAdminRole,
  isSuperAdminRole,
  type CrudAction,
  type ResourcePermissionSpec,
};

export function isBackendStaff(session: AuthSessionUser | null | undefined): boolean {
  if (!session) return false;
  if (session.roles.includes("admin") || session.roles.includes("demo_admin")) return true;
  const hasNonCustomerRole = session.roles.some((r) => r !== "user");
  return hasNonCustomerRole || session.user_type !== "user";
}

export function hasResourcePermission(
  session: AuthSessionUser | null | undefined,
  resource: string,
  action: CrudAction
): boolean {
  if (!isBackendStaff(session)) return false;
  if (session!.roles.includes("admin")) return true;
  if (resource === "permissions") return false;
  if (SUPER_ADMIN_ONLY_RESOURCES.has(resource)) {
    return isSuperAdminRole(session);
  }
  const spec = RESOURCE_PERMISSIONS[resource];
  if (!spec) return session!.roles.includes("demo_admin");
  const required = spec[action];
  if (!required) return false;
  return hasPermission(session, required);
}

export interface TenantScope {
  isAdmin: boolean;
  isDemoAdmin: boolean;
  isSuperAdmin: boolean;
  isVendor: boolean;
  isDoctor: boolean;
  isReceptionist: boolean;
  isPharma: boolean;
  multiVendorEnabled: boolean;
  clinicIds: number[];
  doctorIds: number[];
  receptionistIds: number[];
  pharmaIds: number[];
  serviceIds: number[];
}

const TENANT_SCOPE_TTL_MS = 30_000;
const tenantScopeCache = new Map<string, { val: TenantScope; expiresAt: number }>();
const tenantScopeInFlight = new Map<string, Promise<TenantScope>>();

export function clearTenantScopeCache(userId?: number): void {
  if (typeof userId === "number") {
    const prefix = `${userId}:`;
    for (const k of tenantScopeCache.keys()) {
      if (k.startsWith(prefix)) tenantScopeCache.delete(k);
    }
    for (const k of tenantScopeInFlight.keys()) {
      if (k.startsWith(prefix)) tenantScopeInFlight.delete(k);
    }
  } else {
    tenantScopeCache.clear();
    tenantScopeInFlight.clear();
  }
}

export async function resolveTenantScope(session: AuthSessionUser): Promise<TenantScope> {
  const isAdmin = session.roles.includes("admin");
  const isDemoAdmin = session.roles.includes("demo_admin");
  const isSuperAdmin = isAdmin || isDemoAdmin;
  const isVendor = !isSuperAdmin && session.roles.includes("vendor");
  const isDoctor = !isSuperAdmin && !isVendor && session.roles.includes("doctor");
  const isReceptionist =
    !isSuperAdmin && !isVendor && !isDoctor && session.roles.includes("receptionist");
  const isPharma =
    !isSuperAdmin && !isVendor && !isDoctor && !isReceptionist && session.roles.includes("pharma");

  const settings = await getSettingsMap();
  const multiVendorEnabled = String(settings.view_clinic_admin ?? settings.multi_vendor ?? "1") !== "0";

  const cacheKey = `${session.id}:${session.roles.join(",")}:${multiVendorEnabled ? 1 : 0}`;
  const now = Date.now();
  const cached = tenantScopeCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.val;
  }
  const inFlight = tenantScopeInFlight.get(cacheKey);
  if (inFlight) return inFlight;

  const computePromise = (async (): Promise<TenantScope> => {

  let clinicIds: number[] = [];
  let doctorIds: number[] = [];
  let receptionistIds: number[] = [];
  let pharmaIds: number[] = [];
  let serviceIds: number[] = [];

  if (isSuperAdmin && !multiVendorEnabled) {
    // PHP SetRole single-vendor parity: admin only sees own-vendor clinics when multi-vendor disabled
    const ownClinics = await Clinic.find({ vendor_id: session.id, deleted_at: null })
      .select({ id: 1 })
      .lean<Array<{ id: number }>>();
    clinicIds = ownClinics.map((c) => Number(c.id));
  } else if (isVendor) {
    const ownClinics = await Clinic.find({ vendor_id: session.id, deleted_at: null })
      .select({ id: 1 })
      .lean<Array<{ id: number }>>();
    clinicIds = ownClinics.map((c) => Number(c.id));

    const [vendorDoctors, mappedDoctors, recs, pharmas, mappedServices] = await Promise.all([
      Doctor.find({ vendor_id: session.id, deleted_at: null })
        .select({ doctor_id: 1 })
        .lean<Array<{ doctor_id?: number }>>(),
      clinicIds.length
        ? DoctorClinicMapping.find({ clinic_id: { $in: clinicIds }, deleted_at: null })
            .select({ doctor_id: 1 })
            .lean<Array<{ doctor_id?: number }>>()
        : [],
      Receptionist.find({
        $or: [{ vendor_id: session.id }, ...(clinicIds.length ? [{ clinic_id: { $in: clinicIds } }] : [])],
        deleted_at: null,
      })
        .select({ receptionist_id: 1 })
        .lean<Array<{ receptionist_id?: number }>>(),
      User.find({
        user_type: "pharma",
        deleted_at: null,
        $or: [
          { vendor_id: session.id },
          { created_by: session.id },
          ...(clinicIds.length ? [{ clinic_id: { $in: clinicIds } }] : []),
        ],
      })
        .select({ id: 1 })
        .lean<Array<{ id: number }>>(),
      clinicIds.length
        ? ClinicServiceMapping.find({ clinic_id: { $in: clinicIds }, deleted_at: null })
            .select({ service_id: 1 })
            .lean<Array<{ service_id?: number }>>()
        : [],
    ]);

    doctorIds = Array.from(
      new Set(
        [...vendorDoctors, ...mappedDoctors].map((d) => Number(d.doctor_id || 0)).filter(Boolean)
      )
    );
    receptionistIds = Array.from(
      new Set(recs.map((r) => Number(r.receptionist_id || 0)).filter(Boolean))
    );
    pharmaIds = Array.from(new Set(pharmas.map((p) => Number(p.id)).filter(Boolean)));
    serviceIds = Array.from(
      new Set(mappedServices.map((s) => Number(s.service_id || 0)).filter(Boolean))
    );
  } else if (isDoctor) {
    doctorIds = [session.id];
    const [mappedClinics, mappedServices] = await Promise.all([
      DoctorClinicMapping.find({ doctor_id: session.id, deleted_at: null })
        .select({ clinic_id: 1 })
        .lean<Array<{ clinic_id?: number }>>(),
      DoctorServiceMapping.find({ doctor_id: session.id, deleted_at: null })
        .select({ service_id: 1 })
        .lean<Array<{ service_id?: number }>>(),
    ]);
    clinicIds = Array.from(new Set(mappedClinics.map((c) => Number(c.clinic_id || 0)).filter(Boolean)));
    serviceIds = Array.from(new Set(mappedServices.map((s) => Number(s.service_id || 0)).filter(Boolean)));
  } else if (isReceptionist) {
    receptionistIds = [session.id];
    const [recRow, userRow] = await Promise.all([
      Receptionist.findOne({ receptionist_id: session.id, deleted_at: null }).select("clinic_id").lean<{ clinic_id?: number }>(),
      User.findOne({ id: session.id }).select("clinic_id").lean<{ clinic_id?: number }>(),
    ]);
    const cid = Number(recRow?.clinic_id || userRow?.clinic_id || 0);
    if (cid) {
      clinicIds = [cid];
      const [mappedDocs, mappedServices, pharmas] = await Promise.all([
        DoctorClinicMapping.find({ clinic_id: cid, deleted_at: null })
          .select({ doctor_id: 1 })
          .lean<Array<{ doctor_id?: number }>>(),
        ClinicServiceMapping.find({ clinic_id: cid, deleted_at: null })
          .select({ service_id: 1 })
          .lean<Array<{ service_id?: number }>>(),
        User.find({ user_type: "pharma", clinic_id: cid, deleted_at: null })
          .select({ id: 1 })
          .lean<Array<{ id: number }>>(),
      ]);
      doctorIds = Array.from(new Set(mappedDocs.map((d) => Number(d.doctor_id || 0)).filter(Boolean)));
      serviceIds = Array.from(new Set(mappedServices.map((s) => Number(s.service_id || 0)).filter(Boolean)));
      pharmaIds = pharmas.map((p) => Number(p.id));
    }
  } else if (isPharma) {
    pharmaIds = [session.id];
    const userRow = await User.findOne({ id: session.id }).select("clinic_id").lean<{ clinic_id?: number }>();
    if (userRow?.clinic_id) {
      clinicIds = [Number(userRow.clinic_id)];
    }
  }

  const scopeVal: TenantScope = {
    isAdmin,
    isDemoAdmin,
    isSuperAdmin,
    isVendor,
    isDoctor,
    isReceptionist,
    isPharma,
    multiVendorEnabled,
    clinicIds,
    doctorIds,
    receptionistIds,
    pharmaIds,
    serviceIds,
  };
  tenantScopeCache.set(cacheKey, { val: scopeVal, expiresAt: Date.now() + TENANT_SCOPE_TTL_MS });
  return scopeVal;
  })().finally(() => {
    tenantScopeInFlight.delete(cacheKey);
  });

  tenantScopeInFlight.set(cacheKey, computePromise);
  return computePromise;
}

export async function buildResourceTenantFilter(
  resource: string,
  scope: TenantScope,
  session: AuthSessionUser
): Promise<Record<string, unknown> | null> {
  if (scope.isSuperAdmin && scope.multiVendorEnabled) return null;

  if (scope.isSuperAdmin && !scope.multiVendorEnabled) {
    if (resource === "clinics") return { vendor_id: session.id };
    if (["services", "appointments", "encounters", "billing-records", "bed-master", "doctor-sessions"].includes(resource)) {
      return { clinic_id: { $in: scope.clinicIds } };
    }
    return null;
  }

  if (resource === "clinics") {
    return scope.isVendor ? { vendor_id: session.id } : { id: { $in: scope.clinicIds } };
  }

  if (resource === "services") {
    if (scope.isVendor) {
      return { $or: [{ vendor_id: session.id }, { id: { $in: scope.serviceIds } }] };
    }
    return { id: { $in: scope.serviceIds } };
  }

  if (resource === "doctors") {
    if (scope.isDoctor) return { id: session.id };
    return { id: { $in: scope.doctorIds } };
  }

  if (resource === "doctor-sessions") {
    if (scope.isDoctor) return { doctor_id: session.id };
    return { clinic_id: { $in: scope.clinicIds } };
  }

  if (resource === "receptionists") {
    if (scope.isReceptionist) return { id: session.id };
    return { id: { $in: scope.receptionistIds } };
  }

  if (resource === "pharma") {
    if (scope.isPharma) return { id: session.id };
    if (scope.isVendor) {
      return {
        $or: [
          { id: { $in: scope.pharmaIds } },
          { created_by: session.id },
        ],
      };
    }
    return { id: { $in: scope.pharmaIds } };
  }

  if (["appointments", "encounters", "billing-records"].includes(resource)) {
    if (scope.isDoctor) return { doctor_id: session.id };
    return { clinic_id: { $in: scope.clinicIds } };
  }

  if (resource === "bed-master") {
    return { clinic_id: { $in: scope.clinicIds } };
  }

  if (resource === "bed-allocations") {
    const encQuery: Record<string, unknown> = { deleted_at: null };
    if (scope.isDoctor) encQuery.doctor_id = session.id;
    else encQuery.clinic_id = { $in: scope.clinicIds };
    const encs = await PatientEncounter.find(encQuery).select({ id: 1 }).lean<Array<{ id: number }>>();
    const encIds = encs.map((e) => Number(e.id));
    return {
      $or: [
        { encounter_id: { $in: encIds } },
        ...(scope.clinicIds.length ? [{ clinic_id: { $in: scope.clinicIds } }] : []),
      ],
    };
  }

  if (["medicines", "expired-medicines", "order-medicines"].includes(resource)) {
    if (scope.isPharma) return { pharma_id: session.id };
    if (scope.isVendor) {
      return {
        $or: [
          { pharma_id: { $in: scope.pharmaIds } },
          { created_by: session.id },
        ],
      };
    }
    return { pharma_id: { $in: scope.pharmaIds } };
  }

  if (resource === "suppliers") {
    if (scope.isPharma) {
      return { $or: [{ pharma_id: session.id }, { created_by: session.id }] };
    }
    if (scope.isVendor) {
      return { $or: [{ pharma_id: { $in: scope.pharmaIds } }, { created_by: session.id }] };
    }
    return { pharma_id: { $in: scope.pharmaIds } };
  }

  if (resource === "reviews") {
    if (scope.isDoctor) return { doctor_id: session.id };
    if (scope.isVendor) return { doctor_id: { $in: scope.doctorIds } };
    return { id: -1 };
  }

  if (resource === "customers") {
    const apptFilter: Record<string, unknown> = { deleted_at: null };
    if (scope.isDoctor) apptFilter.doctor_id = session.id;
    else if (scope.clinicIds.length) apptFilter.clinic_id = { $in: scope.clinicIds };
    else return { created_by: session.id };

    const patientIds = await Appointment.distinct("user_id", apptFilter);
    return {
      $or: [
        { id: { $in: patientIds.map(Number).filter(Boolean) } },
        { created_by: session.id },
      ],
    };
  }

  if (resource === "requestservices") {
    if (scope.isVendor) {
      return { $or: [{ vendor_id: session.id }, { created_by: session.id }] };
    }
    return { id: -1 };
  }

  return null;
}

export async function assertRecordTenantAccess(
  resource: string,
  row: Record<string, unknown> | null,
  scope: TenantScope,
  session: AuthSessionUser
): Promise<boolean> {
  if (!row) return false;
  if (scope.isSuperAdmin && scope.multiVendorEnabled) return true;

  if (scope.isSuperAdmin && !scope.multiVendorEnabled) {
    if (resource === "clinics") return Number(row.vendor_id) === session.id;
    if (row.clinic_id !== undefined) return scope.clinicIds.includes(Number(row.clinic_id));
    return true;
  }

  if (resource === "clinics") {
    return scope.isVendor
      ? Number(row.vendor_id) === session.id
      : scope.clinicIds.includes(Number(row.id));
  }
  if (resource === "services") {
    return (
      (scope.isVendor && Number(row.vendor_id) === session.id) ||
      scope.serviceIds.includes(Number(row.id))
    );
  }
  if (resource === "doctors") {
    return scope.doctorIds.includes(Number(row.id));
  }
  if (resource === "doctor-sessions") {
    return scope.isDoctor
      ? Number(row.doctor_id) === session.id
      : scope.clinicIds.includes(Number(row.clinic_id));
  }
  if (resource === "receptionists") {
    return scope.isReceptionist
      ? Number(row.id) === session.id
      : scope.receptionistIds.includes(Number(row.id));
  }
  if (resource === "pharma") {
    return scope.isPharma
      ? Number(row.id) === session.id
      : scope.pharmaIds.includes(Number(row.id)) || Number(row.created_by) === session.id;
  }
  if (["appointments", "encounters", "billing-records"].includes(resource)) {
    return scope.isDoctor
      ? Number(row.doctor_id) === session.id
      : scope.clinicIds.includes(Number(row.clinic_id));
  }
  if (resource === "bed-master") {
    return scope.clinicIds.includes(Number(row.clinic_id));
  }
  if (resource === "bed-allocations") {
    if (row.clinic_id && scope.clinicIds.includes(Number(row.clinic_id))) return true;
    const enc = row.encounter_id
      ? await PatientEncounter.findOne({ id: Number(row.encounter_id) }).lean<{
          clinic_id?: number;
          doctor_id?: number;
        }>()
      : null;
    if (!enc) return false;
    return scope.isDoctor
      ? Number(enc.doctor_id) === session.id
      : scope.clinicIds.includes(Number(enc.clinic_id));
  }
  if (["medicines", "expired-medicines", "order-medicines", "suppliers"].includes(resource)) {
    if (Number(row.created_by) === session.id) return true;
    if (scope.isPharma) return Number(row.pharma_id) === session.id;
    if (scope.isVendor) return scope.pharmaIds.includes(Number(row.pharma_id));
    return false;
  }
  if (resource === "reviews") {
    return scope.isDoctor
      ? Number(row.doctor_id) === session.id
      : scope.doctorIds.includes(Number(row.doctor_id));
  }
  if (resource === "customers") {
    if (Number(row.created_by) === session.id) return true;
    const apptFilter: Record<string, unknown> = { user_id: Number(row.id), deleted_at: null };
    if (scope.isDoctor) apptFilter.doctor_id = session.id;
    else apptFilter.clinic_id = { $in: scope.clinicIds };
    const exists = await Appointment.exists(apptFilter);
    return Boolean(exists);
  }

  if (resource === "requestservices") {
    return Number(row.vendor_id) === session.id || Number(row.created_by) === session.id;
  }

  return false;
}

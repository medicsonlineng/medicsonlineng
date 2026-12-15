import type { AuthSessionUser } from "@/lib/auth";

export type CrudAction = "view" | "add" | "edit" | "delete";

export interface ResourcePermissionSpec {
  view?: string | string[];
  add?: string | string[];
  edit?: string | string[];
  delete?: string | string[];
}

export const RESOURCE_PERMISSIONS: Record<string, ResourcePermissionSpec> = {
  clinics: {
    view: "view_clinics_center",
    add: "add_clinics_center",
    edit: "edit_clinics_center",
    delete: "delete_clinics_center",
  },
  categories: {
    view: "view_clinics_category",
    add: "add_clinics_category",
    edit: "edit_clinics_category",
    delete: "delete_clinics_category",
  },
  services: {
    view: "view_clinics_service",
    add: "add_clinics_service",
    edit: "edit_clinics_service",
    delete: "delete_clinics_service",
  },
  "system-services": {
    view: ["view_system_service", "view_clinics_service"],
    add: "add_system_service",
    edit: "edit_system_service",
    delete: "delete_system_service",
  },
  specializations: {
    view: "view_specialization",
    add: "add_specialization",
    edit: "edit_specialization",
    delete: "delete_specialization",
  },
  doctors: {
    view: "view_doctors",
    add: "add_doctors",
    edit: "edit_doctors",
    delete: "delete_doctors",
  },
  "doctor-sessions": {
    view: ["view_doctors_session", "view_doctors"],
    add: ["add_doctors_session", "add_doctors"],
    edit: ["edit_doctors_session", "edit_doctors"],
    delete: ["delete_doctors_session", "delete_doctors"],
  },
  receptionists: {
    view: "view_clinic_receptionist_list",
    add: "add_clinic_receptionist_list",
    edit: "edit_clinic_receptionist_list",
    delete: "delete_clinic_receptionist_list",
  },
  customers: {
    view: "view_customer",
    add: "add_customer",
    edit: "edit_customer",
    delete: "delete_customer",
  },
  multivendors: {
    view: "view_vendor_list",
    add: "add_vendor_list",
    edit: "edit_vendor_list",
    delete: "delete_vendor_list",
  },
  pharma: {
    view: "view_pharma",
    add: "add_pharma",
    edit: "edit_pharma",
    delete: "delete_pharma",
  },
  reviews: {
    view: "view_reviews",
    add: "add_reviews",
    edit: "view_reviews",
    delete: "delete_reviews",
  },
  appointments: {
    view: "view_clinic_appointment_list",
    add: "add_clinic_appointment_list",
    edit: ["edit_clinic_appointment_list", "view_clinic_appointment_list"],
    delete: "delete_clinic_appointment_list",
  },
  encounters: {
    view: "view_encounter",
    add: "add_encounter",
    edit: "edit_encounter",
    delete: "delete_encounter",
  },
  prescriptions: {
    view: "view_prescription",
    add: "add_prescription",
    edit: "edit_prescription",
    delete: "delete_prescription",
  },
  "encounter-templates": {
    view: "view_encounter_template",
    add: "add_encounter_template",
    edit: "edit_encounter_template",
    delete: "delete_encounter_template",
  },
  problems: {
    view: ["view_encounter", "view_constant"],
    add: ["add_encounter", "add_constant"],
    edit: ["edit_encounter", "edit_constant"],
    delete: ["delete_encounter", "delete_constant"],
  },
  observations: {
    view: ["view_encounter", "view_constant"],
    add: ["add_encounter", "add_constant"],
    edit: ["edit_encounter", "edit_constant"],
    delete: ["delete_encounter", "delete_constant"],
  },
  "billing-records": {
    view: "view_billing_record",
    add: "add_billing_record",
    edit: "edit_billing_record",
    delete: "delete_billing_record",
  },
  "bed-types": {
    view: "view_bed_type",
    add: "add_bed_type",
    edit: "edit_bed_type",
    delete: "delete_bed_type",
  },
  "bed-master": {
    view: "view_bed_master",
    add: "add_bed_master",
    edit: "edit_bed_master",
    delete: "delete_bed_master",
  },
  "bed-allocations": {
    view: "view_allocations",
    add: "add_allocations",
    edit: "edit_allocations",
    delete: "delete_allocations",
  },
  medicines: {
    view: "view_medicine",
    add: "add_medicine",
    edit: "edit_medicine",
    delete: "delete_medicine",
  },
  "expired-medicines": {
    view: "view_expired_medicine",
    add: "add_expired_medicine",
    edit: ["edit_expired_medicine", "edit_medicine"],
    delete: ["delete_expired_medicine", "delete_medicine"],
  },
  "medicine-categories": {
    view: ["view_medicine", "view_clinics_category"],
    add: ["add_medicine", "add_clinics_category"],
    edit: ["edit_medicine", "edit_clinics_category"],
    delete: ["delete_medicine", "delete_clinics_category"],
  },
  "medicine-forms": {
    view: "view_medicine",
    add: "add_medicine",
    edit: "edit_medicine",
    delete: "delete_medicine",
  },
  manufacturers: {
    view: "view_medicine",
    add: "add_medicine",
    edit: "edit_medicine",
    delete: "delete_medicine",
  },
  suppliers: {
    view: "view_suppliers",
    add: "add_suppliers",
    edit: "edit_suppliers",
    delete: "delete_suppliers",
  },
  "supplier-types": {
    view: "view_suppliers",
    add: "add_suppliers",
    edit: "edit_suppliers",
    delete: "delete_suppliers",
  },
  "order-medicines": {
    view: "view_purchased_order",
    add: "add_purchased_order",
    edit: "edit_purchased_order",
    delete: "delete_purchased_order",
  },
  taxes: {
    view: "view_tax",
    add: "add_tax",
    edit: "edit_tax",
    delete: "delete_tax",
  },
  commissions: {
    view: ["view_vendor_earning", "view_doctor_earning", "setting_commission"],
    add: ["add_vendor_earning", "add_doctor_earning", "setting_commission"],
    edit: ["edit_vendor_earning", "edit_doctor_earning", "setting_commission"],
    delete: "setting_commission",
  },
  requestservices: {
    view: "view_request_service",
    add: "add_request_service",
    edit: "edit_request_service",
    delete: "delete_request_service",
  },
  blogs: { view: "view_pages", add: "add_pages", edit: "edit_pages", delete: "delete_pages" },
  faqs: { view: "view_pages", add: "add_pages", edit: "edit_pages", delete: "delete_pages" },
  pages: { view: "view_pages", add: "add_pages", edit: "edit_pages", delete: "delete_pages" },
  sliders: {
    view: "view_app_banner",
    add: "add_app_banner",
    edit: "edit_app_banner",
    delete: "delete_app_banner",
  },
  incidences: {
    view: "view_incidence_report",
    add: "add_incidence_report",
    edit: "edit_incidence_report",
    delete: "delete_incidence_report",
  },
  countries: {
    view: "view_country",
    add: "add_country",
    edit: "edit_country",
    delete: "delete_country",
  },
  states: {
    view: "view_state",
    add: "add_state",
    edit: "edit_state",
    delete: "delete_state",
  },
  cities: {
    view: "view_city",
    add: "add_city",
    edit: "edit_city",
    delete: "delete_city",
  },
  constants: {
    view: "view_constant",
    add: "add_constant",
    edit: "edit_constant",
    delete: "delete_constant",
  },
  customforms: {
    view: "setting_custom_fields",
    add: "setting_custom_fields",
    edit: "setting_custom_fields",
    delete: "setting_custom_fields",
  },
  customfields: {
    view: "setting_custom_fields",
    add: "setting_custom_fields",
    edit: "setting_custom_fields",
    delete: "setting_custom_fields",
  },
  currencies: {
    view: "setting_currency",
    add: "setting_currency",
    edit: "setting_currency",
    delete: "setting_currency",
  },
  plugins: {
    view: "view_setting",
    add: "add_setting",
    edit: "edit_setting",
    delete: "delete_setting",
  },
  "activity-logs": { view: "view_logs" },
  "notification-templates": {
    view: "view_notification_template",
    add: "add_notification_template",
    edit: "edit_notification_template",
    delete: "delete_notification_template",
  },
};

export const SUPER_ADMIN_ONLY_RESOURCES = new Set<string>([
  "taxes",
  "commissions",
  "currencies",
  "plugins",
  "activity-logs",
  "notification-templates",
  "multivendors",
  "system-services",
  "categories",
  "specializations",
  "problems",
  "observations",
  "encounter-templates",
  "bed-types",
  "medicine-categories",
  "medicine-forms",
  "supplier-types",
  "manufacturers",
  "pages",
  "blogs",
  "faqs",
  "sliders",
  "onboard-screens",
  "incidences",
  "countries",
  "states",
  "cities",
  "constants",
  "customforms",
  "customfields",
  "frontend-settings",
  "backups",
  "permissions",
  "settings",
]);

export function hasPermission(
  session: AuthSessionUser | null | undefined,
  perm?: string | string[]
): boolean {
  if (!session) return false;
  if (!perm) return true;
  if (session.roles.includes("admin")) return true;
  const list = Array.isArray(perm) ? perm : [perm];
  return list.some((p) => session.permissions.includes(p));
}

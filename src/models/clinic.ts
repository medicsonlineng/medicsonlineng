import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const Clinic = createKiviModel(
  "Clinic",
  "clinic",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "email": { type: String, default: null },
    "slug": { type: String, default: null },
    "system_service_category": { type: Number, default: null },
    "description": { type: String, default: null },
    "contact_number": { type: String, default: null },
    "address": { type: String, default: null },
    "city": { type: Number, default: null },
    "state": { type: Number, default: null },
    "country": { type: Number, default: null },
    "pincode": { type: String, default: null },
    "latitude": { type: String, default: null },
    "longitude": { type: String, default: null },
    "status": { type: Number, default: null },
    "time_slot": { type: Number, default: null },
    "vendor_id": { type: Number, default: null },
    "doctor_commission_mode": { type: String, default: "per_doctor" },
    "override_commission_id": { type: Number, default: null },
    "doctor_payout_responsibility": { type: String, default: "platform_escrow" },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [
    {"fields":{"vendor_id":1,"status":1}},
    {"fields":{"slug":1}},
    {"fields":{"status":1,"deleted_at":1}},
    {"fields":{"city":1}},
    {"fields":{"state":1}}
  ]
);

export const ClinicGallery = createKiviModel(
  "ClinicGallery",
  "clinic_gallery",
  {
    "id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "full_url": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"clinic_id":1,"deleted_at":1}}]
);

export const ClinicSession = createKiviModel(
  "ClinicSession",
  "clinic_session",
  {
    "id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "day": { type: String, default: null },
    "start_time": { type: String, default: null },
    "end_time": { type: String, default: null },
    "is_holiday": { type: Number, default: null },
    "breaks": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"clinic_id":1,"deleted_at":1}}]
);

export const ClinicHour = createKiviModel(
  "ClinicHour",
  "clinichours",
  {
    "id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "vendor_id": { type: Number, default: null },
    "day": { type: String, default: null },
    "start_time": { type: String, default: null },
    "end_time": { type: String, default: null },
    "is_holiday": { type: Number, default: null },
    "breaks": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Holiday = createKiviModel(
  "Holiday",
  "holidays",
  {
    "id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "date": { type: Schema.Types.Mixed, default: null },
    "start_time": { type: String, default: null },
    "end_time": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const ClinicsCategory = createKiviModel(
  "ClinicsCategory",
  "clinics_categories",
  {
    "id": { type: Number, default: null },
    "slug": { type: String, default: null },
    "name": { type: String, default: null },
    "description": { type: String, default: null },
    "parent_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "featured": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ClinicsService = createKiviModel(
  "ClinicsService",
  "clinics_services",
  {
    "id": { type: Number, default: null },
    "system_service_id": { type: Number, default: null },
    "name": { type: String, default: null },
    "description": { type: String, default: null },
    "type": { type: String, default: null },
    "is_video_consultancy": { type: Number, default: null },
    "charges": { type: Number, default: null },
    "category_id": { type: Number, default: null },
    "subcategory_id": { type: Number, default: null },
    "vendor_id": { type: Number, default: null },
    "duration_min": { type: Number, default: null },
    "time_slot": { type: String, default: null },
    "status": { type: Number, default: null },
    "discount": { type: Number, default: null },
    "discount_value": { type: Number, default: null },
    "discount_type": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
    "service_type": { type: String, default: null },
    "is_enable_advance_payment": { type: Number, default: null },
    "advance_payment_amount": { type: Number, default: null },
    "is_inclusive_tax": { type: Number, default: null },
    "inclusive_tax": { type: String, default: null },
    "inclusive_tax_price": { type: Number, default: null },
  },
  [{"fields":{"category_id":1,"status":1}},{"fields":{"vendor_id":1}}]
);

export const ClinicServiceMapping = createKiviModel(
  "ClinicServiceMapping",
  "clinic_service_mapping",
  {
    "id": { type: Number, default: null },
    "service_id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"clinic_id":1,"service_id":1}}]
);

export const SystemService = createKiviModel(
  "SystemService",
  "system_service",
  {
    "id": { type: Number, default: null },
    "slug": { type: String, default: null },
    "name": { type: String, default: null },
    "category_id": { type: Number, default: null },
    "subcategory_id": { type: Number, default: null },
    "description": { type: String, default: null },
    "type": { type: String, default: null },
    "is_video_consultancy": { type: Number, default: null },
    "featured": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const SystemServiceCategory = createKiviModel(
  "SystemServiceCategory",
  "system_service_category",
  {
    "id": { type: Number, default: null },
    "slug": { type: String, default: null },
    "name": { type: String, default: null },
    "parent_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const RequestService = createKiviModel(
  "RequestService",
  "requestservices",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "description": { type: String, default: null },
    "type": { type: String, default: null },
    "vendor_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "is_status": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ServiceProvider = createKiviModel(
  "ServiceProvider",
  "service_providers",
  {
    "id": { type: Number, default: null },
    "slug": { type: String, default: null },
    "name": { type: String, default: null },
    "description": { type: String, default: null },
    "payment_method": { type: String, default: null },
    "manager_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "contact_email": { type: String, default: null },
    "contact_number": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ServiceProviderService = createKiviModel(
  "ServiceProviderService",
  "service_provider_services",
  {
    "id": { type: Number, default: null },
    "service_id": { type: Number, default: null },
    "service_provider_id": { type: Number, default: null },
    "service_price": { type: Number, default: null },
    "duration_min": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Service = createKiviModel(
  "Service",
  "services",
  {
    "id": { type: Number, default: null },
    "slug": { type: String, default: null },
    "name": { type: String, default: null },
    "description": { type: String, default: null },
    "duration_min": { type: Number, default: null },
    "default_price": { type: Number, default: null },
    "status": { type: Number, default: null },
    "category_id": { type: Number, default: null },
    "sub_category_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ServiceCategory = createKiviModel(
  "ServiceCategory",
  "service_categories",
  {
    "id": { type: Number, default: null },
    "slug": { type: String, default: null },
    "name": { type: String, default: null },
    "parent_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ServiceEmployee = createKiviModel(
  "ServiceEmployee",
  "service_employees",
  {
    "id": { type: Number, default: null },
    "service_id": { type: Number, default: null },
    "employee_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ServiceGallery = createKiviModel(
  "ServiceGallery",
  "service_galleries",
  {
    "id": { type: Number, default: null },
    "service_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "full_url": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ServicePackage = createKiviModel(
  "ServicePackage",
  "service_packages",
  {
    "id": { type: Number, default: null },
    "employee_id": { type: Number, default: null },
    "category_id": { type: Number, default: null },
    "subcategory_id": { type: Number, default: null },
    "name": { type: String, default: null },
    "description": { type: String, default: null },
    "price": { type: Number, default: null },
    "start_at": { type: Schema.Types.Mixed, default: null },
    "end_at": { type: Schema.Types.Mixed, default: null },
    "status": { type: Number, default: null },
    "is_featured": { type: Number, default: null },
    "package_type": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const PackageServiceMapping = createKiviModel(
  "PackageServiceMapping",
  "package_service_mappings",
  {
    "id": { type: Number, default: null },
    "service_id": { type: Number, default: null },
    "service_package_id": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

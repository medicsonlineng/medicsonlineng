import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const Doctor = createKiviModel(
  "Doctor",
  "doctors",
  {
    "id": { type: Number, default: null },
    "doctor_id": { type: Number, default: null },
    "experience": { type: String, default: null },
    "Signature": { type: String, default: null },
    "Description": { type: String, default: null },
    "vendor_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"doctor_id":1}},{"fields":{"vendor_id":1}}]
);

export const DoctorClinicMapping = createKiviModel(
  "DoctorClinicMapping",
  "doctor_clinic_mapping",
  {
    "id": { type: Number, default: null },
    "doctor_id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"doctor_id":1,"clinic_id":1}}]
);

export const DoctorServiceMapping = createKiviModel(
  "DoctorServiceMapping",
  "doctor_service_mappings",
  {
    "id": { type: Number, default: null },
    "service_id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "doctor_id": { type: Number, default: null },
    "charges": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
    "inclusive_tax_price": { type: Number, default: null },
  },
  [{"fields":{"doctor_id":1,"service_id":1,"clinic_id":1}}]
);

export const DoctorSession = createKiviModel(
  "DoctorSession",
  "doctor_session",
  {
    "id": { type: Number, default: null },
    "doctor_id": { type: Number, default: null },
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
  [{"fields":{"clinic_id":1,"doctor_id":1,"day":1}}]
);

export const DoctorHoliday = createKiviModel(
  "DoctorHoliday",
  "doctor_holidays",
  {
    "id": { type: Number, default: null },
    "doctor_id": { type: Number, default: null },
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

export const DoctorDocument = createKiviModel(
  "DoctorDocument",
  "doctor_documents",
  {
    "id": { type: Number, default: null },
    "doctor_id": { type: Number, default: null },
    "degree": { type: String, default: null },
    "university": { type: String, default: null },
    "year": { type: String, default: null },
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

export const DoctorRating = createKiviModel(
  "DoctorRating",
  "doctor_ratings",
  {
    "id": { type: Number, default: null },
    "doctor_id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "service_id": { type: Number, default: null },
    "title": { type: String, default: null },
    "review_msg": { type: String, default: null },
    "rating": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Receptionist = createKiviModel(
  "Receptionist",
  "receptionist",
  {
    "id": { type: Number, default: null },
    "receptionist_id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "vendor_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const MultiVendor = createKiviModel(
  "MultiVendor",
  "multivendors",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "mobile": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

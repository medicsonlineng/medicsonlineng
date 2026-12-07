import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const OtherPatient = createKiviModel(
  "OtherPatient",
  "other_patients",
  {
    "id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "first_name": { type: String, default: null },
    "last_name": { type: String, default: null },
    "dob": { type: Schema.Types.Mixed, default: null },
    "gender": { type: String, default: null },
    "relation": { type: String, default: null },
    "contactNumber": { type: String, default: null },
    "subtitle": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const PatientInfo = createKiviModel(
  "PatientInfo",
  "patient_info",
  {
    "id": { type: Number, default: null },
    "patient_id": { type: Number, default: null },
    "weight": { type: String, default: null },
    "height": { type: String, default: null },
    "blood_pressure": { type: String, default: null },
    "heart_rate": { type: String, default: null },
    "blood_group": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Vital = createKiviModel(
  "Vital",
  "vitals",
  {
    "id": { type: Number, default: null },
    "customer_id": { type: Number, default: null },
    "height_cm": { type: Number, default: null },
    "weight_kg": { type: Number, default: null },
    "height_inch": { type: Number, default: null },
    "weight_pound": { type: Number, default: null },
    "bmi": { type: Number, default: null },
    "tbf": { type: Number, default: null },
    "vfi": { type: Number, default: null },
    "tbw": { type: Number, default: null },
    "sm": { type: Number, default: null },
    "bmc": { type: Number, default: null },
    "bmr": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

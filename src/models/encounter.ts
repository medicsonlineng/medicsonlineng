import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const PatientEncounter = createKiviModel(
  "PatientEncounter",
  "patient_encounters",
  {
    "id": { type: Number, default: null },
    "encounter_date": { type: Schema.Types.Mixed, default: null },
    "user_id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "doctor_id": { type: Number, default: null },
    "vendor_id": { type: Number, default: null },
    "pharma_id": { type: Number, default: null },
    "appointment_id": { type: Number, default: null },
    "encounter_template_id": { type: Number, default: null },
    "description": { type: String, default: null },
    "status": { type: Number, default: null },
    "prescription_status": { type: Number, default: null },
    "prescription_payment_status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  [{"fields":{"appointment_id":1}},{"fields":{"user_id":1}},{"fields":{"doctor_id":1}},{"fields":{"clinic_id":1}}]
);

export const EncounterMedicalHistory = createKiviModel(
  "EncounterMedicalHistory",
  "encounter_medical_history",
  {
    "id": { type: Number, default: null },
    "encounter_id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "type": { type: String, default: null },
    "title": { type: String, default: null },
    "is_from_template": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const EncounterMedicalReport = createKiviModel(
  "EncounterMedicalReport",
  "encounter_medical_report",
  {
    "id": { type: Number, default: null },
    "encounter_id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "name": { type: String, default: null },
    "date": { type: Schema.Types.Mixed, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const EncounterOtherDetail = createKiviModel(
  "EncounterOtherDetail",
  "encounter_other_details",
  {
    "id": { type: Number, default: null },
    "encounter_id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "other_details": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const EncounterPrescription = createKiviModel(
  "EncounterPrescription",
  "encounter_prescription",
  {
    "id": { type: Number, default: null },
    "encounter_id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "medicine_id": { type: Number, default: null },
    "quantity": { type: Number, default: null },
    "name": { type: String, default: null },
    "frequency": { type: String, default: null },
    "duration": { type: String, default: null },
    "instruction": { type: String, default: null },
    "inclusive_tax": { type: String, default: null },
    "inclusive_tax_amount": { type: String, default: null },
    "medicine_price": { type: String, default: null },
    "total_amount": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const EncounterPrescriptionBillingDetail = createKiviModel(
  "EncounterPrescriptionBillingDetail",
  "encounter_prescription_billing_details",
  {
    "id": { type: Number, default: null },
    "encounter_id": { type: Number, default: null },
    "exclusive_tax": { type: String, default: null },
    "exclusive_tax_amount": { type: String, default: null },
    "total_amount": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const EncounterTemplate = createKiviModel(
  "EncounterTemplate",
  "encounter_templates",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const TemplateMedicalHistory = createKiviModel(
  "TemplateMedicalHistory",
  "template_medical_history",
  {
    "id": { type: Number, default: null },
    "template_id": { type: Number, default: null },
    "type": { type: String, default: null },
    "title": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const TemplateOtherDetail = createKiviModel(
  "TemplateOtherDetail",
  "template_other_details",
  {
    "id": { type: Number, default: null },
    "template_id": { type: Number, default: null },
    "other_details": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const TemplatePrescription = createKiviModel(
  "TemplatePrescription",
  "template_prescription",
  {
    "id": { type: Number, default: null },
    "template_id": { type: Number, default: null },
    "medicine_id": { type: Number, default: null },
    "name": { type: String, default: null },
    "frequency": { type: String, default: null },
    "quantity": { type: Number, default: null },
    "duration": { type: String, default: null },
    "instruction": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const AppointmentPatientRecord = createKiviModel(
  "AppointmentPatientRecord",
  "appointment_patient_records",
  {
    "id": { type: Number, default: null },
    "subjective": { type: String, default: null },
    "objective": { type: String, default: null },
    "assessment": { type: String, default: null },
    "plan": { type: String, default: null },
    "appointment_id": { type: Number, default: null },
    "encounter_id": { type: Number, default: null },
    "patient_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const AppointmentPatientBodychart = createKiviModel(
  "AppointmentPatientBodychart",
  "appointment_patient_bodychart",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "description": { type: String, default: null },
    "encounter_id": { type: Number, default: null },
    "appointment_id": { type: Number, default: null },
    "patient_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const BodychartSetting = createKiviModel(
  "BodychartSetting",
  "bodychart_setting",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "full_url": { type: String, default: null },
    "default": { type: Number, default: null },
    "uniqueId": { type: String, default: null },
    "image_name": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

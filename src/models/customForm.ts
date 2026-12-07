import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const CustomForm = createKiviModel(
  "CustomForm",
  "customforms",
  {
    "id": { type: Number, default: null },
    "formdata": { type: String, default: null },
    "module_type": { type: String, default: null },
    "fields": { type: String, default: null },
    "show_in": { type: String, default: null },
    "appointment_status": { type: String, default: null },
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

export const CustomFormData = createKiviModel(
  "CustomFormData",
  "customformdata",
  {
    "id": { type: Number, default: null },
    "form_id": { type: Number, default: null },
    "module": { type: String, default: null },
    "module_id": { type: String, default: null },
    "form_data": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const CustomFieldGroup = createKiviModel(
  "CustomFieldGroup",
  "custom_field_groups",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "model": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const CustomField = createKiviModel(
  "CustomField",
  "custom_fields",
  {
    "id": { type: Number, default: null },
    "custom_field_group_id": { type: Number, default: null },
    "label": { type: String, default: null },
    "name": { type: String, default: null },
    "type": { type: String, default: null },
    "required": { type: Number, default: null },
    "values": { type: String, default: null },
    "is_export": { type: Number, default: null },
    "visible": { type: String, default: null },
    "is_view": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const CustomFieldData = createKiviModel(
  "CustomFieldData",
  "custom_fields_data",
  {
    "id": { type: Number, default: null },
    "custom_field_id": { type: Number, default: null },
    "model_id": { type: Number, default: null },
    "model": { type: String, default: null },
    "value": { type: String, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

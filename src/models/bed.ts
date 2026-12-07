import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const BedType = createKiviModel(
  "BedType",
  "bed_type",
  {
    "id": { type: Number, default: null },
    "type": { type: String, default: null },
    "description": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const BedMaster = createKiviModel(
  "BedMaster",
  "bed_master",
  {
    "id": { type: Number, default: null },
    "bed": { type: String, default: null },
    "bed_type_id": { type: Number, default: null },
    "charges": { type: Number, default: null },
    "capacity": { type: Number, default: null },
    "description": { type: String, default: null },
    "status": { type: Number, default: null },
    "clinic_admin_id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "is_under_maintenance": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const BedAllocation = createKiviModel(
  "BedAllocation",
  "bed_allocations",
  {
    "id": { type: Number, default: null },
    "patient_id": { type: Number, default: null },
    "clinic_id": { type: Number, default: null },
    "clinic_admin_id": { type: Number, default: null },
    "encounter_id": { type: Number, default: null },
    "bed_master_id": { type: Number, default: null },
    "bed_type_id": { type: Number, default: null },
    "assign_date": { type: Schema.Types.Mixed, default: null },
    "discharge_date": { type: Schema.Types.Mixed, default: null },
    "status": { type: Number, default: null },
    "description": { type: String, default: null },
    "temperature": { type: String, default: null },
    "symptoms": { type: String, default: null },
    "notes": { type: String, default: null },
    "bed_payment_status": { type: Number, default: null },
    "charge": { type: Number, default: null },
    "per_bed_charge": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"encounter_id":1}},{"fields":{"patient_id":1}},{"fields":{"bed_master_id":1}}]
);

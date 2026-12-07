import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const Setting = createKiviModel(
  "Setting",
  "settings",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "val": { type: String, default: null },
    "type": { type: String, default: null },
    "datatype": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"name":1}}]
);

export const Constant = createKiviModel(
  "Constant",
  "constants",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "type": { type: String, default: null },
    "value": { type: String, default: null },
    "sequence": { type: Number, default: null },
    "sub_type": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"type":1}}]
);

export const Media = createKiviModel(
  "Media",
  "media",
  {
    "id": { type: Number, default: null },
    "model_type": { type: String, default: null },
    "model_id": { type: Number, default: null },
    "uuid": { type: String, default: null },
    "collection_name": { type: String, default: null },
    "name": { type: String, default: null },
    "file_name": { type: String, default: null },
    "mime_type": { type: String, default: null },
    "disk": { type: String, default: null },
    "conversions_disk": { type: String, default: null },
    "size": { type: Number, default: null },
    "manipulations": { type: String, default: null },
    "custom_properties": { type: String, default: null },
    "generated_conversions": { type: String, default: null },
    "responsive_images": { type: String, default: null },
    "order_column": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  [{"fields":{"model_id":1,"model_type":1,"collection_name":1}}]
);

export const ActivityLog = createKiviModel(
  "ActivityLog",
  "activity_log",
  {
    "id": { type: Number, default: null },
    "log_name": { type: String, default: null },
    "description": { type: String, default: null },
    "subject_type": { type: String, default: null },
    "subject_id": { type: Number, default: null },
    "event": { type: String, default: null },
    "causer_type": { type: String, default: null },
    "causer_id": { type: Number, default: null },
    "properties": { type: String, default: null },
    "batch_uuid": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Plugin = createKiviModel(
  "Plugin",
  "plugins",
  {
    "id": { type: Number, default: null },
    "plugin_name": { type: String, default: null },
    "description": { type: String, default: null },
    "filename": { type: String, default: null },
    "status": { type: Number, default: null },
    "old_plugin_id": { type: String, default: null },
    "version": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ModuleRecord = createKiviModel(
  "ModuleRecord",
  "modules",
  {
    "id": { type: Number, default: null },
    "module_name": { type: String, default: null },
    "description": { type: String, default: null },
    "more_permission": { type: String, default: null },
    "status": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "is_custom_permission": { type: Number, default: null },
  },
  []
);

export const MigrationRecord = createKiviModel(
  "MigrationRecord",
  "migrations",
  {
    "id": { type: Number, default: null },
    "migration": { type: String, default: null },
    "batch": { type: Number, default: null },
  },
  []
);

export const JobRecord = createKiviModel(
  "JobRecord",
  "jobs",
  {
    "id": { type: Number, default: null },
    "queue": { type: String, default: null },
    "payload": { type: String, default: null },
    "attempts": { type: Number, default: null },
    "reserved_at": { type: Number, default: null },
    "available_at": { type: Number, default: null },
    "created_at": { type: Date, default: null },
  },
  []
);

export const FailedJob = createKiviModel(
  "FailedJob",
  "failed_jobs",
  {
    "id": { type: Number, default: null },
    "uuid": { type: String, default: null },
    "connection": { type: String, default: null },
    "queue": { type: String, default: null },
    "payload": { type: String, default: null },
    "exception": { type: String, default: null },
    "failed_at": { type: Schema.Types.Mixed, default: null },
  },
  []
);

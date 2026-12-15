import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const FrontendSetting = createKiviModel(
  "FrontendSetting",
  "frontend_settings",
  {
    "id": { type: Number, default: null },
    "type": { type: String, default: null },
    "key": { type: String, default: null },
    "status": { type: Number, default: null },
    "value": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
  },
  [{"fields":{"key":1}}]
);

export const Page = createKiviModel(
  "Page",
  "pages",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "slug": { type: String, default: null },
    "sequence": { type: Number, default: null },
    "description": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"slug":1}}]
);

export const Blog = createKiviModel(
  "Blog",
  "blogs",
  {
    "id": { type: Number, default: null },
    "title": { type: String, default: null },
    "description": { type: String, default: null },
    "author_id": { type: Number, default: null },
    "total_views": { type: Number, default: null },
    "status": { type: Number, default: null },
    "is_featured": { type: Number, default: null },
    "tags": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Faq = createKiviModel(
  "Faq",
  "faqs",
  {
    "id": { type: Number, default: null },
    "question": { type: String, default: null },
    "answer": { type: String, default: null },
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

export const Slider = createKiviModel(
  "Slider",
  "sliders",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "link": { type: String, default: null },
    "type": { type: String, default: null },
    "link_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Incidence = createKiviModel(
  "Incidence",
  "incidences",
  {
    "id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "profile_image": { type: String, default: null },
    "title": { type: String, default: null },
    "description": { type: String, default: null },
    "phone": { type: String, default: null },
    "email": { type: String, default: null },
    "status": { type: Number, default: null },
    "incident_date": { type: Schema.Types.Mixed, default: null },
    "incident_type": { type: Number, default: null },
    "reply": { type: String, default: null },
    "incident_closed_date": { type: Schema.Types.Mixed, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const AppOnboardScreen = createKiviModel(
  "AppOnboardScreen",
  "app_onboard_screens",
  {
    "id": { type: Number, default: null },
    "title": { type: String, default: null },
    "sub_title": { type: String, default: null },
    "image": { type: String, default: null },
    "file_url": { type: String, default: null },
    "type": { type: String, default: "USER" },
    "sort_order": { type: Number, default: 0 },
    "status": { type: Number, default: 1 },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  [{ "fields": { "type": 1, "status": 1, "sort_order": 1 } }]
);

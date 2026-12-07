import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const Notification = createKiviModel(
  "Notification",
  "notifications",
  {
    "id": { type: String, default: null },
    "type": { type: String, default: null },
    "notifiable_type": { type: String, default: null },
    "notifiable_id": { type: Number, default: null },
    "data": { type: String, default: null },
    "read_at": { type: Schema.Types.Mixed, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  [{"fields":{"notifiable_id":1,"read_at":1}}]
);

export const NotificationTemplate = createKiviModel(
  "NotificationTemplate",
  "notification_templates",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "label": { type: String, default: null },
    "description": { type: String, default: null },
    "type": { type: String, default: null },
    "to": { type: String, default: null },
    "bcc": { type: String, default: null },
    "cc": { type: String, default: null },
    "status": { type: Number, default: null },
    "channels": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const NotificationTemplateContentMapping = createKiviModel(
  "NotificationTemplateContentMapping",
  "notification_template_content_mapping",
  {
    "id": { type: Number, default: null },
    "template_id": { type: Number, default: null },
    "language": { type: String, default: null },
    "template_detail": { type: String, default: null },
    "subject": { type: String, default: null },
    "notification_message": { type: String, default: null },
    "notification_link": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
    "user_type": { type: String, default: null },
    "mail_template_detail": { type: String, default: null },
    "mail_subject": { type: String, default: null },
    "sms_template_detail": { type: String, default: null },
    "sms_subject": { type: String, default: null },
    "whatsapp_template_detail": { type: String, default: null },
    "whatsapp_subject": { type: String, default: null },
  },
  []
);

export const WebhookCall = createKiviModel(
  "WebhookCall",
  "webhook_calls",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "url": { type: String, default: null },
    "headers": { type: String, default: null },
    "payload": { type: String, default: null },
    "exception": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

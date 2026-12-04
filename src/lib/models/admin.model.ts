import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IAdminRole extends Document {
  _id: Types.ObjectId;
  admin_id?: Types.ObjectId | null;
  name: string;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AdminRoleSchema = new Schema<IAdminRole>(
  {
    admin_id: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    name: { type: String, required: true, unique: true, trim: true },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const AdminRole: Model<IAdminRole> =
  mongoose.models.AdminRole ||
  mongoose.model<IAdminRole>("AdminRole", AdminRoleSchema);

export interface IAdminRolePermission extends Document {
  _id: Types.ObjectId;
  admin_role_id: Types.ObjectId;
  admin_id?: Types.ObjectId | null;
  name: string;
  slug: string;
  status: boolean;
  permissions: Array<{
    route: string;
    title?: string;
    last_edit_by?: Types.ObjectId;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const AdminRolePermissionSchema = new Schema<IAdminRolePermission>(
  {
    admin_role_id: { type: Schema.Types.ObjectId, ref: "AdminRole", required: true, index: true },
    admin_id: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true },
    status: { type: Boolean, default: true },
    permissions: [
      {
        route: { type: String, required: true },
        title: { type: String, default: "" },
        last_edit_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
      },
    ],
  },
  { timestamps: true }
);

export const AdminRolePermission: Model<IAdminRolePermission> =
  mongoose.models.AdminRolePermission ||
  mongoose.model<IAdminRolePermission>("AdminRolePermission", AdminRolePermissionSchema);

export interface IAdmin extends Document {
  _id: Types.ObjectId;
  firstname: string;
  lastname: string;
  username: string;
  user_type: string;
  email: string;
  password: string;
  image?: string | null;
  mobile_code?: string | null;
  phone?: string | null;
  country?: string | null;
  city?: string | null;
  state?: string | null;
  zip_postal?: string | null;
  address?: string | null;
  status: boolean;
  last_logged_in?: Date | null;
  last_logged_out?: Date | null;
  login_status: boolean;
  notification_clear_at?: Date | null;
  two_factor_verified: boolean;
  two_factor_status: boolean;
  two_factor_secret?: string | null;
  role_ids: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const AdminSchema = new Schema<IAdmin>(
  {
    firstname: { type: String, required: true, trim: true },
    lastname: { type: String, default: "", trim: true },
    username: { type: String, required: true, unique: true, index: true, trim: true },
    user_type: { type: String, default: "ADMIN" },
    email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    image: { type: String, default: null },
    mobile_code: { type: String, default: null },
    phone: { type: String, default: null, index: true },
    country: { type: String, default: null },
    city: { type: String, default: null },
    state: { type: String, default: null },
    zip_postal: { type: String, default: null },
    address: { type: String, default: null },
    status: { type: Boolean, default: true },
    last_logged_in: { type: Date, default: null },
    last_logged_out: { type: Date, default: null },
    login_status: { type: Boolean, default: false },
    notification_clear_at: { type: Date, default: null },
    two_factor_verified: { type: Boolean, default: false },
    two_factor_status: { type: Boolean, default: false },
    two_factor_secret: { type: String, default: null },
    role_ids: [{ type: Schema.Types.ObjectId, ref: "AdminRole" }],
  },
  { timestamps: true }
);

export const Admin: Model<IAdmin> =
  mongoose.models.Admin || mongoose.model<IAdmin>("Admin", AdminSchema);

export interface IAdminPasswordReset extends Document {
  email: string;
  token: string;
  createdAt: Date;
}

const AdminPasswordResetSchema = new Schema<IAdminPasswordReset>(
  {
    email: { type: String, required: true, index: true },
    token: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);
AdminPasswordResetSchema.index({ createdAt: 1 }, { expireAfterSeconds: 3600 });

export const AdminPasswordReset: Model<IAdminPasswordReset> =
  mongoose.models.AdminPasswordReset ||
  mongoose.model<IAdminPasswordReset>("AdminPasswordReset", AdminPasswordResetSchema);

export interface IAdminLoginLog extends Document {
  admin_id: Types.ObjectId;
  ip?: string;
  mac?: string;
  city?: string;
  country?: string;
  longitude?: string;
  latitude?: string;
  browser?: string;
  os?: string;
  timezone?: string;
  createdAt: Date;
}

const AdminLoginLogSchema = new Schema<IAdminLoginLog>(
  {
    admin_id: { type: Schema.Types.ObjectId, ref: "Admin", required: true, index: true },
    ip: { type: String, default: null },
    mac: { type: String, default: null },
    city: { type: String, default: null },
    country: { type: String, default: null },
    longitude: { type: String, default: null },
    latitude: { type: String, default: null },
    browser: { type: String, default: null },
    os: { type: String, default: null },
    timezone: { type: String, default: null },
  },
  { timestamps: true }
);

export const AdminLoginLog: Model<IAdminLoginLog> =
  mongoose.models.AdminLoginLog ||
  mongoose.model<IAdminLoginLog>("AdminLoginLog", AdminLoginLogSchema);

export interface IAdminNotification extends Document {
  admin_id?: Types.ObjectId | null;
  type: string;
  message: {
    title?: string;
    time?: string;
    image?: string;
    [key: string]: unknown;
  };
  createdAt: Date;
}

const AdminNotificationSchema = new Schema<IAdminNotification>(
  {
    admin_id: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
    type: { type: String, default: "SIDE_NAV" },
    message: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

AdminNotificationSchema.index({ createdAt: -1 });

export const AdminNotification: Model<IAdminNotification> =
  mongoose.models.AdminNotification ||
  mongoose.model<IAdminNotification>("AdminNotification", AdminNotificationSchema);

export interface IPushNotificationRecord extends Document {
  user_ids?: string;
  device_ids?: string;
  method: string;
  response?: Record<string, unknown>;
  message?: {
    title?: string;
    body?: string;
    icon?: string;
  };
  send_by?: Types.ObjectId;
  createdAt: Date;
}

const PushNotificationRecordSchema = new Schema<IPushNotificationRecord>(
  {
    user_ids: { type: String, default: null },
    device_ids: { type: String, default: null },
    method: { type: String, default: "pusher" },
    response: { type: Schema.Types.Mixed, default: null },
    message: { type: Schema.Types.Mixed, default: null },
    send_by: { type: Schema.Types.ObjectId, ref: "Admin", default: null },
  },
  { timestamps: true }
);

export const PushNotificationRecord: Model<IPushNotificationRecord> =
  mongoose.models.PushNotificationRecord ||
  mongoose.model<IPushNotificationRecord>(
    "PushNotificationRecord",
    PushNotificationRecordSchema
  );

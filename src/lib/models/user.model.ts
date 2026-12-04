import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IAddress {
  country?: string;
  state?: string;
  city?: string;
  zip?: string;
  address?: string;
}

export interface IUser extends Document {
  _id: Types.ObjectId;
  firstname: string;
  lastname?: string;
  username: string;
  email: string;
  mobile_code?: string;
  mobile?: string;
  full_mobile?: string;
  password: string;
  referral_id?: Types.ObjectId | null;
  image?: string | null;
  status: boolean;
  address?: IAddress;
  email_verified: boolean;
  sms_verified: boolean;
  kyc_verified: number;
  kyc_data?: Record<string, unknown> | null;
  ver_code?: number | null;
  ver_code_send_at?: Date | null;
  two_factor_verified: boolean;
  two_factor_status: boolean;
  two_factor_secret?: string | null;
  email_verified_at?: Date | null;
  deleted_at?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const AddressSchema = new Schema<IAddress>(
  {
    country: { type: String, default: "" },
    state: { type: String, default: "" },
    city: { type: String, default: "" },
    zip: { type: String, default: "" },
    address: { type: String, default: "" },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    firstname: { type: String, required: true, trim: true },
    lastname: { type: String, default: "", trim: true },
    username: { type: String, required: true, unique: true, index: true, trim: true },
    email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    mobile_code: { type: String, default: null },
    mobile: { type: String, default: null, index: true },
    full_mobile: { type: String, default: undefined, unique: true, sparse: true },
    password: { type: String, required: true, select: false },
    referral_id: { type: Schema.Types.ObjectId, ref: "User", default: null },
    image: { type: String, default: null },
    status: { type: Boolean, default: true },
    address: { type: AddressSchema, default: () => ({}) },
    email_verified: { type: Boolean, default: false },
    sms_verified: { type: Boolean, default: false },
    kyc_verified: { type: Number, default: 0 },
    kyc_data: { type: Schema.Types.Mixed, default: null },
    ver_code: { type: Number, default: null },
    ver_code_send_at: { type: Date, default: null },
    two_factor_verified: { type: Boolean, default: false },
    two_factor_status: { type: Boolean, default: false },
    two_factor_secret: { type: String, default: null },
    email_verified_at: { type: Date, default: null },
    deleted_at: { type: Date, default: null },
  },
  { timestamps: true }
);

export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", UserSchema);

// User Authorization (Email OTP)
export interface IUserAuthorization extends Document {
  user_id: Types.ObjectId;
  code: number;
  token: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserAuthorizationSchema = new Schema<IUserAuthorization>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    code: { type: Number, required: true },
    token: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);
UserAuthorizationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

export const UserAuthorization: Model<IUserAuthorization> =
  mongoose.models.UserAuthorization ||
  mongoose.model<IUserAuthorization>("UserAuthorization", UserAuthorizationSchema);

// User Password Reset
export interface IUserPasswordReset extends Document {
  user_id: Types.ObjectId;
  email?: string;
  code: number;
  token: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserPasswordResetSchema = new Schema<IUserPasswordReset>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    email: { type: String, default: null },
    code: { type: Number, required: true },
    token: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);
UserPasswordResetSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

export const UserPasswordReset: Model<IUserPasswordReset> =
  mongoose.models.UserPasswordReset ||
  mongoose.model<IUserPasswordReset>("UserPasswordReset", UserPasswordResetSchema);

// User Login Log
export interface IUserLoginLog extends Document {
  user_id: Types.ObjectId;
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

const UserLoginLogSchema = new Schema<IUserLoginLog>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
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

export const UserLoginLog: Model<IUserLoginLog> =
  mongoose.models.UserLoginLog ||
  mongoose.model<IUserLoginLog>("UserLoginLog", UserLoginLogSchema);

// User Mail Log
export interface IUserMailLog extends Document {
  user_id: Types.ObjectId;
  method?: string;
  subject: string;
  message: string;
  createdAt: Date;
}

const UserMailLogSchema = new Schema<IUserMailLog>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    method: { type: String, default: "SMTP" },
    subject: { type: String, required: true },
    message: { type: String, required: true },
  },
  { timestamps: true }
);

export const UserMailLog: Model<IUserMailLog> =
  mongoose.models.UserMailLog ||
  mongoose.model<IUserMailLog>("UserMailLog", UserMailLogSchema);

// User Notification
export interface IUserNotification extends Document {
  user_id: Types.ObjectId;
  message: {
    title?: string;
    doctor?: string;
    date?: string;
    from_time?: string;
    to_time?: string;
    success?: string;
    [key: string]: unknown;
  };
  createdAt: Date;
}

const UserNotificationSchema = new Schema<IUserNotification>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    message: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

UserNotificationSchema.index({ user_id: 1, createdAt: -1 });

export const UserNotification: Model<IUserNotification> =
  mongoose.models.UserNotification ||
  mongoose.model<IUserNotification>("UserNotification", UserNotificationSchema);

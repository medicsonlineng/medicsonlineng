import mongoose, { Schema, Document, Model, Types } from "mongoose";
import { IAddress } from "./user.model";

export interface IDynamicFieldSubmission {
  type: string;
  label: string;
  name: string;
  required: boolean;
  validation?: {
    max?: number | string;
    min?: number | string;
    mimes?: string[];
    options?: string[];
    required?: boolean;
  };
  value?: string | string[] | null;
}

export interface IHospital extends Document {
  _id: Types.ObjectId;
  hospital_name: string;
  username: string;
  email: string;
  mobile_code?: string | null;
  mobile?: string | null;
  full_mobile?: string | null;
  password: string;
  referral_id?: Types.ObjectId | null;
  image?: string | null;
  status: boolean;
  address?: IAddress;
  email_verified: boolean;
  sms_verified: boolean;
  kyc_verified: number; // 0=Default, 1=Approved, 2=Pending, 3=Rejected
  ver_code?: number | null;
  ver_code_send_at?: Date | null;
  two_factor_verified: boolean;
  two_factor_status: boolean;
  two_factor_secret?: string | null;
  email_verified_at?: Date | null;
  kyc_data?: {
    data: IDynamicFieldSubmission[];
    reject_reason?: string | null;
    submitted_at?: Date | null;
  } | null;
  deleted_at?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const HospitalSchema = new Schema<IHospital>(
  {
    hospital_name: { type: String, required: true, trim: true },
    username: { type: String, required: true, unique: true, index: true, trim: true },
    email: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    mobile_code: { type: String, default: null },
    mobile: { type: String, default: null, index: true },
    full_mobile: { type: String, default: undefined, unique: true, sparse: true },
    password: { type: String, required: true, select: false },
    referral_id: { type: Schema.Types.ObjectId, ref: "Hospital", default: null },
    image: { type: String, default: null },
    status: { type: Boolean, default: true },
    address: {
      type: {
        country: { type: String, default: "" },
        state: { type: String, default: "" },
        city: { type: String, default: "" },
        zip: { type: String, default: "" },
        address: { type: String, default: "" },
      },
      default: () => ({}),
    },
    email_verified: { type: Boolean, default: false },
    sms_verified: { type: Boolean, default: false },
    kyc_verified: { type: Number, default: 0 },
    ver_code: { type: Number, default: null },
    ver_code_send_at: { type: Date, default: null },
    two_factor_verified: { type: Boolean, default: false },
    two_factor_status: { type: Boolean, default: false },
    two_factor_secret: { type: String, default: null },
    email_verified_at: { type: Date, default: null },
    kyc_data: { type: Schema.Types.Mixed, default: null },
    deleted_at: { type: Date, default: null },
  },
  { timestamps: true }
);

export const Hospital: Model<IHospital> =
  mongoose.models.Hospital ||
  mongoose.model<IHospital>("Hospital", HospitalSchema);

export interface IHospitalAuthorization extends Document {
  hospital_id: Types.ObjectId;
  code: number;
  token: string;
  createdAt: Date;
}

const HospitalAuthorizationSchema = new Schema<IHospitalAuthorization>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    code: { type: Number, required: true },
    token: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);
HospitalAuthorizationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

export const HospitalAuthorization: Model<IHospitalAuthorization> =
  mongoose.models.HospitalAuthorization ||
  mongoose.model<IHospitalAuthorization>(
    "HospitalAuthorization",
    HospitalAuthorizationSchema
  );

export interface IHospitalPasswordReset extends Document {
  hospital_id: Types.ObjectId;
  email?: string;
  code: number;
  token: string;
  createdAt: Date;
}

const HospitalPasswordResetSchema = new Schema<IHospitalPasswordReset>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    email: { type: String, default: null },
    code: { type: Number, required: true },
    token: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);
HospitalPasswordResetSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

export const HospitalPasswordReset: Model<IHospitalPasswordReset> =
  mongoose.models.HospitalPasswordReset ||
  mongoose.model<IHospitalPasswordReset>(
    "HospitalPasswordReset",
    HospitalPasswordResetSchema
  );

export interface IHospitalLoginLog extends Document {
  hospital_id: Types.ObjectId;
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

const HospitalLoginLogSchema = new Schema<IHospitalLoginLog>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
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

export const HospitalLoginLog: Model<IHospitalLoginLog> =
  mongoose.models.HospitalLoginLog ||
  mongoose.model<IHospitalLoginLog>("HospitalLoginLog", HospitalLoginLogSchema);

export interface IHospitalMailLog extends Document {
  hospital_id: Types.ObjectId;
  method?: string;
  subject: string;
  message: string;
  createdAt: Date;
}

const HospitalMailLogSchema = new Schema<IHospitalMailLog>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    method: { type: String, default: "SMTP" },
    subject: { type: String, required: true },
    message: { type: String, required: true },
  },
  { timestamps: true }
);

export const HospitalMailLog: Model<IHospitalMailLog> =
  mongoose.models.HospitalMailLog ||
  mongoose.model<IHospitalMailLog>("HospitalMailLog", HospitalMailLogSchema);

export interface IHospitalWallet extends Document {
  _id: Types.ObjectId;
  hospital_id: Types.ObjectId;
  currency_id: Types.ObjectId;
  balance: number;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const HospitalWalletSchema = new Schema<IHospitalWallet>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    currency_id: { type: Schema.Types.ObjectId, ref: "Currency", required: true },
    balance: { type: Number, default: 0 },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);
HospitalWalletSchema.index({ hospital_id: 1, currency_id: 1 }, { unique: true });

export const HospitalWallet: Model<IHospitalWallet> =
  mongoose.models.HospitalWallet ||
  mongoose.model<IHospitalWallet>("HospitalWallet", HospitalWalletSchema);

export interface IHospitalOfflineWallet extends Document {
  _id: Types.ObjectId;
  hospital_id: Types.ObjectId;
  balance: number;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const HospitalOfflineWalletSchema = new Schema<IHospitalOfflineWallet>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, unique: true },
    balance: { type: Number, default: 0 },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const HospitalOfflineWallet: Model<IHospitalOfflineWallet> =
  mongoose.models.HospitalOfflineWallet ||
  mongoose.model<IHospitalOfflineWallet>(
    "HospitalOfflineWallet",
    HospitalOfflineWalletSchema
  );

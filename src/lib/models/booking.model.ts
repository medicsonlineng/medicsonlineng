import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IBookingTempData extends Document {
  _id: Types.ObjectId;
  doctor_id?: Types.ObjectId | null;
  user_id: Types.ObjectId;
  schedule_id?: Types.ObjectId | null;
  slug: string;
  uuid: string;
  data: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const BookingTempDataSchema = new Schema<IBookingTempData>(
  {
    doctor_id: { type: Schema.Types.ObjectId, ref: "Doctor", default: null },
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    schedule_id: { type: Schema.Types.ObjectId, ref: "DoctorSchedule", default: null },
    slug: { type: String, required: true },
    uuid: { type: String, required: true, unique: true },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);
BookingTempDataSchema.index({ createdAt: 1 }, { expireAfterSeconds: 20000 });

export const BookingTempData: Model<IBookingTempData> =
  mongoose.models.BookingTempData ||
  mongoose.model<IBookingTempData>("BookingTempData", BookingTempDataSchema);

export interface IDoctorBooking extends Document {
  _id: Types.ObjectId;
  doctor_id: Types.ObjectId;
  schedule_id: Types.ObjectId;
  user_id?: Types.ObjectId | null;
  hospital_id?: Types.ObjectId | null;
  booking_data: Record<string, unknown>;
  payment_gateway_currency_id?: Types.ObjectId | null;
  trx_id: string;
  booking_exp_seconds: number;
  date: string; // "YYYY-MM-DD"
  payment_method: string;
  slug: string;
  uuid: string;
  total_charge: number;
  price: number;
  coupon_code?: string | null;
  discount_amount?: number;
  payable_price: number;
  gateway_payable_price?: number | null;
  message?: string | null;
  type: "cash" | "online";
  payment_currency?: string | null;
  remark?: string | null;
  details?: Record<string, unknown> | null;
  status: number; // 1=Success, 2=Pending, 3=Hold, 4=Rejected/Canceled, 5=Waiting
  reject_reason?: string | null;
  canceled_by?: "patient" | "hospital" | "admin" | null;
  canceled_at?: Date | null;
  reviewed?: boolean;
  callback_ref?: string | null;
  prescription?: {
    file?: string | null;
    original_name?: string | null;
    notes?: string | null;
    uploaded_by?: string | null;
    uploaded_at?: Date | null;
  } | null;
  device?: {
    ip?: string;
    city?: string;
    country?: string;
    longitude?: string;
    latitude?: string;
    browser?: string;
    os?: string;
    timezone?: string;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

const DoctorBookingSchema = new Schema<IDoctorBooking>(
  {
    doctor_id: { type: Schema.Types.ObjectId, ref: "Doctor", required: true, index: true },
    schedule_id: { type: Schema.Types.ObjectId, ref: "DoctorSchedule", required: true, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", default: null, index: true },
    booking_data: { type: Schema.Types.Mixed, required: true },
    payment_gateway_currency_id: {
      type: Schema.Types.ObjectId,
      ref: "PaymentGatewayCurrency",
      default: null,
    },
    trx_id: { type: String, required: true, unique: true, index: true },
    booking_exp_seconds: { type: Number, default: 600 },
    date: { type: String, required: true, index: true },
    payment_method: { type: String, default: "cash" },
    slug: { type: String, required: true },
    uuid: { type: String, required: true, unique: true },
    total_charge: { type: Number, default: 0 },
    price: { type: Number, default: 0 },
    coupon_code: { type: String, default: null },
    discount_amount: { type: Number, default: 0 },
    payable_price: { type: Number, default: 0 },
    gateway_payable_price: { type: Number, default: null },
    message: { type: String, default: null },
    type: { type: String, enum: ["cash", "online"], default: "cash" },
    payment_currency: { type: String, default: null },
    remark: { type: String, default: null },
    details: { type: Schema.Types.Mixed, default: null },
    status: { type: Number, default: 2, index: true },
    reject_reason: { type: String, default: null },
    canceled_by: { type: String, enum: ["patient", "hospital", "admin", null], default: null },
    canceled_at: { type: Date, default: null },
    reviewed: { type: Boolean, default: false },
    callback_ref: { type: String, default: null, index: true },
    prescription: { type: Schema.Types.Mixed, default: null },
    device: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);
DoctorBookingSchema.index({ doctor_id: 1, schedule_id: 1, date: 1 });
DoctorBookingSchema.index({ hospital_id: 1, createdAt: -1 });
DoctorBookingSchema.index({ user_id: 1, createdAt: -1 });
DoctorBookingSchema.index({ status: 1, createdAt: -1 });

export const DoctorBooking: Model<IDoctorBooking> =
  mongoose.models.DoctorBooking ||
  mongoose.model<IDoctorBooking>("DoctorBooking", DoctorBookingSchema);

export interface IServiceBooking extends Document {
  _id: Types.ObjectId;
  booking_type?: "home-service" | "health-package";
  health_package_id?: Types.ObjectId | null;
  user_id?: Types.ObjectId | null;
  hospital_id?: Types.ObjectId | null;
  booking_data: Record<string, unknown>;
  payment_gateway_currency_id?: Types.ObjectId | null;
  trx_id: string;
  booking_exp_seconds: number;
  date: string;
  payment_method: string;
  slug: string;
  uuid: string;
  price: number;
  total_charge?: number | null;
  coupon_code?: string | null;
  discount_amount?: number;
  payable_price?: number | null;
  gateway_payable_price?: number | null;
  payment_currency?: string | null;
  message?: string | null;
  type: string;
  remark?: string | null;
  details?: Record<string, unknown> | null;
  reject_reason?: string | null;
  canceled_by?: "patient" | "hospital" | "admin" | null;
  canceled_at?: Date | null;
  callback_ref?: string | null;
  device?: {
    ip?: string;
    city?: string;
    country?: string;
    longitude?: string;
    latitude?: string;
    browser?: string;
    os?: string;
    timezone?: string;
  } | null;
  status: number; // 1=Success, 2=Pending, 4=Rejected/Canceled
  createdAt: Date;
  updatedAt: Date;
}

const ServiceBookingSchema = new Schema<IServiceBooking>(
  {
    booking_type: {
      type: String,
      enum: ["home-service", "health-package"],
      default: "home-service",
      index: true,
    },
    health_package_id: {
      type: Schema.Types.ObjectId,
      ref: "HealthPackage",
      default: null,
      index: true,
    },
    user_id: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", default: null, index: true },
    booking_data: { type: Schema.Types.Mixed, required: true },
    payment_gateway_currency_id: {
      type: Schema.Types.ObjectId,
      ref: "PaymentGatewayCurrency",
      default: null,
    },
    trx_id: { type: String, required: true, unique: true, index: true },
    booking_exp_seconds: { type: Number, default: 600 },
    date: { type: String, required: true, index: true },
    payment_method: { type: String, default: "cash" },
    slug: { type: String, required: true },
    uuid: { type: String, required: true, unique: true },
    price: { type: Number, default: 0 },
    total_charge: { type: Number, default: 0 },
    coupon_code: { type: String, default: null },
    discount_amount: { type: Number, default: 0 },
    payable_price: { type: Number, default: 0 },
    gateway_payable_price: { type: Number, default: null },
    payment_currency: { type: String, default: null },
    message: { type: String, default: null },
    type: { type: String, default: "cash" },
    remark: { type: String, default: "cash" },
    details: { type: Schema.Types.Mixed, default: null },
    reject_reason: { type: String, default: null },
    canceled_by: { type: String, enum: ["patient", "hospital", "admin", null], default: null },
    canceled_at: { type: Date, default: null },
    callback_ref: { type: String, default: null, index: true },
    device: { type: Schema.Types.Mixed, default: null },
    status: { type: Number, default: 2, index: true },
  },
  { timestamps: true }
);

ServiceBookingSchema.index({ hospital_id: 1, createdAt: -1 });
ServiceBookingSchema.index({ user_id: 1, createdAt: -1 });
ServiceBookingSchema.index({ hospital_id: 1, date: 1, status: 1 });

export const ServiceBooking: Model<IServiceBooking> =
  mongoose.models.ServiceBooking ||
  mongoose.model<IServiceBooking>("ServiceBooking", ServiceBookingSchema);

export interface ITransaction extends Document {
  _id: Types.ObjectId;
  type: "payment-method" | "MONEY-OUT" | "WITHDRAW" | "ADD-SUBTRACT-BALANCE" | "COMMISSION-SETTLEMENT";
  trx_id: string;
  user_type?: "USER" | "ADMIN" | "HOSPITAL" | null;
  user_id?: Types.ObjectId | null;
  hospital_id?: Types.ObjectId | null;
  wallet_id?: Types.ObjectId | null;
  payment_gateway_currency_id?: Types.ObjectId | null;
  request_amount: number;
  request_currency: string;
  exchange_rate?: number | null;
  percent_charge?: number | null;
  fixed_charge?: number | null;
  total_charge?: number | null;
  total_payable?: number | null;
  receive_amount?: number | null;
  receiver_type?: "USER" | "ADMIN" | null;
  receiver_id?: Types.ObjectId | null;
  available_balance: number;
  payment_currency?: string | null;
  remark?: string | null;
  details?: Record<string, unknown> | null;
  status: number; // 1=Success, 2=Pending, 3=Hold, 4=Rejected, 5=Waiting
  reject_reason?: string | null;
  callback_ref?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    type: {
      type: String,
      enum: ["payment-method", "MONEY-OUT", "WITHDRAW", "ADD-SUBTRACT-BALANCE", "COMMISSION-SETTLEMENT"],
      required: true,
      index: true,
    },
    trx_id: { type: String, required: true, unique: true, index: true },
    user_type: { type: String, enum: ["USER", "ADMIN", "HOSPITAL", null], default: null },
    user_id: { type: Schema.Types.ObjectId, ref: "User", default: null, index: true },
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", default: null, index: true },
    wallet_id: { type: Schema.Types.ObjectId, ref: "HospitalWallet", default: null },
    payment_gateway_currency_id: {
      type: Schema.Types.ObjectId,
      ref: "PaymentGatewayCurrency",
      default: null,
    },
    request_amount: { type: Number, required: true, default: 0 },
    request_currency: { type: String, required: true, default: "NGN" },
    exchange_rate: { type: Number, default: 1 },
    percent_charge: { type: Number, default: 0 },
    fixed_charge: { type: Number, default: 0 },
    total_charge: { type: Number, default: 0 },
    total_payable: { type: Number, default: 0 },
    receive_amount: { type: Number, default: 0 },
    receiver_type: { type: String, enum: ["USER", "ADMIN", null], default: null },
    receiver_id: { type: Schema.Types.ObjectId, default: null },
    available_balance: { type: Number, default: 0 },
    payment_currency: { type: String, default: null },
    remark: { type: String, default: null },
    details: { type: Schema.Types.Mixed, default: null },
    status: { type: Number, default: 2, index: true },
    reject_reason: { type: String, default: null },
    callback_ref: { type: String, default: null, index: true },
  },
  { timestamps: true }
);

TransactionSchema.index({ hospital_id: 1, type: 1, createdAt: -1 });
TransactionSchema.index({ type: 1, status: 1, createdAt: -1 });

export const Transaction: Model<ITransaction> =
  mongoose.models.Transaction ||
  mongoose.model<ITransaction>("Transaction", TransactionSchema);

export interface ITemporaryData extends Document {
  _id: Types.ObjectId;
  type: string;
  identifier: string;
  gateway_code?: string | null;
  currency_code?: string | null;
  data: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const TemporaryDataSchema = new Schema<ITemporaryData>(
  {
    type: { type: String, required: true, index: true },
    identifier: { type: String, required: true, unique: true, index: true },
    gateway_code: { type: String, default: null },
    currency_code: { type: String, default: null },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);
TemporaryDataSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7200 });

export const TemporaryData: Model<ITemporaryData> =
  mongoose.models.TemporaryData ||
  mongoose.model<ITemporaryData>("TemporaryData", TemporaryDataSchema);

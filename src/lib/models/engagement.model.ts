import mongoose, { Schema, Document, Model, Types } from "mongoose";

// ============================================================================
// 1. Doctor Reviews & Ratings (Figma Screens 11, 12, 13, 23, 29)
// ============================================================================
export interface IDoctorReview extends Document {
  _id: Types.ObjectId;
  user_id: Types.ObjectId;
  doctor_id: Types.ObjectId;
  hospital_id?: Types.ObjectId | null;
  booking_id?: Types.ObjectId | null;
  rating: number; // 1..5
  comment: string;
  recommend: boolean;
  status: boolean; // Admin moderation visibility flag
  createdAt: Date;
  updatedAt: Date;
}

const DoctorReviewSchema = new Schema<IDoctorReview>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    doctor_id: { type: Schema.Types.ObjectId, ref: "Doctor", required: true, index: true },
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", default: null, index: true },
    booking_id: { type: Schema.Types.ObjectId, ref: "DoctorBooking", default: null, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "", trim: true, maxlength: 1500 },
    recommend: { type: Boolean, default: true },
    status: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

DoctorReviewSchema.index({ doctor_id: 1, status: 1, createdAt: -1 });
DoctorReviewSchema.index(
  { user_id: 1, booking_id: 1 },
  { unique: true, partialFilterExpression: { booking_id: { $type: "objectId" } } }
);

export const DoctorReview: Model<IDoctorReview> =
  mongoose.models.DoctorReview ||
  mongoose.model<IDoctorReview>("DoctorReview", DoctorReviewSchema);

// ============================================================================
// 2. Promo / Coupon Codes (Figma Screen 16 & Admin Panel)
// ============================================================================
export interface ICoupon extends Document {
  _id: Types.ObjectId;
  code: string;
  title: string;
  type: "percent" | "fixed";
  value: number;
  min_amount: number;
  max_discount?: number | null;
  max_uses?: number | null; // null/0 = unlimited
  used_count: number;
  applies_to: "all" | "doctor" | "home-service" | "health-package";
  expires_at?: Date | null;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CouponSchema = new Schema<ICoupon>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    title: { type: String, default: "", trim: true },
    type: { type: String, enum: ["percent", "fixed"], default: "percent" },
    value: { type: Number, required: true, min: 0 },
    min_amount: { type: Number, default: 0, min: 0 },
    max_discount: { type: Number, default: null },
    max_uses: { type: Number, default: null },
    used_count: { type: Number, default: 0, min: 0 },
    applies_to: {
      type: String,
      enum: ["all", "doctor", "home-service", "health-package"],
      default: "all",
    },
    expires_at: { type: Date, default: null },
    status: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

export const Coupon: Model<ICoupon> =
  mongoose.models.Coupon || mongoose.model<ICoupon>("Coupon", CouponSchema);

// ============================================================================
// 3. Multi-Address Book — Nigeria-Ready (Figma Screens 16, 18, 24)
// ============================================================================
export interface IUserAddress extends Document {
  _id: Types.ObjectId;
  user_id: Types.ObjectId;
  label: string; // Home, Office, Family, Other
  name: string;
  phone: string;
  address1: string;
  address2?: string;
  area?: string;
  lga?: string;
  landmark?: string;
  city: string;
  state: string;
  postal_code?: string;
  is_default: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserAddressSchema = new Schema<IUserAddress>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    label: { type: String, default: "Home", trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address1: { type: String, required: true, trim: true },
    address2: { type: String, default: "", trim: true },
    area: { type: String, default: "", trim: true },
    lga: { type: String, default: "", trim: true },
    landmark: { type: String, default: "", trim: true },
    city: { type: String, default: "Lagos", trim: true },
    state: { type: String, default: "Lagos", trim: true },
    postal_code: { type: String, default: "", trim: true },
    is_default: { type: Boolean, default: false },
  },
  { timestamps: true }
);

UserAddressSchema.index({ user_id: 1, is_default: -1, createdAt: -1 });

export const UserAddress: Model<IUserAddress> =
  mongoose.models.UserAddress ||
  mongoose.model<IUserAddress>("UserAddress", UserAddressSchema);

// ============================================================================
// 4. Family Members Profiles (Figma Screens 04, 24)
// ============================================================================
export interface IFamilyMember extends Document {
  _id: Types.ObjectId;
  user_id: Types.ObjectId;
  name: string;
  relationship: string; // Spouse, Child, Parent, Sibling, Other
  gender: string; // male, female, others
  age: number;
  age_type: string; // Year, Month, Day
  phone?: string;
  blood_group?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const FamilyMemberSchema = new Schema<IFamilyMember>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true },
    relationship: { type: String, default: "Family", trim: true },
    gender: { type: String, default: "male", trim: true },
    age: { type: Number, required: true, min: 0, max: 150 },
    age_type: { type: String, default: "Year", trim: true },
    phone: { type: String, default: "", trim: true },
    blood_group: { type: String, default: "", trim: true },
    notes: { type: String, default: "", trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

FamilyMemberSchema.index({ user_id: 1, createdAt: -1 });

export const FamilyMember: Model<IFamilyMember> =
  mongoose.models.FamilyMember ||
  mongoose.model<IFamilyMember>("FamilyMember", FamilyMemberSchema);

import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IDepartment extends Document {
  _id: Types.ObjectId;
  hospital_id: Types.ObjectId;
  name: string;
  description?: string | null;
  uuid: string;
  slug: string;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DepartmentSchema = new Schema<IDepartment>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    uuid: { type: String, required: true, unique: true },
    slug: { type: String, required: true, index: true },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Department: Model<IDepartment> =
  mongoose.models.Department ||
  mongoose.model<IDepartment>("Department", DepartmentSchema);

export interface IBranch extends Document {
  _id: Types.ObjectId;
  hospital_id: Types.ObjectId;
  name: string;
  uuid: string;
  slug: string;
  status: boolean;
  department_ids: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const BranchSchema = new Schema<IBranch>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    name: { type: String, required: true, trim: true },
    uuid: { type: String, required: true, unique: true },
    slug: { type: String, required: true, index: true },
    status: { type: Boolean, default: true },
    department_ids: [{ type: Schema.Types.ObjectId, ref: "Department" }],
  },
  { timestamps: true }
);

export const Branch: Model<IBranch> =
  mongoose.models.Branch || mongoose.model<IBranch>("Branch", BranchSchema);

export interface IDoctor extends Document {
  _id: Types.ObjectId;
  hospital_id: Types.ObjectId;
  branch_id: Types.ObjectId;
  department_id: Types.ObjectId;
  name: string;
  image?: string | null;
  title: string;
  qualification: string;
  specialty: string;
  language: string;
  designation: string;
  contact: string;
  off_days: string; // comma-separated weekday indices "0,5"
  floor_number: number;
  room_number: number;
  address: string;
  bio?: string;
  fees: number;
  avg_rating?: number;
  review_count?: number;
  slug: string;
  status: number; // 1=Active, 2=Pending/Freeze, 3=Rejected
  createdAt: Date;
  updatedAt: Date;
}

const DoctorSchema = new Schema<IDoctor>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    branch_id: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    department_id: { type: Schema.Types.ObjectId, ref: "Department", required: true, index: true },
    name: { type: String, required: true, trim: true, index: true },
    image: { type: String, default: null },
    title: { type: String, required: true },
    qualification: { type: String, required: true },
    specialty: { type: String, required: true },
    language: { type: String, default: "English" },
    designation: { type: String, required: true },
    contact: { type: String, required: true },
    off_days: { type: String, default: "" },
    floor_number: { type: Number, default: 1 },
    room_number: { type: Number, default: 101 },
    address: { type: String, default: "" },
    bio: { type: String, default: "" },
    fees: { type: Number, required: true, default: 0 },
    avg_rating: { type: Number, default: 0 },
    review_count: { type: Number, default: 0 },
    slug: { type: String, required: true, unique: true },
    status: { type: Number, default: 1 },
  },
  { timestamps: true }
);

DoctorSchema.index({ status: 1, createdAt: -1 });
DoctorSchema.index({ hospital_id: 1, status: 1 });
DoctorSchema.index({ branch_id: 1, status: 1 });

export const Doctor: Model<IDoctor> =
  mongoose.models.Doctor || mongoose.model<IDoctor>("Doctor", DoctorSchema);

export interface IDoctorSchedule extends Document {
  _id: Types.ObjectId;
  doctor_id: Types.ObjectId;
  day: number; // 0..6 (Sunday..Saturday)
  from_time: string; // "HH:mm"
  to_time: string; // "HH:mm"
  max_client: number;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DoctorScheduleSchema = new Schema<IDoctorSchedule>(
  {
    doctor_id: { type: Schema.Types.ObjectId, ref: "Doctor", required: true, index: true },
    day: { type: Number, required: true, min: 0, max: 6 },
    from_time: { type: String, required: true },
    to_time: { type: String, required: true },
    max_client: { type: Number, required: true, default: 10 },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const DoctorSchedule: Model<IDoctorSchedule> =
  mongoose.models.DoctorSchedule ||
  mongoose.model<IDoctorSchedule>("DoctorSchedule", DoctorScheduleSchema);

export interface IInvestigationCategory extends Document {
  _id: Types.ObjectId;
  numeric_id: number; // 1 = Home Service, 2 = Investigation
  name: string;
  slug: string;
  uuid: string;
  remark?: string;
  status: boolean;
  createdAt: Date;
}

const InvestigationCategorySchema = new Schema<IInvestigationCategory>(
  {
    numeric_id: { type: Number, required: true, unique: true },
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    uuid: { type: String, required: true, unique: true },
    remark: { type: String, default: "" },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const InvestigationCategory: Model<IInvestigationCategory> =
  mongoose.models.InvestigationCategory ||
  mongoose.model<IInvestigationCategory>(
    "InvestigationCategory",
    InvestigationCategorySchema
  );

export interface IInvestigation extends Document {
  _id: Types.ObjectId;
  hospital_id: Types.ObjectId;
  name: string;
  slug: string;
  uuid: string;
  regular_price: number;
  offer_price?: number | null;
  category_ids: Types.ObjectId[];
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const InvestigationSchema = new Schema<IInvestigation>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, index: true },
    uuid: { type: String, required: true, unique: true },
    regular_price: { type: Number, required: true, default: 0 },
    offer_price: { type: Number, default: null },
    category_ids: [{ type: Schema.Types.ObjectId, ref: "InvestigationCategory" }],
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Investigation: Model<IInvestigation> =
  mongoose.models.Investigation ||
  mongoose.model<IInvestigation>("Investigation", InvestigationSchema);

export interface IHealthPackage extends Document {
  _id: Types.ObjectId;
  hospital_id: Types.ObjectId;
  name: string;
  title: string;
  description: string;
  regular_price: number;
  offer_price?: number | null;
  slug: string;
  uuid: string;
  status: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const HealthPackageSchema = new Schema<IHealthPackage>(
  {
    hospital_id: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    name: { type: String, required: true, trim: true },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    regular_price: { type: Number, required: true, default: 0 },
    offer_price: { type: Number, default: null },
    slug: { type: String, required: true, index: true },
    uuid: { type: String, required: true, unique: true },
    status: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const HealthPackage: Model<IHealthPackage> =
  mongoose.models.HealthPackage ||
  mongoose.model<IHealthPackage>("HealthPackage", HealthPackageSchema);

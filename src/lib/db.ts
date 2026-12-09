import mongoose, { Schema, model, models } from "mongoose";

declare global {
  // eslint-disable-next-line no-var
  var __mongooseCache: {
    conn: typeof mongoose | null;
    promise: Promise<typeof mongoose> | null;
  } | undefined;
  // eslint-disable-next-line no-var
  var __hotIndexesEnsured: boolean | undefined;
}

const cached = global.__mongooseCache || { conn: null, promise: null };
global.__mongooseCache = cached;

function ensureHotIndexesOnce(db: mongoose.mongo.Db): void {
  if (global.__hotIndexesEnsured) return;
  global.__hotIndexesEnsured = true;
  const specs: Array<[string, Record<string, 1 | -1>]> = [
    ["media", { model_id: 1, collection_name: 1, model_type: 1 }],
    ["model_has_permissions", { model_id: 1 }],
    ["role_has_permissions", { role_id: 1 }],
    ["model_has_roles", { model_id: 1 }],
    ["roles", { name: 1 }],
    ["user_profiles", { user_id: 1 }],
    ["receptionist", { receptionist_id: 1 }],
    ["receptionist", { clinic_id: 1 }],
    ["doctor_ratings", { doctor_id: 1 }],
    ["doctor_ratings", { rating: -1, id: -1 }],
    ["employee_commissions", { employee_id: 1, deleted_at: 1 }],
    ["commission_earnings", { user_type: 1, employee_id: 1, deleted_at: 1 }],
    ["commission_earnings", { commissionable_id: 1, commissionable_type: 1 }],
    ["clinics_categories", { status: 1, featured: -1, id: 1 }],
    ["clinics_services", { status: 1, deleted_at: 1, category_id: 1, id: 1 }],
    ["clinic_service_mapping", { clinic_id: 1 }],
    ["clinic_service_mapping", { service_id: 1 }],
    ["doctor_clinic_mapping", { clinic_id: 1 }],
    ["doctor_clinic_mapping", { doctor_id: 1 }],
    ["doctor_service_mappings", { doctor_id: 1, service_id: 1 }],
    ["appointments", { deleted_at: 1, id: -1 }],
    ["appointments", { clinic_id: 1, appointment_date: 1 }],
    ["notifications", { notifiable_id: 1, read_at: 1 }],
    ["wallets", { user_id: 1, deleted_at: 1 }],
    ["currencies", { is_primary: 1, deleted_at: 1 }],
    ["plugins", { plugin_name: 1 }],
    ["clinic", { status: 1, deleted_at: 1, id: -1 }],
    ["clinic", { vendor_id: 1, deleted_at: 1 }],
    ["users", { user_type: 1, deleted_at: 1, id: -1 }],
    ["users", { status: 1, deleted_at: 1 }],
    ["doctors", { doctor_id: 1, deleted_at: 1 }],
    ["doctors", { vendor_id: 1, deleted_at: 1 }],
    ["blogs", { status: 1, deleted_at: 1, id: -1 }],
    ["faqs", { status: 1, deleted_at: 1, id: 1 }],
    ["sliders", { status: 1, deleted_at: 1, id: 1 }],
    ["pages", { status: 1, deleted_at: 1, sequence: 1 }],
    ["settings", { name: 1 }],
    ["frontend_settings", { type: 1 }],
    ["patient_encounters", { appointment_id: 1, deleted_at: 1 }],
    ["patient_encounters", { user_id: 1, deleted_at: 1, id: -1 }],
    ["patient_encounters", { doctor_id: 1, deleted_at: 1 }],
    ["patient_encounters", { clinic_id: 1, deleted_at: 1 }],
    ["appointment_transactions", { appointment_id: 1 }],
    ["billing_record", { appointment_id: 1, deleted_at: 1 }],
    ["billing_record", { encounter_id: 1, deleted_at: 1 }],
    ["encounter_prescription", { encounter_id: 1, deleted_at: 1 }],
    ["encounter_prescription_billing_details", { encounter_id: 1 }],
    ["other_patients", { user_id: 1, deleted_at: 1 }],
    ["doctors_session", { doctor_id: 1, deleted_at: 1 }],
    ["clinic_session", { clinic_id: 1 }],
    ["cities", { state_id: 1, deleted_at: 1 }],
    ["states", { country_id: 1, deleted_at: 1 }],
    ["wallet_histories", { user_id: 1, id: -1 }],
    ["appointments", { user_id: 1, deleted_at: 1, id: -1 }],
    ["appointments", { doctor_id: 1, deleted_at: 1, id: -1 }],
  ];
  for (const [col, keys] of specs) {
    db.collection(col)
      .createIndex(keys, { background: true })
      .catch(() => {});
  }
}

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not defined in environment variables.");
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 20,
        minPoolSize: 2,
        serverSelectionTimeoutMS: 6000,
      })
      .then((m) => {
        if (m.connection.db) ensureHotIndexesOnce(m.connection.db);
        return m;
      })
      .catch((err) => {
        cached.promise = null;
        throw err;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

const CounterSchema = new Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { collection: "_counters", versionKey: false }
);

export const CounterModel =
  models._Counter || model("_Counter", CounterSchema);

export async function getNextSequence(name: string): Promise<number> {
  await connectDB();
  const doc = await CounterModel.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  ).lean<{ _id: string; seq: number }>();
  return doc?.seq ?? 1;
}

export async function syncSequence(name: string, maxId: number): Promise<void> {
  await connectDB();
  await CounterModel.findByIdAndUpdate(
    name,
    { $max: { seq: maxId } },
    { upsert: true }
  );
}

import mongoose, { Schema, model, models } from "mongoose";

declare global {
  // eslint-disable-next-line no-var
  var __mongooseCache: {
    conn: typeof mongoose | null;
    promise: Promise<typeof mongoose> | null;
  } | undefined;
}

const cached = global.__mongooseCache || { conn: null, promise: null };
global.__mongooseCache = cached;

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
      })
      .then((m) => m);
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

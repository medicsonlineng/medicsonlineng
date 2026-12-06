import mongoose, { ClientSession } from "mongoose";

function getMongoUri(): string {
  return process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/doctorhub";
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var _mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global._mongooseCache || {
  conn: null,
  promise: null,
};
global._mongooseCache = cached;

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }
  if (
    mongoose.connection.readyState === 0 ||
    mongoose.connection.readyState === 3
  ) {
    cached.conn = null;
    cached.promise = null;
  }
  if (!cached.promise) {
    cached.promise = mongoose.connect(getMongoUri(), {
      bufferCommands: false,
      maxPoolSize: 10,
      minPoolSize: 1,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 30000,
      serverSelectionTimeoutMS: 8000,
    });
  }
  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (err) {
    cached.conn = null;
    cached.promise = null;
    throw err;
  }
}

/**
 * Runs an operation inside a MongoDB ACID transaction when connected to a replica set
 * (e.g. MongoDB Atlas), and gracefully executes without a transaction on local standalone mongod.
 */
export async function withTransaction<T>(
  fn: (session: ClientSession | undefined) => Promise<T>
): Promise<T> {
  await connectDB();
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    if (
      msg.includes("Transaction numbers are only allowed on a replica set") ||
      msg.includes("replica set member or mongos")
    ) {
      return await fn(undefined);
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export function toNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "number") return Number.isFinite(val) ? val : fallback;
  if (typeof val === "object" && val !== null && "toString" in val) {
    const parsed = parseFloat(String(val));
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  const parsed = parseFloat(String(val));
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function formatAmount(
  amount: number | string | null | undefined,
  currencyCode?: string | null,
  precision = 2
): string {
  const num = toNumber(amount, 0);
  const formatted = num.toFixed(precision);
  return currencyCode ? `${formatted} ${currencyCode}` : formatted;
}

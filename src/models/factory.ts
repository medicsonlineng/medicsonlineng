import mongoose, { Schema, Model } from "mongoose";
import { getNextSequence } from "@/lib/db";

export interface KiviIndexSpec {
  fields: Record<string, 1 | -1>;
  options?: mongoose.IndexOptions;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type KiviModel<T = any> = Model<T, Record<string, never>, Record<string, never>, Record<string, never>>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createKiviModel<T = any>(
  modelName: string,
  collectionName: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  definition: Record<string, any>,
  indexes: KiviIndexSpec[] = []
): KiviModel<T> {
  if (mongoose.models[modelName]) {
    return mongoose.models[modelName] as KiviModel<T>;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const schema = new (Schema as any)(definition, {
    collection: collectionName,
    strict: false,
    versionKey: false,
    timestamps: false,
  });

  if ("id" in definition) {
    schema.index({ id: 1 }, { sparse: true });
  }
  if ("deleted_at" in definition) {
    schema.index({ deleted_at: 1 });
  }

  for (const idx of indexes) {
    schema.index(idx.fields, idx.options || {});
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (mongoose.model as any)(modelName, schema) as KiviModel<T>;
}

export async function createWithAutoId<T extends Record<string, unknown>>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ModelClass: Model<any>,
  collectionName: string,
  data: Partial<T>
): Promise<T & { id: number; _id: unknown }> {
  const now = new Date();
  const nextId = data.id ? Number(data.id) : await getNextSequence(collectionName);
  const payload = {
    ...data,
    id: nextId,
    created_at: (data as Record<string, unknown>).created_at ?? now,
    updated_at: (data as Record<string, unknown>).updated_at ?? now,
  };
  const created = await ModelClass.create(payload);
  return created.toObject();
}

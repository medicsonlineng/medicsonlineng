import { connectDB } from "@/lib/db";
import { Media, createWithAutoId } from "@/models";
import { uploadToR2, resolvePublicAssetUrl } from "@/lib/r2";

const KNOWN_MODEL_TYPE_VARIANTS: Record<string, string[]> = {
  user: ["User", "App\\Models\\User", "App\\Models\\UserProfile"],
  clinic: ["Clinic", "Clinics", "Modules\\Clinic\\Models\\Clinic", "Modules\\Clinic\\Models\\Clinics"],
  clinics: ["Clinic", "Clinics", "Modules\\Clinic\\Models\\Clinic", "Modules\\Clinic\\Models\\Clinics"],
  clinicsservice: ["ClinicsService", "Modules\\Clinic\\Models\\ClinicsService"],
  clinicscategory: ["ClinicsCategory", "Modules\\Clinic\\Models\\ClinicsCategory"],
  systemservice: ["SystemService", "Modules\\Clinic\\Models\\SystemService"],
  systemservicecategory: [
    "SystemServiceCategory",
    "Modules\\Service\\Models\\SystemServiceCategory",
    "Modules\\Clinic\\Models\\SystemServiceCategory",
  ],
  slider: ["Slider", "Modules\\Slider\\Models\\Slider"],
  supplier: ["Supplier", "Modules\\Pharma\\Models\\Supplier"],
  blog: ["Blog", "Modules\\Blog\\Models\\Blog"],
};

function buildModelTypeFilter(modelTypePattern: RegExp | string): unknown {
  if (typeof modelTypePattern === "string") {
    const key = modelTypePattern.toLowerCase();
    return KNOWN_MODEL_TYPE_VARIANTS[key]
      ? { $in: KNOWN_MODEL_TYPE_VARIANTS[key] }
      : new RegExp(`${modelTypePattern}$`, "i");
  }
  const src = modelTypePattern.source.toLowerCase();
  if (src.includes("clinics?")) return { $in: KNOWN_MODEL_TYPE_VARIANTS.clinic };
  if (src.includes("clinicscategory")) return { $in: KNOWN_MODEL_TYPE_VARIANTS.clinicscategory };
  if (src.includes("systemservicecategory")) return { $in: KNOWN_MODEL_TYPE_VARIANTS.systemservicecategory };
  if (src.includes("systemservice")) return { $in: KNOWN_MODEL_TYPE_VARIANTS.systemservice };
  if (src.includes("slider")) return { $in: KNOWN_MODEL_TYPE_VARIANTS.slider };
  if (src.includes("supplier")) return { $in: KNOWN_MODEL_TYPE_VARIANTS.supplier };
  if (src.includes("blog")) return { $in: KNOWN_MODEL_TYPE_VARIANTS.blog };
  if (src.includes("user")) return { $in: KNOWN_MODEL_TYPE_VARIANTS.user };
  return modelTypePattern;
}

export async function getMediaMap(
  modelTypePattern: RegExp | string,
  modelIds: number[],
  collectionName?: string
): Promise<Map<number, string>> {
  const map = new Map<number, string>();
  if (!modelIds.length) return map;
  await connectDB();

  const filter: Record<string, unknown> = {
    model_id: { $in: modelIds },
    model_type: buildModelTypeFilter(modelTypePattern),
  };
  if (collectionName) filter.collection_name = collectionName;

  const docs = await Media.find(filter)
    .select("model_id url")
    .sort({ id: -1 })
    .lean<Array<{ model_id: number; url?: string }>>();

  for (const d of docs) {
    const mid = Number(d.model_id);
    if (!map.has(mid) && d.url) {
      map.set(mid, resolvePublicAssetUrl(d.url));
    }
  }
  return map;
}

export async function getModelMediaList(
  modelTypePattern: RegExp | string,
  modelId: number,
  collectionName?: string
): Promise<Array<{ id: number; name: string; file_name: string; url: string; mime_type: string; created_at: unknown }>> {
  await connectDB();
  const filter: Record<string, unknown> = {
    model_id: modelId,
    model_type:
      typeof modelTypePattern === "string"
        ? new RegExp(`${modelTypePattern}$`, "i")
        : modelTypePattern,
  };
  if (collectionName) filter.collection_name = collectionName;

  const docs = await Media.find(filter)
    .sort({ id: -1 })
    .lean<Array<Record<string, unknown>>>();

  return docs.map((d) => ({
    id: Number(d.id),
    name: String(d.name || d.file_name || "file"),
    file_name: String(d.file_name || ""),
    url: resolvePublicAssetUrl(String(d.url || "")),
    mime_type: String(d.mime_type || "application/octet-stream"),
    created_at: d.created_at,
  }));
}

function modelTypeQuery(modelType: string): RegExp | string {
  return modelType === "User" || modelType.endsWith("\\User") ? /User$/i : modelType;
}

export async function clearModelMedia(opts: {
  modelType: string;
  modelId: number;
  collectionName: string;
}): Promise<void> {
  await connectDB();
  await Media.deleteMany({
    model_type: modelTypeQuery(opts.modelType),
    model_id: opts.modelId,
    collection_name: opts.collectionName,
  });
}

export async function attachMediaFromFile(opts: {
  file: File;
  modelType: string;
  modelId: number;
  collectionName: string;
  folder: string;
  isPrivate?: boolean;
  replaceExisting?: boolean;
}): Promise<{ id: number; url: string; file_name: string }> {
  await connectDB();
  const arrayBuffer = await opts.file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const uploaded = await uploadToR2({
    buffer,
    originalName: opts.file.name || "upload.bin",
    mimeType: opts.file.type || "application/octet-stream",
    folder: opts.folder,
    isPrivate: opts.isPrivate,
  });

  if (opts.replaceExisting) {
    await Media.deleteMany({
      model_type: modelTypeQuery(opts.modelType),
      model_id: opts.modelId,
      collection_name: opts.collectionName,
    });
  }

  const created = await createWithAutoId(Media, "media", {
    model_type: opts.modelType,
    model_id: opts.modelId,
    collection_name: opts.collectionName,
    name: opts.file.name || uploaded.fileName,
    file_name: uploaded.fileName,
    mime_type: uploaded.mimeType,
    disk: opts.isPrivate ? "r2_private" : "r2_public",
    conversions_disk: opts.isPrivate ? "r2_private" : "r2_public",
    size: uploaded.size,
    manipulations: "[]",
    custom_properties: JSON.stringify({ key: uploaded.key, bucket: uploaded.bucket }),
    generated_conversions: "[]",
    responsive_images: "[]",
    url: uploaded.url,
  });

  return {
    id: Number(created.id),
    url: uploaded.url,
    file_name: uploaded.fileName,
  };
}

export async function attachMediaFromBuffer(opts: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  modelType: string;
  modelId: number;
  collectionName: string;
  folder: string;
  isPrivate?: boolean;
  replaceExisting?: boolean;
}): Promise<{ id: number; url: string; file_name: string }> {
  await connectDB();
  const uploaded = await uploadToR2({
    buffer: opts.buffer,
    originalName: opts.originalName,
    mimeType: opts.mimeType,
    folder: opts.folder,
    isPrivate: opts.isPrivate,
  });

  if (opts.replaceExisting) {
    await Media.deleteMany({
      model_type: modelTypeQuery(opts.modelType),
      model_id: opts.modelId,
      collection_name: opts.collectionName,
    });
  }

  const created = await createWithAutoId(Media, "media", {
    model_type: opts.modelType,
    model_id: opts.modelId,
    collection_name: opts.collectionName,
    name: opts.originalName,
    file_name: uploaded.fileName,
    mime_type: uploaded.mimeType,
    disk: opts.isPrivate ? "r2_private" : "r2_public",
    conversions_disk: opts.isPrivate ? "r2_private" : "r2_public",
    size: uploaded.size,
    manipulations: "[]",
    custom_properties: JSON.stringify({ key: uploaded.key, bucket: uploaded.bucket }),
    generated_conversions: "[]",
    responsive_images: "[]",
    url: uploaded.url,
  });

  return {
    id: Number(created.id),
    url: uploaded.url,
    file_name: uploaded.fileName,
  };
}

export async function syncMediaFromUrl(opts: {
  url: string;
  modelType: string;
  modelId: number;
  collectionName?: string;
}): Promise<void> {
  const cleanUrl = String(opts.url || "").trim();
  if (!cleanUrl) return;
  await connectDB();
  const collectionName = opts.collectionName || "file_url";
  const fileName = cleanUrl.split("/").pop() || "image.webp";
  await Media.deleteMany({
    model_type: modelTypeQuery(opts.modelType),
    model_id: opts.modelId,
    collection_name: collectionName,
  });
  await createWithAutoId(Media, "media", {
    model_type: opts.modelType,
    model_id: opts.modelId,
    collection_name: collectionName,
    name: fileName,
    file_name: fileName,
    mime_type: "image/webp",
    disk: "public",
    conversions_disk: "public",
    size: 0,
    manipulations: "[]",
    custom_properties: "[]",
    generated_conversions: "[]",
    responsive_images: "[]",
    url: cleanUrl,
  });
}

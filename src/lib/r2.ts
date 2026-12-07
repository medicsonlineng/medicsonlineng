import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v4 as uuidv4 } from "uuid";
import path from "path";

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3Client) {
    const endpoint =
      process.env.R2_ENDPOINT ||
      `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
    s3Client = new S3Client({
      region: "auto",
      endpoint,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
      },
    });
  }
  return s3Client;
}

export interface UploadedFileResult {
  key: string;
  bucket: string;
  url: string;
  fileName: string;
  mimeType: string;
  size: number;
  isPrivate: boolean;
}

export async function uploadToR2(opts: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  folder?: string;
  isPrivate?: boolean;
  explicitKey?: string;
}): Promise<UploadedFileResult> {
  const isPrivate = Boolean(opts.isPrivate);
  const bucket = isPrivate
    ? process.env.R2_PRIVATE_BUCKET || process.env.R2_PUBLIC_BUCKET || ""
    : process.env.R2_PUBLIC_BUCKET || "";

  const ext = path.extname(opts.originalName || "").toLowerCase() || ".bin";
  const safeFileName = `${uuidv4()}${ext}`;
  const folder = (opts.folder || "uploads").replace(/^\/+|\/+$/g, "");
  const key = opts.explicitKey || `kivicare/${folder}/${safeFileName}`;

  const client = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: opts.buffer,
      ContentType: opts.mimeType || "application/octet-stream",
    })
  );

  const publicBase = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  const url = isPrivate
    ? `/api/media/private?key=${encodeURIComponent(key)}`
    : `${publicBase}/${key}`;

  return {
    key,
    bucket,
    url,
    fileName: safeFileName,
    mimeType: opts.mimeType || "application/octet-stream",
    size: opts.buffer.length,
    isPrivate,
  };
}

export async function getSignedPrivateUrl(
  key: string,
  expiresInSeconds = 3600
): Promise<string> {
  const bucket =
    process.env.R2_PRIVATE_BUCKET || process.env.R2_PUBLIC_BUCKET || "";
  const client = getS3Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: expiresInSeconds }
  );
}

export async function deleteFromR2(
  key: string,
  isPrivate = false
): Promise<void> {
  if (!key) return;
  const bucket = isPrivate
    ? process.env.R2_PRIVATE_BUCKET || process.env.R2_PUBLIC_BUCKET || ""
    : process.env.R2_PUBLIC_BUCKET || "";
  try {
    await getS3Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  } catch (err) {
    console.warn("R2 delete warning:", err);
  }
}

export function resolvePublicAssetUrl(urlOrKey?: string | null, fallback = "/img/default.webp"): string {
  if (!urlOrKey) return fallback;
  if (
    urlOrKey.startsWith("http://") ||
    urlOrKey.startsWith("https://") ||
    urlOrKey.startsWith("/") ||
    urlOrKey.startsWith("data:")
  ) {
    return urlOrKey;
  }
  const base = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  return base ? `${base}/${urlOrKey.replace(/^\/+/, "")}` : `/${urlOrKey.replace(/^\/+/, "")}`;
}

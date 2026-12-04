import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import { v4 as uuidv4 } from "uuid";
import fs from "node:fs";
import path from "node:path";

export type StorageCategory =
  | "admin-profile"
  | "user-profile"
  | "hospital-profile"
  | "doctor"
  | "site-section"
  | "blog"
  | "image-assets"
  | "seo"
  | "app-images"
  | "payment-gateways"
  | "currency-flag"
  | "extensions"
  | "kyc-files"
  | "transaction"
  | "support-attachment"
  | "language-file"
  | "prescription";

interface CategoryConfig {
  prefix: string;
  visibility: "public" | "private";
  localFallbackDir: string;
  convertToWebp: boolean;
  staticCrop?: { width: number; height: number };
  preserveGif?: boolean;
  maxBytes: number;
}

export const STORAGE_CATEGORIES: Record<StorageCategory, CategoryConfig> = {
  "admin-profile": {
    prefix: "admin/profile",
    visibility: "public",
    localFallbackDir: "backend/images/admin/profile",
    convertToWebp: true,
    maxBytes: 10 * 1024 * 1024,
  },
  "user-profile": {
    prefix: "users/profile",
    visibility: "public",
    localFallbackDir: "frontend/user",
    convertToWebp: true,
    maxBytes: 10 * 1024 * 1024,
  },
  "hospital-profile": {
    prefix: "hospitals/profile",
    visibility: "public",
    localFallbackDir: "frontend/user",
    convertToWebp: true,
    maxBytes: 10 * 1024 * 1024,
  },
  doctor: {
    prefix: "doctors",
    visibility: "public",
    localFallbackDir: "frontend/images/doctor",
    convertToWebp: true,
    maxBytes: 5 * 1024 * 1024,
  },
  "site-section": {
    prefix: "site-sections",
    visibility: "public",
    localFallbackDir: "frontend/images/site-section",
    convertToWebp: true,
    preserveGif: true,
    maxBytes: 10 * 1024 * 1024,
  },
  blog: {
    prefix: "blogs",
    visibility: "public",
    localFallbackDir: "frontend/images/site-section",
    convertToWebp: true,
    maxBytes: 10 * 1024 * 1024,
  },
  "image-assets": {
    prefix: "branding",
    visibility: "public",
    localFallbackDir: "backend/images/web-settings/image-assets",
    convertToWebp: true,
    maxBytes: 10 * 1024 * 1024,
  },
  seo: {
    prefix: "seo",
    visibility: "public",
    localFallbackDir: "backend/images/seo",
    convertToWebp: true,
    maxBytes: 10 * 1024 * 1024,
  },
  "app-images": {
    prefix: "app/screens",
    visibility: "public",
    localFallbackDir: "backend/images/app",
    convertToWebp: true,
    staticCrop: { width: 414, height: 896 },
    maxBytes: 10 * 1024 * 1024,
  },
  "payment-gateways": {
    prefix: "payment-gateways",
    visibility: "public",
    localFallbackDir: "backend/images/payment-gateways",
    convertToWebp: true,
    maxBytes: 10 * 1024 * 1024,
  },
  "currency-flag": {
    prefix: "currencies",
    visibility: "public",
    localFallbackDir: "backend/images/currency-flag",
    convertToWebp: true,
    maxBytes: 5 * 1024 * 1024,
  },
  extensions: {
    prefix: "extensions",
    visibility: "public",
    localFallbackDir: "backend/images/extensions",
    convertToWebp: false,
    maxBytes: 5 * 1024 * 1024,
  },
  "kyc-files": {
    prefix: "private/kyc",
    visibility: "private",
    localFallbackDir: "private-uploads/kyc",
    convertToWebp: true,
    maxBytes: 10 * 1024 * 1024,
  },
  transaction: {
    prefix: "private/transactions",
    visibility: "private",
    localFallbackDir: "private-uploads/transactions",
    convertToWebp: true,
    maxBytes: 10 * 1024 * 1024,
  },
  "support-attachment": {
    prefix: "private/support-tickets",
    visibility: "private",
    localFallbackDir: "private-uploads/support-tickets",
    convertToWebp: false,
    maxBytes: 200 * 1024 * 1024,
  },
  "language-file": {
    prefix: "private/languages",
    visibility: "private",
    localFallbackDir: "private-uploads/languages",
    convertToWebp: false,
    maxBytes: 25 * 1024 * 1024,
  },
  prescription: {
    prefix: "private/prescriptions",
    visibility: "private",
    localFallbackDir: "private-uploads/prescriptions",
    convertToWebp: false,
    maxBytes: 15 * 1024 * 1024,
  },
};

export function isR2Configured(): boolean {
  return Boolean(
    (process.env.R2_ACCOUNT_ID || process.env.R2_ENDPOINT) &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_PUBLIC_BUCKET
  );
}

let _s3Client: S3Client | null = null;
function getR2Client(): S3Client {
  if (!_s3Client) {
    const endpoint =
      process.env.R2_ENDPOINT?.replace(/\/+$/, "") ||
      `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
    _s3Client = new S3Client({
      region: "auto",
      endpoint,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
      },
    });
  }
  return _s3Client;
}

function getBucket(visibility: "public" | "private"): string {
  if (visibility === "private") {
    return (
      process.env.R2_PRIVATE_BUCKET ||
      process.env.R2_PUBLIC_BUCKET ||
      "doctorhub-private"
    );
  }
  return process.env.R2_PUBLIC_BUCKET || "doctorhub-public";
}

/**
 * Matches Laravel's dynamic resolution downscaling breakpoints from Helpers.php.
 */
function computeTargetWidth(width: number): number | null {
  if (width <= 2048) return null;
  if (width <= 2340) return Math.round(width * 0.875);
  if (width <= 2730) return Math.round(width * 0.75);
  if (width <= 3276) return Math.round(width * 0.625);
  if (width <= 4096) return Math.round(width * 0.5);
  if (width <= 5460) return Math.round(width * 0.375);
  return 2048;
}

export interface UploadResult {
  key: string;
  filename: string;
  url: string;
  contentType: string;
  size: number;
  originalName: string;
  extension: string;
  visibility: "public" | "private";
}

export async function uploadFileToStorage(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  category: StorageCategory;
  subFolder?: string;
  oldKey?: string | null;
}): Promise<UploadResult> {
  const cfg = STORAGE_CATEGORIES[params.category];
  if (params.buffer.length > cfg.maxBytes) {
    throw new Error(
      `File exceeds maximum allowed size (${Math.round(cfg.maxBytes / (1024 * 1024))}MB)`
    );
  }

  const origExt = (
    path.extname(params.originalName).replace(".", "") || "bin"
  ).toLowerCase();
  const isImage = params.mimeType.startsWith("image/");
  const isSvg = origExt === "svg" || params.mimeType === "image/svg+xml";
  const isGif = origExt === "gif" || params.mimeType === "image/gif";

  let outBuffer = params.buffer;
  let outExt = origExt;
  let outMime = params.mimeType || "application/octet-stream";

  if (
    cfg.convertToWebp &&
    isImage &&
    !isSvg &&
    !(cfg.preserveGif && isGif)
  ) {
    let pipeline = sharp(params.buffer).rotate();
    if (cfg.staticCrop) {
      pipeline = pipeline.resize(cfg.staticCrop.width, cfg.staticCrop.height, {
        fit: "cover",
        position: "center",
      });
    } else {
      const meta = await sharp(params.buffer).metadata();
      if (meta.width) {
        const targetWidth = computeTargetWidth(meta.width);
        if (targetWidth) {
          pipeline = pipeline.resize({
            width: targetWidth,
            withoutEnlargement: true,
          });
        }
      }
    }
    outBuffer = await pipeline.webp({ quality: 70 }).toBuffer();
    outExt = "webp";
    outMime = "image/webp";
  }

  const filename = `${uuidv4()}.${outExt}`;
  const sub = params.subFolder ? `/${params.subFolder.replace(/^\/+|\/+$/g, "")}` : "";
  const key = `${cfg.prefix}${sub}/${filename}`;

  if (isR2Configured()) {
    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: getBucket(cfg.visibility),
        Key: key,
        Body: outBuffer,
        ContentType: outMime,
        CacheControl:
          cfg.visibility === "public"
            ? "public, max-age=31536000, immutable"
            : "private, no-store",
      })
    );
  } else {
    // Graceful local storage fallback when R2 env vars are not yet populated
    const localRoot =
      cfg.visibility === "public"
        ? path.join(process.cwd(), "public", cfg.localFallbackDir)
        : path.join(process.cwd(), ".local-storage", cfg.localFallbackDir, sub);
    fs.mkdirSync(localRoot, { recursive: true });
    fs.writeFileSync(path.join(localRoot, filename), outBuffer);
  }

  if (params.oldKey) {
    await deleteFileFromStorage(params.oldKey, cfg.visibility).catch(() => {});
  }

  const url =
    cfg.visibility === "public"
      ? getPublicAssetUrl(key, params.category)
      : `/api/files/signed?key=${encodeURIComponent(key)}`;

  return {
    key,
    filename,
    url,
    contentType: outMime,
    size: outBuffer.length,
    originalName: params.originalName,
    extension: outExt,
    visibility: cfg.visibility,
  };
}

export async function deleteFileFromStorage(
  keyOrFilename: string,
  visibility: "public" | "private" = "public"
): Promise<void> {
  if (
    !keyOrFilename ||
    keyOrFilename.startsWith("http://") ||
    keyOrFilename.startsWith("https://") ||
    keyOrFilename.includes("seeder/") ||
    keyOrFilename.startsWith("defaults/")
  ) {
    return;
  }

  if (isR2Configured()) {
    const client = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: getBucket(visibility),
        Key: keyOrFilename,
      })
    );
  }
}

export async function getSignedPrivateDownloadUrl(
  key: string,
  expiresInSeconds = 300
): Promise<string> {
  if (!isR2Configured()) {
    return `/api/files/local?key=${encodeURIComponent(key)}`;
  }
  const client = getR2Client();
  const cmd = new GetObjectCommand({
    Bucket: getBucket("private"),
    Key: key,
  });
  return getSignedUrl(client, cmd, { expiresIn: expiresInSeconds });
}

export async function getSignedPrivateUploadUrl(
  key: string,
  contentType: string,
  expiresInSeconds = 600
): Promise<string> {
  if (!isR2Configured()) {
    throw new Error("R2 is not configured for presigned direct upload.");
  }
  const client = getR2Client();
  const cmd = new PutObjectCommand({
    Bucket: getBucket("private"),
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(client, cmd, { expiresIn: expiresInSeconds });
}

/**
 * Resolves any stored filename or R2 key into a renderable public URL.
 * Supports:
 * 1) Full R2 public CDN URL when R2_PUBLIC_URL is set
 * 2) Local public/ fallback for seeded or dev images
 * 3) Default placeholder images matching Laravel's get_image()
 */
const _publicAssetExistsCache = new Map<string, boolean>();

function hasLocalPublicAsset(absPath: string): boolean {
  const cached = _publicAssetExistsCache.get(absPath);
  if (cached !== undefined) return cached;
  const exists = fs.existsSync(absPath);
  if (_publicAssetExistsCache.size < 2000) {
    _publicAssetExistsCache.set(absPath, exists);
  }
  return exists;
}

export function getPublicAssetUrl(
  value: string | null | undefined,
  category: StorageCategory | "default" | "profile-default" = "default"
): string {
  if (!value) {
    if (
      category === "profile-default" ||
      category === "user-profile" ||
      category === "hospital-profile" ||
      category === "admin-profile"
    ) {
      return "/backend/images/default/profile-default.webp";
    }
    return "/backend/images/default/default.webp";
  }

  if (value.startsWith("http://") || value.startsWith("https://") || value.startsWith("/")) {
    return value;
  }

  // Local fallback path inside Next.js public/ for seeded & bundled assets
  if (category !== "default" && category !== "profile-default") {
    const cfg = STORAGE_CATEGORIES[category];
    const cleanFilename = value.startsWith(cfg.prefix + "/")
      ? value.slice(cfg.prefix.length + 1)
      : value;
    const localPublicPath = path.join(process.cwd(), "public", cfg.localFallbackDir, cleanFilename);
    if (hasLocalPublicAsset(localPublicPath)) {
      return `/${cfg.localFallbackDir}/${cleanFilename}`;
    }
    const r2PublicBase = process.env.R2_PUBLIC_URL?.replace(/\/+$/, "");
    if (r2PublicBase && isR2Configured()) {
      const normalizedKey = value.startsWith(cfg.prefix + "/")
        ? value
        : `${cfg.prefix}/${value}`;
      return `${r2PublicBase}/${normalizedKey}`;
    }
    return `/${cfg.localFallbackDir}/${cleanFilename}`;
  }

  const r2PublicBase = process.env.R2_PUBLIC_URL?.replace(/\/+$/, "");
  if (r2PublicBase && isR2Configured() && value.includes("/")) {
    return `${r2PublicBase}/${value}`;
  }

  return `/backend/images/default/${value}`;
}

import { NextRequest } from "next/server";
import {
  apiError,
  apiSuccess,
  getAuthenticatedAdmin,
  getAuthenticatedHospital,
  getAuthenticatedUser,
} from "@/lib/auth/helpers";
import {
  STORAGE_CATEGORIES,
  StorageCategory,
  uploadFileToStorage,
} from "@/lib/storage/r2";

export async function POST(req: NextRequest) {
  try {
    const [user, hospital, admin] = await Promise.all([
      getAuthenticatedUser(req),
      getAuthenticatedHospital(req),
      getAuthenticatedAdmin(req),
    ]);
    if (!user && !hospital && !admin) {
      return apiError("Authentication required to upload files.", null, 401);
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const category = String(formData.get("category") || "") as StorageCategory;
    const oldKey = formData.get("oldKey") ? String(formData.get("oldKey")) : null;

    if (!(file instanceof File) || file.size === 0) {
      return apiError("No file provided.", null, 422);
    }
    if (!STORAGE_CATEGORIES[category]) {
      return apiError("Invalid storage category.", null, 422);
    }

    const adminOnlyCategories: StorageCategory[] = [
      "admin-profile",
      "site-section",
      "blog",
      "image-assets",
      "seo",
      "app-images",
      "payment-gateways",
      "currency-flag",
      "extensions",
      "language-file",
    ];
    if (adminOnlyCategories.includes(category) && !admin) {
      return apiError("Admin privileges required for this upload category.", null, 403);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadFileToStorage({
      buffer,
      originalName: file.name,
      mimeType: file.type || "application/octet-stream",
      category,
      oldKey,
    });

    return apiSuccess("File uploaded successfully.", result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload failed.";
    return apiError(message, null, 500);
  }
}

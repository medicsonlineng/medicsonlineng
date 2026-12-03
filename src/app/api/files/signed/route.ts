import { NextRequest, NextResponse } from "next/server";
import {
  apiError,
  getAuthenticatedAdmin,
  getAuthenticatedHospital,
  getAuthenticatedUser,
} from "@/lib/auth/helpers";
import { getSignedPrivateDownloadUrl } from "@/lib/storage/r2";

export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key") || "";
  if (!key || key.includes("..")) {
    return apiError("Invalid file key.", null, 400);
  }

  const [admin, hospital, user] = await Promise.all([
    getAuthenticatedAdmin(req),
    getAuthenticatedHospital(req),
    getAuthenticatedUser(req),
  ]);

  if (!admin) {
    if (key.startsWith("private/languages/")) {
      return apiError("Admin access required.", null, 403);
    }
    if (key.startsWith("private/kyc/")) {
      if (!hospital || !key.includes(hospital._id.toString())) {
        return apiError("Unauthorized KYC document access.", null, 403);
      }
    } else if (key.startsWith("private/transactions/")) {
      if (!hospital) return apiError("Unauthorized transaction proof access.", null, 403);
    } else if (key.startsWith("private/support-tickets/")) {
      if (!user && !hospital) {
        return apiError("Unauthorized attachment access.", null, 403);
      }
    } else if (key.startsWith("private/prescriptions/")) {
      if (!user && !hospital) {
        return apiError("Unauthorized prescription access.", null, 403);
      }
    } else {
      return apiError("Unauthorized access.", null, 403);
    }
  }

  const signedUrl = await getSignedPrivateDownloadUrl(key, 300);
  if (req.nextUrl.searchParams.get("mode") === "json") {
    return NextResponse.json({ url: signedUrl });
  }
  return NextResponse.redirect(
    signedUrl.startsWith("http") ? signedUrl : new URL(signedUrl, req.url)
  );
}

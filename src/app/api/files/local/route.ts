import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import {
  apiError,
  getAuthenticatedAdmin,
  getAuthenticatedHospital,
  getAuthenticatedUser,
} from "@/lib/auth/helpers";

export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key") || "";
  if (!key || key.includes("..")) {
    return apiError("Invalid key", null, 400);
  }
  const [admin, hospital, user] = await Promise.all([
    getAuthenticatedAdmin(req),
    getAuthenticatedHospital(req),
    getAuthenticatedUser(req),
  ]);
  if (!admin && !hospital && !user) {
    return apiError("Unauthorized", null, 401);
  }

  // Map private/{sub}/... -> .local-storage/private-uploads/{sub}/...
  const rel = key.replace(/^private\//, "private-uploads/");
  const abs = path.resolve(process.cwd(), ".local-storage", rel);
  const root = path.resolve(process.cwd(), ".local-storage");
  if (!abs.startsWith(root) || !fs.existsSync(abs)) {
    return apiError("File not found", null, 404);
  }

  const buf = fs.readFileSync(abs);
  const ext = path.extname(abs).toLowerCase();
  const mime =
    ext === ".webp"
      ? "image/webp"
      : ext === ".png"
      ? "image/png"
      : ext === ".jpg" || ext === ".jpeg"
      ? "image/jpeg"
      : ext === ".pdf"
      ? "application/pdf"
      : "application/octet-stream";

  return new NextResponse(buf, {
    headers: {
      "Content-Type": mime,
      "Cache-Control": "private, no-store",
    },
  });
}

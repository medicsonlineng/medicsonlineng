import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isBackendStaff } from "@/lib/rbac";
import { uploadToR2 } from "@/lib/r2";

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session || !isBackendStaff(session)) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") || "uploads").replace(/[^a-zA-Z0-9_-]/g, "");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ status: false, message: "No valid file supplied." }, { status: 422 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ status: false, message: "File exceeds 10MB limit." }, { status: 422 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadToR2({
      buffer: buf,
      originalName: file.name || "upload.bin",
      mimeType: file.type || "application/octet-stream",
      folder: folder || "uploads",
    });

    return NextResponse.json({
      status: true,
      url: uploaded.url,
      key: uploaded.key,
      file_name: file.name,
    });
  } catch (err) {
    console.error("[UPLOAD]", err);
    return NextResponse.json(
      { status: false, message: (err as Error)?.message || "Upload failed." },
      { status: 500 }
    );
  }
}

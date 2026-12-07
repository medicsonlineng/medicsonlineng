import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { uploadToR2 } from "@/lib/r2";
import { attachMediaFromFile } from "@/lib/media";

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ status: false, message: "No file uploaded." }, { status: 400 });
    }

    const folder = String(formData.get("folder") || "general");
    const isPrivate = formData.get("is_private") === "1" || formData.get("is_private") === "true";
    const modelType = formData.get("model_type") ? String(formData.get("model_type")) : null;
    const modelId = formData.get("model_id") ? Number(formData.get("model_id")) : null;
    const collectionName = String(formData.get("collection_name") || "file_url");
    const replaceExisting = formData.get("replace") === "1";

    if (modelType && modelId) {
      const attached = await attachMediaFromFile({
        file,
        modelType,
        modelId,
        collectionName,
        folder,
        isPrivate,
        replaceExisting,
      });
      return NextResponse.json({ status: true, data: attached });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadToR2({
      buffer: buf,
      originalName: file.name,
      mimeType: file.type,
      folder,
      isPrivate,
    });
    return NextResponse.json({ status: true, data: uploaded });
  } catch (err) {
    console.error("[Media Upload]", err);
    return NextResponse.json({ status: false, message: "Upload failed." }, { status: 500 });
  }
}

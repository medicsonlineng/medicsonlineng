import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { FrontendSetting, createWithAutoId } from "@/models";

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const docs = await FrontendSetting.find({ deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>();

  const sections: Record<string, { id?: number; key: string; type: string; status: number; value: Record<string, unknown> }> = {};
  for (const d of docs) {
    const key = String(d.key || "");
    let parsed: Record<string, unknown> = {};
    try {
      parsed = typeof d.value === "string" ? JSON.parse(d.value) : ((d.value as Record<string, unknown>) || {});
    } catch {
      parsed = {};
    }
    sections[key] = {
      id: Number(d.id),
      key,
      type: String(d.type || "landing-page-setting"),
      status: Number(d.status ?? 1),
      value: parsed,
    };
  }

  return NextResponse.json({ status: true, sections });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await request.json();
  const key = String(body.key || "").trim();
  const type = String(body.type || "landing-page-setting");
  const status = Number(body.status ?? 1);
  const value = JSON.stringify(body.value || {});

  if (!key) return NextResponse.json({ status: false, message: "Section key is required." }, { status: 422 });

  const existing = await FrontendSetting.findOne({ key }).lean<{ id: number }>();
  if (existing) {
    await FrontendSetting.updateOne(
      { id: existing.id },
      { $set: { type, status, value, updated_at: new Date(), updated_by: session.id } }
    );
  } else {
    await createWithAutoId(FrontendSetting, "frontend_settings", {
      key,
      type,
      status,
      value,
      created_by: session.id,
    });
  }

  return NextResponse.json({ status: true, message: `Section "${key}" updated successfully.` });
}

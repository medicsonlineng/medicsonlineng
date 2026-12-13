import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { clearSettingsCache } from "@/lib/settings";
import { clearFrontendDataCache } from "@/lib/frontend-data";
import {
  Blog,
  Clinic,
  ClinicsCategory,
  ClinicsService,
  Doctor,
  FrontendSetting,
  User,
  createWithAutoId,
} from "@/models";

function isFrontendCmsAllowed(user: { roles: string[]; user_type: string }): boolean {
  if (user.roles.includes("admin") || user.roles.includes("demo_admin")) return true;
  if (user.roles.includes("vendor") || user.user_type === "vendor") return false;
  return false;
}

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isFrontendCmsAllowed(session)) {
    return NextResponse.json(
      { status: false, message: "Access denied. Vendors are not allowed to access frontend settings." },
      { status: 403 }
    );
  }

  await connectDB();
  const [docs, categories, services, clinics, doctorRows, blogs] = await Promise.all([
    FrontendSetting.find({ deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    ClinicsCategory.find({ status: 1, deleted_at: null }).sort({ name: 1 }).lean<Array<Record<string, unknown>>>(),
    ClinicsService.find({ status: 1, deleted_at: null }).sort({ name: 1 }).lean<Array<Record<string, unknown>>>(),
    Clinic.find({ status: 1, deleted_at: null }).sort({ name: 1 }).lean<Array<Record<string, unknown>>>(),
    Doctor.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    Blog.find({ status: 1, deleted_at: null }).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
  ]);

  const docUserIds = doctorRows.map((d) => Number(d.doctor_id)).filter(Boolean);
  const docUsers = docUserIds.length
    ? await User.find({ id: { $in: docUserIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>()
    : [];
  const docUserMap = new Map(
    docUsers.map((u) => [Number(u.id), `Dr. ${u.first_name || ""} ${u.last_name || ""}`.trim()])
  );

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

  return NextResponse.json({
    status: true,
    sections,
    options: {
      categories: categories.map((c) => ({
        id: Number(c.id),
        name: String(c.name || `Category #${c.id}`),
        featured: Number(c.featured || 0) === 1,
      })),
      services: services.map((s) => ({
        id: Number(s.id),
        name: String(s.name || `Service #${s.id}`),
      })),
      clinics: clinics.map((c) => ({
        id: Number(c.id),
        name: String(c.name || `Clinic #${c.id}`),
      })),
      doctors: doctorRows
        .filter((d) => docUserMap.has(Number(d.doctor_id)))
        .map((d) => ({
          id: Number(d.id),
          doctor_id: Number(d.doctor_id),
          name: docUserMap.get(Number(d.doctor_id)) || `Doctor #${d.id}`,
        })),
      blogs: blogs.map((b) => ({
        id: Number(b.id),
        title: String(b.title || `Blog #${b.id}`),
      })),
    },
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isFrontendCmsAllowed(session)) {
    return NextResponse.json(
      { status: false, message: "Access denied. Vendors are not allowed to access frontend settings." },
      { status: 403 }
    );
  }

  await connectDB();
  const body = await request.json();
  const key = String(body.key || "").trim();
  const type = String(body.type || "landing-page-setting");
  const status = Number(body.status ?? 1) === 1 ? 1 : 0;
  const rawVal = body.value && typeof body.value === "object" ? { ...(body.value as Record<string, unknown>) } : {};
  if (key === "heder-menu-setting") {
    rawVal.header_setting = status;
  } else if (key === "footer-setting") {
    rawVal.footer_setting = status;
  } else if (key.startsWith("section_")) {
    rawVal[key] = status;
  }
  const value = JSON.stringify(rawVal);

  if (!key) return NextResponse.json({ status: false, message: "Section key is required." }, { status: 422 });

  const existing = await FrontendSetting.findOne({ key }).lean<{ id: number }>();
  if (existing) {
    await FrontendSetting.updateOne(
      { id: existing.id },
      { $set: { type, status, value, updated_at: new Date(), updated_by: session.id, deleted_at: null } }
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

  clearSettingsCache();
  clearFrontendDataCache();
  try {
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/categories");
    revalidatePath("/services");
    revalidatePath("/clinics");
    revalidatePath("/doctors");
    revalidatePath("/blogs");
    revalidatePath("/faq");
    revalidatePath("/contact-us");
    revalidatePath("/quick-booking");
    revalidatePath("/search");
    revalidatePath("/app/frontend-setting");
  } catch {
    // ignore outside request render cache
  }

  return NextResponse.json({
    status: true,
    message: `Section "${key}" updated successfully.`,
    section: { key, type, status, value: rawVal },
  });
}

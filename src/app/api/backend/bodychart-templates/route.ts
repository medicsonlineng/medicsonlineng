import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { hasPermission, isSuperAdminRole } from "@/lib/rbac";
import { getSettingsMap, upsertSettings, clearSettingsCache } from "@/lib/settings";
import { clearFrontendDataCache } from "@/lib/frontend-data";
import { BodychartSetting, createWithAutoId } from "@/models";

export interface BodyChartTemplateRow {
  id?: number;
  uniqueId: string;
  name: string;
  full_url: string;
  image_name: string;
  default: number;
}

function makeUniqueId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function normalizeImageHandling(val: unknown): string {
  const s = String(val || "").trim();
  if (s === "Saved_image" || s === "saved_image" || s === "manual") return s === "manual" ? "Saved_image" : s;
  if (s === "new_image" || s === "auto" || !s) return "new_image";
  return s;
}

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isSuperAdminRole(session)) {
    return NextResponse.json({ status: false, message: "Forbidden: restricted to Super Admin." }, { status: 403 });
  }

  await connectDB();
  const [settings, rows] = await Promise.all([
    getSettingsMap(),
    BodychartSetting.find({ deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
  ]);

  const primaryRow = rows[0] || {};
  const config = {
    theme_mode: settings.theme_mode || "whiteTheme",
    Menubar_position: settings.Menubar_position || "top",
    menu_items: settings.menu_items || "crop,flip,rotate,draw,shape,icon,text,mask",
    image_handling: normalizeImageHandling(settings.image_handling || primaryRow.image_handling || "new_image"),
    default_width: Number(settings.bodychart_default_width || primaryRow.default_width || 760),
    default_height: Number(settings.bodychart_default_height || primaryRow.default_height || 480),
    full_name: Number(settings.bodychart_full_name ?? primaryRow.full_name ?? 1),
  };

  const templates = rows.map((r) => ({
    id: Number(r.id),
    uniqueId: String(r.uniqueId || `tpl-${r.id}`),
    name: String(r.name || "Untitled Template"),
    full_url: String(r.full_url || (r.image_name ? `/dummy-images/body_chart/${r.image_name}` : "/dummy-images/body-chart/body_chart_4.png")),
    image_name: String(r.image_name || ""),
    default: Number(r.default || 0) === 1 ? 1 : 0,
  }));

  return NextResponse.json({
    status: true,
    config,
    templates,
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isSuperAdminRole(session) || !hasPermission(session, ["setting_body_chart", "edit_setting"])) {
    return NextResponse.json({ status: false, message: "Forbidden: missing body chart permission." }, { status: 403 });
  }

  await connectDB();
  const body = await request.json();
  const action = String(body.action || "save_all");

  if (action === "create_template") {
    const name = String(body.name || "").trim();
    const fullUrl = String(body.full_url || "").trim();
    const imageName = String(body.image_name || "").trim() || fullUrl.split("/").pop() || "template.png";
    const isDefault = Number(body.default || 0) === 1 ? 1 : 0;
    if (!name || !fullUrl) {
      return NextResponse.json({ status: false, message: "Template name and image are required." }, { status: 422 });
    }
    if (isDefault === 1) {
      await BodychartSetting.updateMany({ deleted_at: null }, { $set: { default: 0, updated_at: new Date() } });
    }
    const created = await createWithAutoId(BodychartSetting, "bodychart_setting", {
      name,
      full_url: fullUrl,
      image_name: imageName,
      uniqueId: String(body.uniqueId || makeUniqueId()),
      default: isDefault,
      created_by: session.id,
      updated_by: session.id,
      created_at: new Date(),
      updated_at: new Date(),
      deleted_at: null,
    });
    return NextResponse.json({ status: true, message: "Body chart template added.", data: created });
  }

  if (action === "set_default") {
    const id = Number(body.id);
    if (!id) return NextResponse.json({ status: false, message: "Template ID required." }, { status: 422 });
    await BodychartSetting.updateMany({ deleted_at: null }, { $set: { default: 0, updated_at: new Date() } });
    await BodychartSetting.updateOne({ id }, { $set: { default: 1, updated_at: new Date(), updated_by: session.id } });
    return NextResponse.json({ status: true, message: "Default body chart template updated." });
  }

  if (action === "delete_template") {
    const id = Number(body.id);
    if (!id) return NextResponse.json({ status: false, message: "Template ID required." }, { status: 422 });
    await BodychartSetting.updateOne(
      { id },
      { $set: { deleted_at: new Date(), deleted_by: session.id, updated_at: new Date() } }
    );
    return NextResponse.json({ status: true, message: "Body chart template removed." });
  }

  // Default: save_all (BodyChartSetting.vue parity: config fields + templates array)
  const configPairs: Record<string, string | number | boolean> = {};
  if (body.theme_mode !== undefined) configPairs.theme_mode = String(body.theme_mode || "whiteTheme");
  if (body.Menubar_position !== undefined) configPairs.Menubar_position = String(body.Menubar_position || "top");
  if (body.menu_items !== undefined) {
    configPairs.menu_items = Array.isArray(body.menu_items)
      ? body.menu_items.join(",")
      : String(body.menu_items || "crop,flip,rotate,draw,shape,icon,text,mask");
  }
  if (body.image_handling !== undefined) configPairs.image_handling = normalizeImageHandling(body.image_handling);
  if (body.default_width !== undefined) configPairs.bodychart_default_width = Number(body.default_width || 760);
  if (body.default_height !== undefined) configPairs.bodychart_default_height = Number(body.default_height || 480);
  if (body.full_name !== undefined) configPairs.bodychart_full_name = Number(body.full_name ?? 1);

  if (Object.keys(configPairs).length > 0) {
    await upsertSettings(configPairs, session.id);
  }

  if (Array.isArray(body.templates)) {
    const submitted = body.templates as BodyChartTemplateRow[];
    const keepUniqueIds: string[] = [];
    const now = new Date();

    let defaultSeen = false;
    const normalized = submitted
      .map((item) => {
        const uid = String(item.uniqueId || makeUniqueId()).trim();
        const isDef = Number(item.default || 0) === 1 && !defaultSeen ? 1 : 0;
        if (isDef === 1) defaultSeen = true;
        return {
          id: item.id ? Number(item.id) : undefined,
          uniqueId: uid,
          name: String(item.name || "").trim() || "Body Chart Template",
          full_url: String(item.full_url || "").trim(),
          image_name:
            String(item.image_name || "").trim() ||
            String(item.full_url || "").split("/").pop() ||
            "template.png",
          default: isDef,
        };
      })
      .filter((t) => Boolean(t.full_url));

    for (const item of normalized) {
      keepUniqueIds.push(item.uniqueId);
      const existing = item.id
        ? await BodychartSetting.findOne({ id: item.id, deleted_at: null }).lean<{ id: number; uniqueId?: string }>()
        : await BodychartSetting.findOne({ uniqueId: item.uniqueId, deleted_at: null }).lean<{ id: number }>();

      if (existing) {
        await BodychartSetting.updateOne(
          { id: existing.id },
          {
            $set: {
              name: item.name,
              full_url: item.full_url,
              image_name: item.image_name,
              default: item.default,
              uniqueId: item.uniqueId,
              updated_at: now,
              updated_by: session.id,
            },
          }
        );
      } else {
        await createWithAutoId(BodychartSetting, "bodychart_setting", {
          name: item.name,
          full_url: item.full_url,
          image_name: item.image_name,
          uniqueId: item.uniqueId,
          default: item.default,
          created_by: session.id,
          updated_by: session.id,
          created_at: now,
          updated_at: now,
          deleted_at: null,
        });
      }
    }

    if (keepUniqueIds.length > 0) {
      await BodychartSetting.updateMany(
        { uniqueId: { $nin: keepUniqueIds }, deleted_at: null },
        { $set: { deleted_at: now, deleted_by: session.id, updated_at: now } }
      );
    } else if (submitted.length === 0) {
      await BodychartSetting.updateMany(
        { deleted_at: null },
        { $set: { deleted_at: now, deleted_by: session.id, updated_at: now } }
      );
    }
  }

  // Keep primary record synced with width/height/full_name/image_handling
  const firstRow = await BodychartSetting.findOne({ deleted_at: null }).sort({ id: 1 }).lean<{ id: number }>();
  if (firstRow) {
    await BodychartSetting.updateOne(
      { id: firstRow.id },
      {
        $set: {
          full_name: Number(body.full_name ?? 1),
          image_handling: normalizeImageHandling(body.image_handling),
          default_width: Number(body.default_width || 760),
          default_height: Number(body.default_height || 480),
          updated_at: new Date(),
        },
      }
    );
  }

  clearSettingsCache();
  clearFrontendDataCache();
  try {
    revalidatePath("/app/bodychart-setting");
    revalidatePath("/app/settings");
  } catch {
    // ignore
  }

  return NextResponse.json({ status: true, message: "Body chart settings & templates saved successfully." });
}

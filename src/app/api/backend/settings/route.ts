import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { getSessionUser, LOCALE_COOKIE_NAME } from "@/lib/auth";
import { hasPermission, isSuperAdminRole } from "@/lib/rbac";
import { AVAILABLE_LOCALES, normalizeLocale } from "@/lib/i18n";
import { getSettingsMap, upsertSettings, invalidateSettingsCache, BRAND_NAME } from "@/lib/settings";
import { clearFrontendDataCache } from "@/lib/frontend-data";
import { sendMailDetailed } from "@/lib/mail";
import { logActivity } from "@/lib/notifications";
import {
  Holiday,
  DoctorHoliday,
  BodychartSetting,
  Clinic,
  User,
  Language,
  createWithAutoId,
} from "@/models";

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isSuperAdminRole(session)) {
    return NextResponse.json({ status: false, message: "Forbidden: System settings are restricted to Super Admin." }, { status: 403 });
  }

  await connectDB();
  const [settings, holidays, doctorHolidays, bodychartRows, clinics, doctors, languages] = await Promise.all([
    getSettingsMap(),
    Holiday.find({}).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
    DoctorHoliday.find({}).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
    BodychartSetting.find({ deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    Clinic.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    User.find({ user_type: "doctor", deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    Language.find({}).sort({ id: -1 }).limit(300).lean<Array<Record<string, unknown>>>(),
  ]);

  const primaryBodychart = bodychartRows[0] || {};
  const rawImgHandling = String(settings.image_handling || primaryBodychart.image_handling || "new_image");
  const normalizedImgHandling =
    rawImgHandling === "auto" ? "new_image" : rawImgHandling === "manual" ? "Saved_image" : rawImgHandling;

  return NextResponse.json({
    status: true,
    settings,
    holidays,
    doctorHolidays,
    bodychart: {
      theme_mode: settings.theme_mode || "whiteTheme",
      Menubar_position: settings.Menubar_position || "top",
      menu_items: (settings.menu_items || "crop,flip,rotate,draw,shape,icon,text,mask").split(",").filter(Boolean),
      image_handling: normalizedImgHandling,
      full_name: Number(settings.bodychart_full_name ?? primaryBodychart.full_name ?? 1),
      default_width: Number(settings.bodychart_default_width || primaryBodychart.default_width || 760),
      default_height: Number(settings.bodychart_default_height || primaryBodychart.default_height || 480),
    },
    bodychartTemplates: bodychartRows.map((r) => ({
      id: Number(r.id),
      uniqueId: String(r.uniqueId || `tpl-${r.id}`),
      name: String(r.name || "Body Template"),
      full_url: String(
        r.full_url ||
          (r.image_name ? `/dummy-images/body_chart/${r.image_name}` : "/dummy-images/body-chart/body_chart_4.png")
      ),
      image_name: String(r.image_name || ""),
      default: Number(r.default || 0) === 1 ? 1 : 0,
    })),
    clinics: clinics.map((c) => ({ id: Number(c.id), name: String(c.name) })),
    doctors: doctors.map((d) => ({
      id: Number(d.id),
      name: `${d.first_name || ""} ${d.last_name || ""}`.trim(),
    })),
    languages,
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isSuperAdminRole(session)) {
    return NextResponse.json({ status: false, message: "Forbidden: System settings are restricted to Super Admin." }, { status: 403 });
  }

  await connectDB();
  const body = await request.json();
  const action = String(body.action || "save_settings");

  const permNeeded =
    action === "add_holiday" || action === "delete_holiday"
      ? ["setting_holiday", "edit_setting"]
      : action === "add_doctor_holiday" || action === "delete_doctor_holiday"
      ? ["setting_doctor_holiday", "edit_setting"]
      : action === "save_bodychart"
      ? ["setting_body_chart", "edit_setting"]
      : action === "save_language"
      ? ["setting_language", "edit_setting"]
      : ["edit_settings", "edit_setting", "add_setting", "setting_telemed_service", "setting_quick_booking", "setting_holiday"];

  if (!hasPermission(session, permNeeded)) {
    return NextResponse.json({ status: false, message: "Forbidden: missing settings permission." }, { status: 403 });
  }

  if ((action === "add_doctor_holiday" || action === "delete_doctor_holiday") && !session.roles.includes("admin") && !session.roles.includes("demo_admin")) {
    if (session.roles.includes("doctor") && body.doctor_id && Number(body.doctor_id) !== session.id) {
      return NextResponse.json({ status: false, message: "Forbidden: doctors can only manage their own holidays." }, { status: 403 });
    }
  }

  if (action === "clear_cache") {
    invalidateSettingsCache();
    clearFrontendDataCache();
    return NextResponse.json({ status: true, message: "Application & settings cache cleared." });
  }

  if (action === "upload_firebase_json") {
    const fileName = String(body.file_name || "service-account.json").trim();
    const content = String(body.json_content || "").trim();
    if (!content) {
      return NextResponse.json({ status: false, message: "Empty JSON payload." }, { status: 422 });
    }
    try {
      JSON.parse(content);
    } catch {
      return NextResponse.json({ status: false, message: "Invalid JSON file format." }, { status: 422 });
    }
    await upsertSettings(
      {
        firebase_json_file_name: fileName,
        firebase_service_account_json: content,
      },
      session.id
    );
    clearFrontendDataCache();
    return NextResponse.json({ status: true, message: `Firebase JSON "${fileName}" uploaded.` });
  }

  if (action === "verify_email") {
    const to = String(body.email || session.email || "").trim();
    if (!to) return NextResponse.json({ status: false, message: "Recipient email required." }, { status: 422 });
    const draftSmtp =
      body.smtp && typeof body.smtp === "object"
        ? (body.smtp as Record<string, string | undefined>)
        : null;
    const settings = await getSettingsMap();
    const host = String(draftSmtp?.mail_host ?? settings.mail_host ?? "").trim();
    const portVal = Number(draftSmtp?.mail_port ?? settings.mail_port ?? 465);
    const encryption = String(draftSmtp?.mail_encryption ?? settings.mail_encryption ?? "").trim();
    const res = await sendMailDetailed({
      to,
      subject: `${BRAND_NAME} — SMTP Verification Test Email`,
      html: `<p>Your SMTP mail settings for <strong>${BRAND_NAME}</strong> are working properly!</p><p><strong>Host:</strong> ${host || "ENV"}:${portVal} (${encryption || "auto"})</p>`,
      overrideConfig: host
        ? {
            driver: String(draftSmtp?.mail_driver ?? settings.mail_driver ?? "smtp"),
            host,
            port: portVal,
            encryption,
            user: String(draftSmtp?.mail_username ?? settings.mail_username ?? ""),
            pass: String(draftSmtp?.mail_password ?? settings.mail_password ?? ""),
            fromEmail: String(draftSmtp?.mail_from_address ?? settings.mail_from_address ?? ""),
            fromName: String(draftSmtp?.mail_from_name ?? settings.mail_from_name ?? BRAND_NAME),
          }
        : undefined,
    });
    return NextResponse.json({
      status: res.ok,
      message: res.ok
        ? `Test email sent to ${to}!`
        : `SMTP connection failed — ${res.error || "verify host, port, encryption, username, and password."}`,
    });
  }

  if (action === "save_bodychart") {
    const menuItemsStr = Array.isArray(body.menu_items)
      ? body.menu_items.join(",")
      : String(body.menu_items || "crop,flip,rotate,draw,shape,icon,text,mask");
    const imgHandling = String(body.image_handling || "new_image");

    await upsertSettings(
      {
        theme_mode: String(body.theme_mode || "whiteTheme"),
        Menubar_position: String(body.Menubar_position || "top"),
        menu_items: menuItemsStr,
        image_handling: imgHandling,
        bodychart_default_width: Number(body.default_width || 760),
        bodychart_default_height: Number(body.default_height || 480),
        bodychart_full_name: Number(body.full_name ?? 1),
      },
      session.id
    );

    const existing = await BodychartSetting.findOne({ deleted_at: null }).sort({ id: 1 }).lean<{ id: number }>();
    const payload = {
      full_name: Number(body.full_name ?? 1),
      image_handling: imgHandling,
      default_width: Number(body.default_width || 760),
      default_height: Number(body.default_height || 480),
      updated_at: new Date(),
    };
    if (existing) {
      await BodychartSetting.updateOne({ id: existing.id }, { $set: payload });
    } else {
      await createWithAutoId(BodychartSetting, "bodychart_setting", {
        ...payload,
        name: "Full Body",
        full_url: "/dummy-images/body-chart/body_chart_4.png",
        image_name: "body_chart_4.png",
        uniqueId: Date.now().toString(36),
        default: 1,
      });
    }
    return NextResponse.json({ status: true, message: "Body chart settings saved." });
  }

  if (action === "add_holiday") {
    await createWithAutoId(Holiday, "holidays", {
      clinic_id: Number(body.clinic_id || 1),
      date: String(body.date),
      start_time: String(body.start_time || "00:00"),
      end_time: String(body.end_time || "23:59"),
    });
    return NextResponse.json({ status: true, message: "Clinic holiday added." });
  }

  if (action === "delete_holiday") {
    await Holiday.deleteOne({ id: Number(body.id) });
    return NextResponse.json({ status: true, message: "Holiday deleted." });
  }

  if (action === "add_doctor_holiday") {
    await createWithAutoId(DoctorHoliday, "doctor_holidays", {
      doctor_id: Number(body.doctor_id),
      date: String(body.date),
      start_time: String(body.start_time || "00:00"),
      end_time: String(body.end_time || "23:59"),
    });
    return NextResponse.json({ status: true, message: "Doctor holiday added." });
  }

  if (action === "delete_doctor_holiday") {
    await DoctorHoliday.deleteOne({ id: Number(body.id) });
    return NextResponse.json({ status: true, message: "Doctor holiday deleted." });
  }

  if (action === "save_language") {
    const { language, file, key, value } = body;
    if (!language || !key) return NextResponse.json({ status: false, message: "Language and key required." }, { status: 422 });
    const existing = await Language.findOne({ language, file: file || "messages", key }).lean<{ id: number }>();
    if (existing) {
      await Language.updateOne({ id: existing.id }, { $set: { value: String(value || ""), updated_at: new Date() } });
    } else {
      await createWithAutoId(Language, "languages", {
        language: String(language),
        file: String(file || "messages"),
        key: String(key),
        value: String(value || ""),
      });
    }
    return NextResponse.json({ status: true, message: "Translation override saved." });
  }

  // Standard settings key-value save
  const pairs: Record<string, string | number | boolean> = body.settings || {};
  await upsertSettings(pairs, session.id);
  clearFrontendDataCache();
  try {
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/app", "layout");
    revalidatePath("/app/settings");
  } catch {
    // ignore outside request render context
  }
  await logActivity({
    logName: "settings",
    event: "updated",
    description: `Updated ${Object.keys(pairs).length} setting(s)`,
    causerId: session.id,
  });

  const res = NextResponse.json({ status: true, message: "Settings saved successfully." });
  if (pairs.default_language) {
    const langStr = String(pairs.default_language).toLowerCase().slice(0, 2);
    if (langStr in AVAILABLE_LOCALES) {
      res.cookies.set(LOCALE_COOKIE_NAME, normalizeLocale(langStr), {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
      });
    }
  }
  return res;
}

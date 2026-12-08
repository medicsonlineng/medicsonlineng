import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { isSuperAdminRole } from "@/lib/rbac";
import { NotificationTemplate, NotificationTemplateContentMapping, createWithAutoId } from "@/models";

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isSuperAdminRole(session)) {
    return NextResponse.json({ status: false, message: "Forbidden: Super Admin access required." }, { status: 403 });
  }

  await connectDB();
  const [templates, mappings] = await Promise.all([
    NotificationTemplate.find({ deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    NotificationTemplateContentMapping.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
  ]);

  const data = templates.map((t) => {
    let channels: Record<string, string> = {};
    try {
      channels = typeof t.channels === "string" ? JSON.parse(t.channels) : ((t.channels as Record<string, string>) || {});
    } catch {
      channels = {};
    }
    return {
      ...t,
      channels,
      mappings: mappings.filter((m) => Number(m.template_id) === Number(t.id)),
    };
  });

  return NextResponse.json({ status: true, data });
}

export async function PUT(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isSuperAdminRole(session)) {
    return NextResponse.json({ status: false, message: "Forbidden: Super Admin access required." }, { status: 403 });
  }

  await connectDB();
  const body = await request.json();
  const id = Number(body.id || 0);
  if (!id) return NextResponse.json({ status: false, message: "Missing template id" }, { status: 422 });

  const updates: Record<string, unknown> = { updated_at: new Date(), updated_by: session.id };
  if (body.channels) updates.channels = JSON.stringify(body.channels);
  if (body.status !== undefined) updates.status = Number(body.status);
  if (body.label) updates.label = String(body.label);
  if (body.to) updates.to = Array.isArray(body.to) ? JSON.stringify(body.to) : String(body.to);

  await NotificationTemplate.updateOne({ id }, { $set: updates });

  if (body.mapping) {
    const m = body.mapping;
    if (m.id) {
      await NotificationTemplateContentMapping.updateOne(
        { id: Number(m.id) },
        {
          $set: {
            subject: String(m.subject || ""),
            template_detail: String(m.template_detail || ""),
            mail_subject: String(m.mail_subject || m.subject || ""),
            mail_template_detail: String(m.mail_template_detail || ""),
            sms_subject: String(m.sms_subject || ""),
            sms_template_detail: String(m.sms_template_detail || ""),
            whatsapp_subject: String(m.whatsapp_subject || ""),
            whatsapp_template_detail: String(m.whatsapp_template_detail || ""),
            updated_at: new Date(),
          },
        }
      );
    } else {
      await createWithAutoId(NotificationTemplateContentMapping, "notification_template_content_mapping", {
        template_id: id,
        language: "en",
        user_type: String(m.user_type || "user"),
        subject: String(m.subject || ""),
        template_detail: String(m.template_detail || ""),
        mail_subject: String(m.mail_subject || m.subject || ""),
        mail_template_detail: String(m.mail_template_detail || ""),
        status: 1,
      });
    }
  }

  return NextResponse.json({ status: true, message: "Notification template updated." });
}

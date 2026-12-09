import { v4 as uuidv4 } from "uuid";
import { connectDB } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { triggerRealtimeNotification } from "@/lib/pusher";
import { getSettingsMap, BRAND_NAME } from "@/lib/settings";
import { clearUserBootstrapCache } from "@/lib/bootstrap";
import {
  Notification,
  NotificationTemplate,
  NotificationTemplateContentMapping,
  User,
  ActivityLog,
  WebhookCall,
  createWithAutoId,
} from "@/models";

function interpolateTemplate(template: string, vars: Record<string, unknown>): string {
  if (!template) return "";
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    const val = v === null || v === undefined ? "" : String(v);
    out = out.replace(new RegExp(`\\[\\[\\s*${k}\\s*\\]\\]`, "g"), val);
  }
  return out;
}

export async function dispatchNotification(opts: {
  type: string;
  variables: Record<string, unknown>;
  recipientUserIds?: number[];
  notificationGroup?: string;
}): Promise<void> {
  try {
    await connectDB();
    const settings = await getSettingsMap();
    const vars: Record<string, unknown> = {
      company_name: settings.app_name || BRAND_NAME,
      company_contact_info: `${settings.helpline_number || ""} ${settings.inquriy_email || ""}`.trim(),
      site_url: process.env.NEXT_PUBLIC_APP_URL || "",
      ...opts.variables,
    };

    const template = await NotificationTemplate.findOne({
      type: opts.type,
      deleted_at: null,
    }).lean<Record<string, unknown>>();

    const channels =
      template?.channels && typeof template.channels === "string"
        ? JSON.parse(template.channels)
        : (template?.channels as Record<string, string>) || { IS_MAIL: "1", PUSH_NOTIFICATION: "1" };

    // Determine target users
    const targetIds = new Set<number>(opts.recipientUserIds || []);
    if (targetIds.size === 0 && template?.to) {
      let rolesTo: string[] = [];
      try {
        rolesTo = typeof template.to === "string" ? JSON.parse(template.to) : [];
      } catch {
        rolesTo = [];
      }
      for (const r of rolesTo) {
        if (r === "user" && vars.user_id) targetIds.add(Number(vars.user_id));
        if (r === "doctor" && vars.doctor_id) targetIds.add(Number(vars.doctor_id));
        if (r === "vendor" && vars.vendor_id) targetIds.add(Number(vars.vendor_id));
        if (r === "receptionist" && vars.receptionist_id) targetIds.add(Number(vars.receptionist_id));
        if (r === "pharma" && vars.pharma_id) targetIds.add(Number(vars.pharma_id));
        if (r === "admin") {
          const admin = await User.findOne({ user_type: "admin" }).lean<{ id: number }>();
          if (admin) targetIds.add(Number(admin.id));
        }
      }
    }

    if (targetIds.size === 0) return;

    const users = await User.find({ id: { $in: Array.from(targetIds) } }).lean<
      Array<Record<string, unknown>>
    >();

    for (const u of users) {
      const uid = Number(u.id);
      const userType = String(u.user_type || "user");
      const mapping = template
        ? await NotificationTemplateContentMapping.findOne({
            template_id: template.id,
            $or: [{ user_type: userType }, { user_type: "user" }],
          }).lean<Record<string, unknown>>()
        : null;

      const subject = interpolateTemplate(
        String(mapping?.subject || mapping?.mail_subject || template?.label || opts.type),
        vars
      );
      const plainMsg = interpolateTemplate(
        String(mapping?.template_detail || `${subject} - ${BRAND_NAME}`),
        vars
      );
      const mailHtml = interpolateTemplate(
        String(mapping?.mail_template_detail || `<p>${plainMsg}</p>`),
        vars
      );

      // 1. Store in-app notification (Laravel notifications schema)
      const notifId = uuidv4();
      const now = new Date();
      await Notification.create({
        id: notifId,
        type: "App\\Notifications\\CommonNotification",
        notifiable_type: "App\\Models\\User",
        notifiable_id: uid,
        data: JSON.stringify({
          subject,
          data: {
            ...vars,
            notification_type: opts.type,
            notification_group: opts.notificationGroup || "appointment",
            notification_msg: plainMsg.replace(/<[^>]+>/g, ""),
          },
        }),
        read_at: null,
        created_at: now,
        updated_at: now,
      });
      clearUserBootstrapCache(uid);

      // 2. Realtime Pusher / Beams push
      await triggerRealtimeNotification(uid, {
        id: notifId,
        type: opts.type,
        title: subject,
        message: plainMsg.replace(/<[^>]+>/g, ""),
      });

      // 3. Email channel
      if (String(channels.IS_MAIL) === "1" && u.email) {
        await sendMail({
          to: String(u.email),
          subject,
          html: mailHtml,
          overrideConfig: settings.mail_host
            ? {
                host: settings.mail_host,
                port: Number(settings.mail_port || 465),
                user: settings.mail_username,
                pass: settings.mail_password,
                fromEmail: settings.mail_from_address,
                fromName: settings.mail_from_name || BRAND_NAME,
              }
            : undefined,
        });
      }

      // 4. OneSignal push if enabled in Settings
      if (
        String(channels.PUSH_NOTIFICATION) === "1" &&
        settings.is_one_signal_notification === "1" &&
        settings.onesignal_rest_api_key &&
        u.web_player_id
      ) {
        fetch("https://onesignal.com/api/v1/notifications", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${settings.onesignal_rest_api_key}`,
          },
          body: JSON.stringify({
            app_id: settings.onesignal_app_id,
            include_player_ids: [String(u.web_player_id)],
            headings: { en: subject },
            contents: { en: plainMsg.replace(/<[^>]+>/g, "") },
          }),
        }).catch(() => {});
      }

      // 5. Custom Webhook if enabled
      if (String(channels.IS_CUSTOM_WEBHOOK) === "1" && settings.custom_webhook_url) {
        const payload = { type: opts.type, user_id: uid, subject, data: vars };
        fetch(settings.custom_webhook_url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => {});
        await createWithAutoId(WebhookCall, "webhook_calls", {
          name: opts.type,
          url: settings.custom_webhook_url,
          payload: JSON.stringify(payload),
        });
      }
    }
  } catch (err) {
    console.warn("[Notification] Dispatch warning:", err);
  }
}

export async function logActivity(opts: {
  logName?: string;
  description: string;
  event?: string;
  subjectType?: string;
  subjectId?: number;
  causerId?: number;
  properties?: Record<string, unknown>;
}): Promise<void> {
  try {
    await connectDB();
    await createWithAutoId(ActivityLog, "activity_log", {
      log_name: opts.logName || "default",
      description: opts.description,
      event: opts.event || "updated",
      subject_type: opts.subjectType || null,
      subject_id: opts.subjectId ?? null,
      causer_type: opts.causerId ? "App\\Models\\User" : null,
      causer_id: opts.causerId ?? null,
      properties: JSON.stringify(opts.properties || {}),
    });
  } catch {
    // non-fatal
  }
}

import { v4 as uuidv4 } from "uuid";
import { connectDB } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { triggerRealtimeNotification } from "@/lib/pusher";
import { getSettingsMap, BRAND_NAME, resolveEmailBaseUrl } from "@/lib/settings";
import {
  formatNotificationTypeLabel,
  resolveNotificationGroup,
  resolveNotificationHref,
  sanitizeNotificationText,
} from "@/lib/notification-format";
import {
  Notification,
  NotificationTemplate,
  NotificationTemplateContentMapping,
  User,
  Clinic,
  ClinicsService,
  Receptionist,
  ActivityLog,
  WebhookCall,
  createWithAutoId,
} from "@/models";

interface FallbackTemplateSpec {
  subject: string;
  detail: string;
  to: string[];
  isMail?: boolean;
}

const FALLBACK_TEMPLATES: Record<string, FallbackTemplateSpec> = {
  new_appointment: {
    subject: "New Appointment Booked",
    detail: "New appointment #[[ appointment_id ]] for [[ appointment_services_names ]] on [[ appointment_date ]] at [[ appointment_time ]].",
    to: ["user", "admin", "vendor", "receptionist", "doctor"],
  },
  quick_appointment: {
    subject: "Quick Booking Confirmed",
    detail: "Quick booking #[[ appointment_id ]] scheduled on [[ appointment_date ]] at [[ appointment_time ]] with Dr. [[ doctor_name ]].",
    to: ["user", "admin", "vendor", "receptionist", "doctor"],
  },
  accept_appointment: {
    subject: "Appointment Accepted",
    detail: "Appointment #[[ appointment_id ]] with Dr. [[ doctor_name ]] is confirmed for [[ appointment_date ]] at [[ appointment_time ]].",
    to: ["user", "admin", "vendor", "receptionist"],
  },
  reject_appointment: {
    subject: "Appointment Rejected",
    detail: "Appointment #[[ appointment_id ]] with Dr. [[ doctor_name ]] was rejected.",
    to: ["user", "admin", "vendor"],
  },
  checkout_appointment: {
    subject: "Appointment Completed",
    detail: "Appointment #[[ appointment_id ]] with Dr. [[ doctor_name ]] has been completed.",
    to: ["user", "admin", "vendor", "doctor", "receptionist"],
  },
  cancel_appointment: {
    subject: "Appointment Cancelled",
    detail: "Appointment #[[ appointment_id ]] scheduled for [[ appointment_date ]] at [[ appointment_time ]] has been cancelled.",
    to: ["user", "admin", "vendor", "doctor", "receptionist"],
  },
  reschedule_appointment: {
    subject: "Appointment Rescheduled",
    detail: "Appointment #[[ appointment_id ]] has been rescheduled to [[ appointment_date ]] at [[ appointment_time ]].",
    to: ["user", "admin", "vendor", "doctor", "receptionist"],
  },
  change_appointment_status: {
    subject: "Appointment Status Updated",
    detail: "Appointment #[[ appointment_id ]] status updated to [[ status ]].",
    to: ["user", "admin", "vendor", "doctor", "receptionist"],
  },
  wallet_refund: {
    subject: "Wallet Refund Credited",
    detail: "Your wallet has been credited with a refund of [[ refund_amount ]] for appointment #[[ appointment_id ]].",
    to: ["user"],
  },
  wallet_topup: {
    subject: "Wallet Top-Up Successful",
    detail: "Your wallet was credited with [[ amount ]] via [[ payment_method ]].",
    to: ["user"],
  },
  change_password: {
    subject: "Password Updated",
    detail: "Your account password was changed successfully.",
    to: ["user"],
  },
  resend_user_credentials: {
    subject: "Resend User Credentials",
    detail: "Your MedicsOnline account credentials for [[ user_email ]] have been updated.",
    to: ["user"],
  },
  new_request_service: {
    subject: "New Service Request Found!",
    detail: "A new service request ([[ service_requested ]]) was submitted by [[ vendor_name ]].",
    to: ["admin"],
  },
  accept_request_service: {
    subject: "Service Request Accepted",
    detail: "Your service request #[[ request_id ]] ([[ service_requested ]]) has been accepted and added to system services.",
    to: ["vendor"],
  },
  reject_request_service: {
    subject: "Service Request Rejected",
    detail: "Your service request #[[ request_id ]] ([[ service_requested ]]) was declined by administrator.",
    to: ["vendor"],
  },
  new_incidence: {
    subject: "New Incidence Report Created",
    detail: "Incidence report #[[ id ]] ([[ title ]]) submitted by [[ user_name ]].",
    to: ["admin"],
    isMail: true,
  },
  incidence_reply: {
    subject: "Incidence Report Reply",
    detail: "Admin replied to your incidence report: [[ reply ]]",
    to: ["user"],
    isMail: true,
  },
  add_medicine: {
    subject: "New Medicine Added",
    detail: "Medicine [[ medicine_name ]] has been added to inventory.",
    to: ["doctor", "admin", "vendor", "pharma"],
  },
  add_pharma: {
    subject: "New Pharma Added",
    detail: "Pharmacy partner [[ pharma_name ]] has been registered.",
    to: ["doctor", "admin", "vendor"],
  },
  add_supplier: {
    subject: "New Supplier Added",
    detail: "Supplier [[ supplier_name ]] has been added.",
    to: ["pharma"],
  },
  add_prescription: {
    subject: "New Prescription Added",
    detail: "Prescription #[[ prescription_id ]] has been created.",
    to: ["pharma"],
  },
  expired_medicine: {
    subject: "Medicine Expired",
    detail: "Medicine [[ medicine_name ]] expired on [[ expiry_date ]].",
    to: ["pharma"],
  },
  low_stock_alert: {
    subject: "Low Stock Alert",
    detail: "Medicine [[ medicine_name ]] is running low ([[ available_quantity ]] left).",
    to: ["admin", "pharma", "vendor"],
  },
  pharma_payout: {
    subject: "Pharma Payout Processed",
    detail: "Your payout of [[ total_amount ]] via [[ payment_type ]] has been processed.",
    to: ["pharma"],
  },
  vendor_payout: {
    subject: "Clinic Payout Processed",
    detail: "Your payout of [[ total_amount ]] via [[ payment_type ]] has been processed.",
    to: ["vendor"],
  },
  doctor_payout: {
    subject: "Doctor Payout Processed",
    detail: "Your payout of [[ total_amount ]] via [[ payment_type ]] has been processed.",
    to: ["doctor"],
  },
  vendor_payout_request: {
    subject: "New Payout Request",
    detail: "Clinic admin [[ employee_name ]] requested a payout of [[ total_amount ]].",
    to: ["admin"],
  },
  doctor_payout_request: {
    subject: "New Payout Request",
    detail: "Doctor [[ employee_name ]] requested a payout of [[ total_amount ]].",
    to: ["admin"],
  },
  pharma_payout_request: {
    subject: "New Payout Request",
    detail: "Pharma [[ employee_name ]] requested a payout of [[ total_amount ]].",
    to: ["admin"],
  },
  payout_rejected: {
    subject: "Payout Request Declined",
    detail: "Your payout request #[[ request_id ]] for [[ total_amount ]] was declined: [[ reason ]]",
    to: ["vendor"],
  },
  clinic_registered: {
    subject: "New Clinic Partner Registration",
    detail: "[[ clinic_name ]] registered by [[ vendor_name ]] ([[ vendor_email ]]) and is awaiting verification & approval.",
    to: ["admin"],
    isMail: true,
  },
  clinic_approved: {
    subject: "Clinic Approved & Activated",
    detail: "Your clinic [[ clinic_name ]] has been approved and is now live for patient bookings.",
    to: ["vendor"],
    isMail: true,
  },
  vendor_verified: {
    subject: "Partner Account Verified",
    detail: "Your [[ user_type_label ]] account for [[ user_name ]] has been verified by administrator. You can now sign in.",
    to: ["vendor"],
    isMail: true,
  },
};

function interpolateTemplate(template: string, vars: Record<string, unknown>): string {
  if (!template) return "";
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    const val = v === null || v === undefined ? "" : String(v);
    out = out.replace(new RegExp(`\\[\\[\\s*${k}\\s*\\]\\]`, "g"), val);
  }
  return out;
}

function parseJsonStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean);
  if (typeof val === "string" && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean);
      }
    } catch {
      return [];
    }
  }
  return [];
}

async function hydrateNotificationVariables(
  rawVars: Record<string, unknown>,
  settings: Record<string, string>
): Promise<Record<string, unknown>> {
  const vars: Record<string, unknown> = {
    company_name: settings.app_name || settings.site_name || BRAND_NAME,
    company_contact_info: `${settings.helpline_number || "+234 703 858 7375"} ${
      settings.inquriy_email || settings.email || "support@medicsonline.ng"
    }`.trim(),
    site_url: resolveEmailBaseUrl(undefined, settings),
    ...rawVars,
  };

  if (vars.id !== undefined && vars.appointment_id === undefined) {
    vars.appointment_id = vars.id;
  }
  if (vars.appointment_id !== undefined && vars.id === undefined) {
    vars.id = vars.appointment_id;
  }
  if (vars.service_name && !vars.appointment_services_names) {
    vars.appointment_services_names = vars.service_name;
  }
  if (vars.name && !vars.medicine_name) vars.medicine_name = vars.name;
  if (vars.name && !vars.pharma_name) vars.pharma_name = vars.name;
  if (vars.name && !vars.supplier_name) vars.supplier_name = vars.name;

  const userId = Number(vars.user_id || 0);
  const doctorId = Number(vars.doctor_id || 0);
  const clinicId = Number(vars.clinic_id || 0);
  const serviceId = Number(vars.service_id || 0);

  const userIdsToLoad = [userId, doctorId].filter((n) => n > 0);
  const [users, clinicDoc, svcDoc] = await Promise.all([
    userIdsToLoad.length > 0
      ? User.find({ id: { $in: userIdsToLoad } })
          .select("id first_name last_name email mobile user_type")
          .lean<Array<Record<string, unknown>>>()
      : Promise.resolve([]),
    clinicId > 0 && (!vars.clinic_name || !vars.venue_address || !vars.vendor_id)
      ? Clinic.findOne({ id: clinicId })
          .select("id name address vendor_id")
          .lean<{ id?: number; name?: string; address?: string; vendor_id?: number }>()
      : Promise.resolve(null),
    serviceId > 0 && !vars.appointment_services_names
      ? ClinicsService.findOne({ id: serviceId }).select("id name").lean<{ name?: string }>()
      : Promise.resolve(null),
  ]);

  const userMap = new Map(users.map((u) => [Number(u.id), u]));
  if (userId > 0 && !vars.user_name) {
    const p = userMap.get(userId);
    if (p) {
      const full = `${String(p.first_name || "")} ${String(p.last_name || "")}`.trim();
      if (full) {
        vars.user_name = full;
        if (!vars.patient_name) vars.patient_name = full;
      }
    }
  }
  if (vars.user_name && !vars.patient_name) vars.patient_name = vars.user_name;

  if (doctorId > 0 && !vars.doctor_name) {
    const d = userMap.get(doctorId);
    if (d) {
      const full = `${String(d.first_name || "")} ${String(d.last_name || "")}`.trim();
      if (full) vars.doctor_name = full;
    }
  }

  if (clinicDoc) {
    if (!vars.clinic_name && clinicDoc.name) vars.clinic_name = clinicDoc.name;
    if (!vars.venue_address) {
      vars.venue_address = clinicDoc.address || clinicDoc.name || "";
    }
    if (!vars.vendor_id && clinicDoc.vendor_id) vars.vendor_id = Number(clinicDoc.vendor_id);
  }
  if (!vars.venue_address && vars.clinic_name) {
    vars.venue_address = vars.clinic_name;
  }

  const vendorId = Number(vars.vendor_id || 0);
  if (vendorId > 0 && !vars.vendor_name) {
    const v = await User.findOne({ id: vendorId })
      .select("first_name last_name email")
      .lean<{ first_name?: string; last_name?: string; email?: string }>();
    if (v) {
      const vFull = `${String(v.first_name || "")} ${String(v.last_name || "")}`.trim();
      if (vFull) vars.vendor_name = vFull;
      if (!vars.vendor_email && v.email) vars.vendor_email = v.email;
    }
  }

  if (svcDoc?.name && !vars.appointment_services_names) {
    vars.appointment_services_names = svcDoc.name;
  }
  if (!vars.service_name && vars.appointment_services_names) {
    vars.service_name = vars.appointment_services_names;
  }

  return vars;
}

export async function dispatchNotification(opts: {
  type: string;
  variables: Record<string, unknown>;
  recipientUserIds?: number[];
  includeTemplateRoles?: boolean;
  notificationGroup?: string;
}): Promise<void> {
  try {
    await connectDB();
    const settings = await getSettingsMap();
    const vars = await hydrateNotificationVariables(opts.variables || {}, settings);
    const group = resolveNotificationGroup(opts.type, opts.notificationGroup);

    const template = await NotificationTemplate.findOne({
      type: opts.type,
      deleted_at: null,
    }).lean<Record<string, unknown>>();

    const fallback = FALLBACK_TEMPLATES[opts.type];
    const channels: Record<string, string> =
      template?.channels && typeof template.channels === "string"
        ? JSON.parse(template.channels)
        : (template?.channels as Record<string, string>) || {
            IS_MAIL: fallback?.isMail ? "1" : "0",
            PUSH_NOTIFICATION: "1",
          };

    // Determine target users cleanly by role & tenant clinic context
    const targetIds = new Set<number>(
      (opts.recipientUserIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0)
    );
    const shouldResolveRoles =
      opts.includeTemplateRoles !== undefined
        ? opts.includeTemplateRoles
        : targetIds.size === 0;

    if (shouldResolveRoles) {
      const templateRoles = parseJsonStringArray(template?.to);
      const rolesTo = templateRoles.length > 0 ? templateRoles : fallback?.to || [];
      const clinicId = Number(vars.clinic_id || 0);

      for (const roleRaw of rolesTo) {
        const r = roleRaw === "patient" ? "user" : roleRaw;
        if (r === "admin") {
          const admins = await User.find({
            user_type: { $in: ["admin", "demo_admin"] },
            status: 1,
            deleted_at: null,
          })
            .select("id")
            .lean<Array<{ id: number }>>();
          for (const a of admins) targetIds.add(Number(a.id));
        } else if (r === "user" && Number(vars.user_id || 0) > 0) {
          targetIds.add(Number(vars.user_id));
        } else if (r === "doctor" && Number(vars.doctor_id || 0) > 0) {
          targetIds.add(Number(vars.doctor_id));
        } else if (r === "vendor" || r === "clinic_admin") {
          if (Number(vars.vendor_id || 0) > 0) {
            targetIds.add(Number(vars.vendor_id));
          }
        } else if (r === "receptionist") {
          if (Number(vars.receptionist_id || 0) > 0) {
            targetIds.add(Number(vars.receptionist_id));
          }
          if (clinicId > 0) {
            const recs = await Receptionist.find({ clinic_id: clinicId, deleted_at: null })
              .select("receptionist_id")
              .lean<Array<{ receptionist_id?: number }>>();
            for (const rec of recs) {
              if (rec.receptionist_id) targetIds.add(Number(rec.receptionist_id));
            }
          }
        } else if (r === "pharma") {
          if (Number(vars.pharma_id || 0) > 0) {
            targetIds.add(Number(vars.pharma_id));
          } else {
            const pharmaFilter: Record<string, unknown> = {
              user_type: "pharma",
              status: 1,
              deleted_at: null,
            };
            if (clinicId > 0) pharmaFilter.clinic_id = clinicId;
            const pharmas = await User.find(pharmaFilter)
              .select("id")
              .lean<Array<{ id: number }>>();
            for (const p of pharmas) targetIds.add(Number(p.id));
          }
        }
      }
    }

    if (targetIds.size === 0) return;

    const targetUsers = await User.find({
      id: { $in: Array.from(targetIds) },
      deleted_at: null,
    }).lean<Array<Record<string, unknown>>>();

    for (const u of targetUsers) {
      const uid = Number(u.id);
      const rawType = String(u.user_type || "user").toLowerCase();
      const userType = rawType === "demo_admin" ? "admin" : rawType;
      const recipientFullName = `${String(u.first_name || "")} ${String(u.last_name || "")}`.trim();
      const siteUrl = String(vars.site_url || resolveEmailBaseUrl(undefined, settings)).replace(/\/+$/, "");
      const targetIdRaw =
        vars.appointment_id ??
        vars.id ??
        vars.request_id ??
        vars.clinic_id ??
        vars.prescription_id ??
        vars.incidence_id ??
        vars.medicine_id ??
        null;
      const targetId =
        targetIdRaw !== null && targetIdRaw !== undefined && String(targetIdRaw).trim() !== ""
          ? String(targetIdRaw)
          : null;
      const portalKind: "frontend" | "backend" = userType === "user" ? "frontend" : "backend";
      const relHref = resolveNotificationHref({ group, type: opts.type, targetId, portal: portalKind });
      const actionUrl = `${siteUrl}${relHref}`;

      const recipientVars: Record<string, unknown> = {
        ...vars,
        link: vars.link ? String(vars.link) : actionUrl,
        action_url: actionUrl,
        portal_url: actionUrl,
        logged_in_user_fullname: recipientFullName || BRAND_NAME,
        logged_in_user_role: rawType,
        ...(userType === "admin" && !vars.admin_name ? { admin_name: recipientFullName || "Admin" } : {}),
        ...(userType === "vendor" && !vars.vendor_name ? { vendor_name: recipientFullName || "Clinic Admin" } : {}),
        ...(userType === "receptionist" && !vars.receptionist_name
          ? { receptionist_name: recipientFullName || "Receptionist" }
          : {}),
        ...(userType === "user" && !vars.user_name ? { user_name: recipientFullName || "Patient" } : {}),
      };

      const mapping = template
        ? (await NotificationTemplateContentMapping.findOne({
            template_id: template.id,
            user_type: userType,
          }).lean<Record<string, unknown>>()) ||
          (await NotificationTemplateContentMapping.findOne({
            template_id: template.id,
            user_type: "user",
          }).lean<Record<string, unknown>>())
        : null;

      const rawSubject = String(
        mapping?.subject ||
          mapping?.mail_subject ||
          fallback?.subject ||
          template?.label ||
          formatNotificationTypeLabel(opts.type)
      );
      const rawDetail = String(
        mapping?.template_detail ||
          fallback?.detail ||
          `${rawSubject} - ${BRAND_NAME}`
      );
      const rawMailHtml = String(mapping?.mail_template_detail || `<p>${rawDetail}</p>`);

      const subject = sanitizeNotificationText(
        interpolateTemplate(rawSubject, recipientVars),
        recipientVars
      );
      const plainMsg = sanitizeNotificationText(
        interpolateTemplate(rawDetail, recipientVars),
        recipientVars
      );
      let mailHtml = interpolateTemplate(rawMailHtml, recipientVars);
      if (!/<a\b[^>]*href\s*=/i.test(mailHtml)) {
        mailHtml += `<p style="margin:16px 0;"><a href="${actionUrl}" style="display:inline-block;padding:10px 20px;background:#5670CC;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">View in ${BRAND_NAME}</a></p>
<p style="font-size:13px;color:#555;">Portal link: <a href="${actionUrl}" style="color:#5670CC;">${actionUrl}</a></p>`;
      }

      // 1. Store role-scoped in-app notification (Laravel notifications schema)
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
            ...recipientVars,
            notification_type: opts.type,
            notification_group: group,
            notification_msg: plainMsg,
          },
        }),
        read_at: null,
        created_at: now,
        updated_at: now,
      });

      // 2. Realtime notification broadcast (Pusher)
      await triggerRealtimeNotification(uid, {
        id: notifId,
        type: opts.type,
        title: subject,
        message: plainMsg,
        data: recipientVars,
      });

      // 3. Send Email if mail enabled & template mail channel active
      const shouldSendMail =
        (String(channels.IS_MAIL) === "1" || fallback?.isMail === true) &&
        Boolean(u.email);
      if (shouldSendMail) {
        await sendMail({
          to: String(u.email),
          baseUrl: siteUrl,
          subject,
          html: mailHtml,
          text: `${plainMsg}\n\nOpen: ${actionUrl}`,
        }).catch(() => undefined);
      }

      // 4. Optional OneSignal Web Push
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
            contents: { en: plainMsg },
          }),
        }).catch(() => {});
      }
    }

    // 5. Optional Custom Webhook
    if (String(channels.IS_CUSTOM_WEBHOOK) === "1" && settings.custom_webhook_url) {
      const payload = JSON.stringify({ event: opts.type, data: vars, timestamp: new Date().toISOString() });
      const webhookUrl = String(settings.custom_webhook_url);
      await createWithAutoId(WebhookCall, "webhook_calls", {
        name: opts.type,
        url: webhookUrl,
        payload,
      }).catch(() => {});
      fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      }).catch(() => {});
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
      subject_id: opts.subjectId || null,
      causer_type: opts.causerId ? "App\\Models\\User" : null,
      causer_id: opts.causerId || null,
      properties: JSON.stringify(opts.properties || {}),
    });
  } catch (err) {
    console.warn("[ActivityLog] Warning:", err);
  }
}

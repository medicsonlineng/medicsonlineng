export interface FormattedNotification {
  id: string;
  notifiable_id: number;
  notification_type: string;
  notification_group: string;
  subject: string;
  type_label: string;
  message: string;
  is_read: boolean;
  read_at: string | null;
  target_id: string | null;
  href: string;
  date_label: string;
  time_label: string;
  relative_time: string;
  created_at: string;
  user_id?: number;
  user_name?: string;
  user_avatar?: string;
  doctor_name?: string;
  clinic_name?: string;
}

/**
 * Strip HTML tags and cleanly backfill or remove any legacy unresolved `[[ token ]]` placeholders.
 */
export function sanitizeNotificationText(
  rawText: unknown,
  fallbackMap: Record<string, unknown> = {}
): string {
  let out = String(rawText ?? "")
    .replace(/<div[^>]*class=["']?sharing-aria-region["']?[^>]*>[\s\S]*?<\/div>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&rsquo;/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();

  if (!out) return "";

  out = out.replace(/\[\[\s*([a-zA-Z0-9_]+)\s*\]\]/g, (_, key: string) => {
    const k = key.toLowerCase();
    const direct = fallbackMap[key] ?? fallbackMap[k];
    if (direct !== undefined && direct !== null && String(direct).trim() !== "") {
      return String(direct).trim();
    }
    if (k === "appointment_id" && fallbackMap.id) return String(fallbackMap.id);
    if (k === "doctor_name") return "your specialist";
    if (k === "user_name" || k === "patient_name") return "Patient";
    if (k === "vendor_name") return "Clinic Admin";
    if (k === "clinic_name" || k === "venue_address") return "the clinic";
    if (k === "user_password") return "(set at registration)";
    if (k === "company_name") return "MedicsOnline";
    return "";
  });

  // Clean up punctuation spacing left behind if any optional token resolved empty
  return out
    .replace(/Dr\.\s+your specialist/gi, "your specialist")
    .replace(/\s+#(?:\s|$|\.)/g, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function resolveNotificationGroup(type: string, explicitGroup?: unknown): string {
  const g = String(explicitGroup || "").trim().toLowerCase();
  const t = String(type || "").trim().toLowerCase();

  if (t.includes("request_service") || g === "requestservice" || g === "request_service") {
    return "requestservice";
  }
  if (t.includes("incidence") || g === "incidence" || g === "incidences") {
    return "incidence";
  }
  if (t.includes("wallet") || g === "wallet") {
    return "wallet";
  }
  if (t.includes("clinic") || t.includes("vendor_verified") || g === "clinic") {
    return "clinic";
  }
  if (t.includes("payout") || g === "payout") {
    return "payout";
  }
  if (t.includes("expired") || t.includes("stock") || t.includes("medicine") || g === "medicine") {
    return "medicine";
  }
  if (t.includes("prescription") || g === "prescription") {
    return "prescription";
  }
  if (t.includes("supplier") || g === "supplier") {
    return "supplier";
  }
  if (t.includes("pharma") || g === "pharma") {
    return "pharma";
  }
  if (t.includes("password") || t.includes("credentials") || g === "account") {
    return "account";
  }
  if (g && g !== "appointment") return g;
  return "appointment";
}

export function formatPhpDate(input: unknown): string {
  const d = input ? new Date(String(input)) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const day = String(d.getDate()).padStart(2, "0");
  const mon = String(d.getMonth() + 1).padStart(2, "0");
  const yr = d.getFullYear();
  return `${day}/${mon}/${yr}`;
}

export function formatPhpTime(input: unknown): string {
  const d = input ? new Date(String(input)) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatRelativeTime(input: unknown): string {
  const d = input ? new Date(String(input)) : new Date();
  if (Number.isNaN(d.getTime())) return "just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return diffSec <= 5 ? "just now" : `${diffSec} seconds ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? "" : "s"} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? "" : "s"} ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay} day${diffDay === 1 ? "" : "s"} ago`;
  const diffMon = Math.floor(diffDay / 30);
  if (diffMon < 12) return `${diffMon} month${diffMon === 1 ? "" : "s"} ago`;
  const diffYr = Math.floor(diffMon / 12);
  return `${diffYr} year${diffYr === 1 ? "" : "s"} ago`;
}

export function formatNotificationTypeLabel(type: string): string {
  const t = String(type || "").trim();
  if (!t) return "Notification";
  return t
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function resolveNotificationHref(opts: {
  group: string;
  type: string;
  targetId: string | null;
  portal: "frontend" | "backend";
}): string {
  const { group, type, targetId, portal } = opts;

  if (portal === "frontend") {
    if (group === "appointment" && targetId) return `/appointment-details/${targetId}`;
    if (group === "appointment") return "/appointment-list";
    if (group === "wallet") return "/wallet-history";
    if (group === "incidence") return "/incidence";
    if (group === "account") return "/account-setting";
    return "/user-notifications";
  }

  if (group === "appointment") {
    return targetId
      ? `/app/appointments/clinicAppointmentDetail/${targetId}`
      : "/app/appointments";
  }
  if (group === "requestservice") return "/app/requestservices";
  if (group === "incidence") return "/app/incidences";
  if (group === "clinic") {
    if (type === "vendor_verified") return "/app/multivendors";
    return "/app/clinics";
  }
  if (group === "payout") return "/app/earnings";
  if (group === "medicine") {
    if (type === "expired_medicine") return "/app/expired-medicine";
    return "/app/medicines";
  }
  if (group === "prescription") return "/app/prescriptions";
  if (group === "pharma") return "/app/pharma";
  if (group === "supplier") return "/app/suppliers";
  if (group === "account") {
    if (type === "resend_user_credentials") return "/app/multivendors";
    return "/app/profile";
  }
  return "/app/notifications";
}

export function formatStoredNotification(
  row: Record<string, unknown>,
  opts: {
    portal: "frontend" | "backend";
    actorUser?: { first_name?: unknown; last_name?: unknown; avatar?: unknown; file_url?: unknown } | null;
  }
): FormattedNotification {
  let parsed: Record<string, unknown> = {};
  try {
    parsed =
      typeof row.data === "string"
        ? (JSON.parse(row.data) as Record<string, unknown>)
        : ((row.data as Record<string, unknown>) || {});
  } catch {
    parsed = {};
  }

  const inner = (parsed.data as Record<string, unknown>) || parsed || {};
  const notifType = String(inner.notification_type || parsed.notification_type || row.type || "notification");
  const group = resolveNotificationGroup(
    notifType,
    inner.notification_group || parsed.notification_group
  );

  const rawTarget =
    inner.appointment_id ??
    inner.id ??
    inner.request_id ??
    inner.clinic_id ??
    inner.prescription_id ??
    inner.incidence_id ??
    inner.medicine_id ??
    null;
  const targetId =
    rawTarget !== null && rawTarget !== undefined && String(rawTarget).trim() !== ""
      ? String(rawTarget)
      : null;

  const subject = sanitizeNotificationText(
    parsed.subject || inner.subject || formatNotificationTypeLabel(notifType),
    inner
  );

  const message = sanitizeNotificationText(
    inner.notification_msg || inner.messages || parsed.subject || subject,
    inner
  );

  const actorName = opts.actorUser
    ? `${String(opts.actorUser.first_name || "")} ${String(opts.actorUser.last_name || "")}`.trim()
    : "";

  const userName = String(inner.user_name || inner.patient_name || actorName || "System").trim();
  const createdAt = row.created_at ? String(row.created_at) : new Date().toISOString();

  return {
    id: String(row.id || ""),
    notifiable_id: Number(row.notifiable_id || 0),
    notification_type: notifType,
    notification_group: group,
    subject: subject || formatNotificationTypeLabel(notifType),
    type_label: formatNotificationTypeLabel(notifType),
    message: message || subject,
    is_read: Boolean(row.read_at),
    read_at: row.read_at ? String(row.read_at) : null,
    target_id: targetId,
    href: resolveNotificationHref({ group, type: notifType, targetId, portal: opts.portal }),
    date_label: formatPhpDate(createdAt),
    time_label: formatPhpTime(createdAt),
    relative_time: formatRelativeTime(createdAt),
    created_at: createdAt,
    user_id: Number(inner.user_id || inner.vendor_id || row.notifiable_id || 0) || undefined,
    user_name: userName,
    user_avatar:
      typeof opts.actorUser?.file_url === "string" && opts.actorUser.file_url
        ? opts.actorUser.file_url
        : typeof opts.actorUser?.avatar === "string" && opts.actorUser.avatar
        ? opts.actorUser.avatar
        : "/img/avatar/avatar.webp",
    doctor_name: inner.doctor_name ? String(inner.doctor_name) : undefined,
    clinic_name: inner.clinic_name || inner.venue_address ? String(inner.clinic_name || inner.venue_address) : undefined,
  };
}

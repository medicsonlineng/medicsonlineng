import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { clearUserBootstrapCache } from "@/lib/bootstrap";
import { Notification, User } from "@/models";

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const isAdmin = session.roles.includes("admin") || session.roles.includes("demo_admin");
  const filter = isAdmin ? {} : { notifiable_id: session.id };
  const list = await Notification.find(filter)
    .sort({ created_at: -1 })
    .limit(100)
    .lean<Array<Record<string, unknown>>>();

  const parsedItems = list.map((n) => {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = typeof n.data === "string" ? JSON.parse(n.data) : ((n.data as Record<string, unknown>) || {});
    } catch {
      parsed = {};
    }
    const inner = (parsed.data as Record<string, unknown>) || {};
    const uid = Number(inner.user_id || inner.vendor_id || n.notifiable_id || 0);
    return { raw: n, parsed, inner, uid };
  });

  const userIds = Array.from(new Set(parsedItems.map((p) => p.uid).filter(Boolean)));
  const users = userIds.length
    ? await User.find({ id: { $in: userIds } })
        .select("id first_name last_name email profile_image")
        .lean<Array<Record<string, unknown>>>()
    : [];
  const uMap = new Map(users.map((u) => [Number(u.id), u]));

  const formatted = parsedItems.map(({ raw: n, parsed, inner, uid }) => {
    const u = uMap.get(uid);
    const notifType = String(inner.notification_type || "notification");
    const targetId = inner.id ?? inner.request_id ?? inner.prescription_id ?? null;
    const rawHref =
      String(inner.notification_group || "") === "appointment" && targetId
        ? `/app/appointments/clinicAppointmentDetail/${targetId}`
        : String(inner.notification_group || "") === "requestservice"
        ? "/app/requestservices"
        : String(inner.notification_group || "") === "incidence" || notifType.includes("incidence")
        ? "/app/incidence"
        : "/app/notifications";

    return {
      id: String(n.id),
      notifiable_id: Number(n.notifiable_id || 0),
      subject: String(parsed.subject || notifType.replace(/_/g, " ") || "Notification"),
      type_label: notifType.replace(/_/g, " "),
      message: String(inner.notification_msg || inner.messages || parsed.subject || ""),
      group: String(inner.notification_group || "system"),
      target_id: targetId ? String(targetId) : null,
      href: rawHref,
      user_name: String(
        inner.user_name || (u ? `${u.first_name || ""} ${u.last_name || ""}`.trim() : "") || "System"
      ),
      user_email: String(u?.email || ""),
      user_avatar: String(u?.profile_image || "/img/avatar/avatar.webp"),
      read_at: n.read_at || null,
      created_at: n.created_at,
    };
  });

  const unreadCount = formatted.filter((x) => !x.read_at).length;

  return NextResponse.json({ status: true, data: formatted, unread_count: unreadCount });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await request.json();
  const action = String(body.action || "");
  const isAdmin = session.roles.includes("admin") || session.roles.includes("demo_admin");
  const scope = isAdmin ? {} : { notifiable_id: session.id };

  if (action === "mark_read" && body.id) {
    await Notification.updateOne({ id: String(body.id) }, { $set: { read_at: new Date() } });
    clearUserBootstrapCache(session.id);
    return NextResponse.json({ status: true, message: "Marked as read." });
  }

  if (action === "mark_all_read") {
    await Notification.updateMany({ ...scope, read_at: null }, { $set: { read_at: new Date() } });
    clearUserBootstrapCache(session.id);
    return NextResponse.json({ status: true, message: "All notifications marked as read." });
  }

  if (action === "delete" && body.id) {
    await Notification.deleteOne({ id: String(body.id) });
    clearUserBootstrapCache(session.id);
    return NextResponse.json({ status: true, message: "Notification removed." });
  }

  if (action === "delete_all") {
    await Notification.deleteMany(scope);
    clearUserBootstrapCache(session.id);
    return NextResponse.json({ status: true, message: "All notifications cleared." });
  }

  return NextResponse.json({ status: false, message: "Unknown action" }, { status: 400 });
}

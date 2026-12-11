import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Notification, User } from "@/models";
import { formatStoredNotification } from "@/lib/notification-format";

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const limitParam = Number(request.nextUrl.searchParams.get("limit") || 100);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 200) : 100;

  // Strictly scope notifications to the authenticated user (PHP parity: auth()->user()->notifications)
  const filter = { notifiable_id: session.id };
  const [list, unreadTotal] = await Promise.all([
    Notification.find(filter)
      .sort({ created_at: -1 })
      .limit(limit)
      .lean<Array<Record<string, unknown>>>(),
    Notification.countDocuments({ notifiable_id: session.id, read_at: null }),
  ]);

  const userIds = Array.from(
    new Set(
      list
        .map((n) => {
          try {
            const p = typeof n.data === "string" ? JSON.parse(n.data) : (n.data as Record<string, unknown>);
            const inner = (p?.data as Record<string, unknown>) || p || {};
            return Number(inner.user_id || inner.vendor_id || n.notifiable_id || 0);
          } catch {
            return Number(n.notifiable_id || 0);
          }
        })
        .filter((n) => Number.isFinite(n) && n > 0)
    )
  );

  const users = userIds.length
    ? await User.find({ id: { $in: userIds } })
        .select("id first_name last_name email avatar file_url")
        .lean<Array<Record<string, unknown>>>()
    : [];
  const userMap = new Map(users.map((u) => [Number(u.id), u]));

  const formatted = list.map((n) => {
    let uid = Number(n.notifiable_id || 0);
    try {
      const p = typeof n.data === "string" ? JSON.parse(n.data) : (n.data as Record<string, unknown>);
      const inner = (p?.data as Record<string, unknown>) || p || {};
      uid = Number(inner.user_id || inner.vendor_id || n.notifiable_id || 0);
    } catch {
      uid = Number(n.notifiable_id || 0);
    }
    const actor = userMap.get(uid) || null;
    const item = formatStoredNotification(n, { portal: "backend", actorUser: actor });
    return {
      ...item,
      // Keep backward-compatible field aliases used by Notifications page
      group: item.notification_group,
      user_email: actor?.email ? String(actor.email) : "",
    };
  });

  return NextResponse.json({
    status: true,
    data: formatted,
    unread_count: unreadTotal,
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await request.json();
  const action = String(body.action || "");
  const scope = { notifiable_id: session.id };

  if (action === "mark_read" && body.id) {
    await Notification.updateOne(
      { id: String(body.id), ...scope },
      { $set: { read_at: new Date(), updated_at: new Date() } }
    );
    return NextResponse.json({ status: true, message: "Marked as read." });
  }

  if (action === "mark_all_read") {
    await Notification.updateMany(
      { ...scope, read_at: null },
      { $set: { read_at: new Date(), updated_at: new Date() } }
    );
    return NextResponse.json({ status: true, message: "All notifications marked as read." });
  }

  if (action === "delete" && body.id) {
    await Notification.deleteOne({ id: String(body.id), ...scope });
    return NextResponse.json({ status: true, message: "Notification removed." });
  }

  if (action === "delete_all") {
    await Notification.deleteMany(scope);
    return NextResponse.json({ status: true, message: "All notifications cleared." });
  }

  return NextResponse.json({ status: false, message: "Unknown action" }, { status: 400 });
}

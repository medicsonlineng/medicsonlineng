import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { Notification } from "@/models";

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

  const formatted = list.map((n) => {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = typeof n.data === "string" ? JSON.parse(n.data) : ((n.data as Record<string, unknown>) || {});
    } catch {
      parsed = {};
    }
    const inner = (parsed.data as Record<string, unknown>) || {};
    return {
      id: String(n.id),
      notifiable_id: Number(n.notifiable_id || 0),
      subject: String(parsed.subject || inner.notification_type || "Notification"),
      message: String(inner.notification_msg || parsed.subject || ""),
      group: String(inner.notification_group || "system"),
      read_at: n.read_at || null,
      created_at: n.created_at,
    };
  });

  return NextResponse.json({ status: true, data: formatted });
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
    return NextResponse.json({ status: true, message: "Marked as read." });
  }

  if (action === "mark_all_read") {
    await Notification.updateMany({ ...scope, read_at: null }, { $set: { read_at: new Date() } });
    return NextResponse.json({ status: true, message: "All notifications marked as read." });
  }

  if (action === "delete" && body.id) {
    await Notification.deleteOne({ id: String(body.id) });
    return NextResponse.json({ status: true, message: "Notification removed." });
  }

  if (action === "delete_all") {
    await Notification.deleteMany(scope);
    return NextResponse.json({ status: true, message: "All notifications cleared." });
  }

  return NextResponse.json({ status: false, message: "Unknown action" }, { status: 400 });
}

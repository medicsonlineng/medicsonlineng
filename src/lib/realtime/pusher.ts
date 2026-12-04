import Pusher from "pusher";
import PushNotifications from "@pusher/push-notifications-server";
import { connectDB } from "@/lib/db/mongoose";
import { AdminNotification, BasicSettings } from "@/lib/models";

export interface PublicPusherConfig {
  pusherKey: string;
  pusherCluster: string;
  beamsInstanceId: string;
}

export function extractPublicPusherConfig(settings?: {
  broadcast_config?: {
    method?: string;
    app_id?: string;
    primary_key?: string;
    secret_key?: string;
    cluster?: string;
  } | null;
  push_notification_config?: {
    method?: string;
    instance_id?: string;
    primary_key?: string;
  } | null;
} | null): PublicPusherConfig {
  const cfg = settings?.broadcast_config;
  const hasDbBroadcast = Boolean(cfg?.app_id && cfg?.primary_key && cfg?.secret_key);
  const pusherKey = (hasDbBroadcast ? cfg!.primary_key : process.env.PUSHER_KEY || process.env.NEXT_PUBLIC_PUSHER_KEY || cfg?.primary_key) || "";
  const pusherCluster =
    (hasDbBroadcast
      ? cfg?.cluster || process.env.PUSHER_CLUSTER || process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "ap2"
      : process.env.PUSHER_CLUSTER || process.env.NEXT_PUBLIC_PUSHER_CLUSTER || cfg?.cluster || "ap2") || "ap2";
  const beamsInstanceId =
    settings?.push_notification_config?.instance_id ||
    process.env.PUSHER_BEAMS_INSTANCE_ID ||
    "";

  return { pusherKey, pusherCluster, beamsInstanceId };
}

async function getPusherServer(): Promise<Pusher | null> {
  await connectDB();
  const settings = await BasicSettings.findOne().lean();
  const cfg = settings?.broadcast_config;
  const hasDbBroadcast = Boolean(cfg?.app_id && cfg?.primary_key && cfg?.secret_key);
  const appId = hasDbBroadcast ? cfg!.app_id : process.env.PUSHER_APP_ID;
  const key = hasDbBroadcast ? cfg!.primary_key : process.env.PUSHER_KEY;
  const secret = hasDbBroadcast ? cfg!.secret_key : process.env.PUSHER_SECRET;
  const cluster = hasDbBroadcast
    ? cfg?.cluster || process.env.PUSHER_CLUSTER || "ap2"
    : process.env.PUSHER_CLUSTER || cfg?.cluster || "ap2";
  if (!appId || !key || !secret) return null;
  return new Pusher({ appId, key, secret, cluster, useTLS: true });
}

export async function broadcastSupportMessage(
  ticketToken: string,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const pusher = await getPusherServer();
    if (!pusher) return;
    await pusher.trigger(
      `support.conversation.${ticketToken}`,
      "support-conversation",
      payload
    );
  } catch (err) {
    console.error("[pusher-support-error]", err);
  }
}

export async function broadcastAdminNotification(
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const pusher = await getPusherServer();
    if (!pusher) return;
    // Matches exact Laravel NotificationEvent name: channel "admin", event "dashbord-push"
    await pusher.trigger("admin", "dashbord-push", payload);
  } catch (err) {
    console.error("[pusher-admin-error]", err);
  }
}

export async function notifyAdminEvent(params: {
  type?: string;
  title: string;
  subtitle?: string;
  image?: string;
  href?: string;
  kind?: "ticket" | "booking" | "home_service" | "withdraw" | "kyc" | "contact" | "auth" | "subscribe";
}): Promise<void> {
  try {
    await connectDB();
    const now = new Date();
    const timeLabel = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const doc = await AdminNotification.create({
      type: params.type || "SIDE_NAV",
      message: {
        title: params.title,
        subtitle: params.subtitle || "",
        time: timeLabel,
        image: params.image || "",
        href: params.href || "",
        kind: params.kind || "booking",
      },
    });
    await broadcastAdminNotification({
      message: {
        _id: doc._id.toString(),
        title: params.title,
        subtitle: params.subtitle || "",
        time: timeLabel,
        image: params.image || "",
        href: params.href || "",
        kind: params.kind || "booking",
      },
    });
  } catch (err) {
    console.error("[notify-admin-event-error]", err);
  }
}

export async function broadcastUserNotification(
  userId: string,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const pusher = await getPusherServer();
    if (!pusher) return;
    await pusher.trigger(`user.${userId}`, "user-push", payload);
  } catch (err) {
    console.error("[pusher-user-error]", err);
  }
}

export async function broadcastHospitalNotification(
  hospitalId: string,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const pusher = await getPusherServer();
    if (!pusher) return;
    await pusher.trigger(`hospital.${hospitalId}`, "hospital-push", payload);
  } catch (err) {
    console.error("[pusher-hospital-error]", err);
  }
}

export function makePusherBeamsUserId(
  role: "user" | "hospital" | "admin",
  id: string,
  originOverride?: string
): string {
  const appUrl = (originOverride || process.env.NEXT_PUBLIC_APP_URL || "localhost")
    .replace(/^https?:\/\//, "")
    .replace(/[^a-zA-Z0-9-]/g, "-");
  return `${appUrl}-${role}-${id}`;
}

export async function getBeamsClient(scope: "user" | "hospital" | "any" = "any"): Promise<PushNotifications | null> {
  await connectDB();
  const settings = await BasicSettings.findOne().lean();
  if (scope === "user" && settings?.push_notification === false) return null;
  if (scope === "hospital" && settings?.hospital_push_notification === false) return null;
  if (
    scope === "any" &&
    settings?.push_notification === false &&
    settings?.hospital_push_notification === false
  ) {
    return null;
  }
  const cfg = settings?.push_notification_config;
  const instanceId = cfg?.instance_id || process.env.PUSHER_BEAMS_INSTANCE_ID;
  const secretKey = cfg?.primary_key || process.env.PUSHER_BEAMS_PRIMARY_KEY;
  if (!instanceId || !secretKey) return null;
  return new PushNotifications({ instanceId, secretKey });
}

export async function sendChunkedBeamsPush(params: {
  userIds: string[];
  title: string;
  body: string;
  icon?: string;
}): Promise<{ ok: boolean; batches: number; error?: string }> {
  const client = await getBeamsClient();
  if (!client) {
    return { ok: false, batches: 0, error: "Pusher Beams is not configured" };
  }
  const chunkSize = 900;
  let batches = 0;
  for (let i = 0; i < params.userIds.length; i += chunkSize) {
    const chunk = params.userIds.slice(i, i + chunkSize);
    await client.publishToUsers(chunk, {
      web: {
        notification: {
          title: params.title,
          body: params.body,
          icon: params.icon,
        },
      },
    });
    batches++;
  }
  return { ok: true, batches };
}

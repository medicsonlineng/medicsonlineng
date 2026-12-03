import Pusher from "pusher";
import PushNotifications from "@pusher/push-notifications-server";
import { connectDB } from "@/lib/db/mongoose";
import { BasicSettings } from "@/lib/models";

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

export function makePusherBeamsUserId(
  role: "user" | "admin",
  id: string
): string {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "localhost")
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

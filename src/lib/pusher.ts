import Pusher from "pusher";
import PushNotifications from "@pusher/push-notifications-server";

let pusherServer: Pusher | null = null;
let beamsClient: PushNotifications | null = null;

export function getPusherServer(): Pusher | null {
  if (!process.env.PUSHER_APP_ID || !process.env.PUSHER_KEY || !process.env.PUSHER_SECRET) {
    return null;
  }
  if (!pusherServer) {
    pusherServer = new Pusher({
      appId: process.env.PUSHER_APP_ID,
      key: process.env.PUSHER_KEY,
      secret: process.env.PUSHER_SECRET,
      cluster: process.env.PUSHER_CLUSTER || "mt1",
      useTLS: true,
    });
  }
  return pusherServer;
}

export function getBeamsClient(): PushNotifications | null {
  if (!process.env.PUSHER_BEAMS_INSTANCE_ID || !process.env.PUSHER_BEAMS_PRIMARY_KEY) {
    return null;
  }
  if (!beamsClient) {
    beamsClient = new PushNotifications({
      instanceId: process.env.PUSHER_BEAMS_INSTANCE_ID,
      secretKey: process.env.PUSHER_BEAMS_PRIMARY_KEY,
    });
  }
  return beamsClient;
}

export async function triggerRealtimeNotification(
  userId: number,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const pusher = getPusherServer();
    if (pusher) {
      await pusher.trigger(`user-${userId}`, "notification", payload);
    }
    const beams = getBeamsClient();
    if (beams && payload.title) {
      await beams.publishToInterests([`user-${userId}`], {
        web: {
          notification: {
            title: String(payload.title || "MedicsOnline"),
            body: String(payload.message || ""),
          },
        },
      });
    }
  } catch (err) {
    console.warn("[Pusher] Realtime dispatch warning:", err);
  }
}

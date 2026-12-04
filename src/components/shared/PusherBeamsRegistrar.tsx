"use client";

import { useEffect } from "react";

declare global {
  interface Window {
    PusherPushNotifications?: {
      TokenProvider: new (opts: { url: string; headers?: Record<string, string> }) => unknown;
      Client: new (opts: { instanceId: string; serviceWorkerRegistration?: ServiceWorkerRegistration }) => {
        start: () => Promise<{
          setUserId: (userId: string, tokenProvider: unknown) => Promise<void>;
        }>;
      };
    };
  }
}

export default function PusherBeamsRegistrar({
  role,
  actorId,
  instanceId,
}: {
  role: "admin" | "hospital" | "user";
  actorId?: string;
  instanceId?: string;
}) {
  useEffect(() => {
    if (!instanceId || !actorId || typeof window === "undefined") return;
    if (!("Notification" in window) || !("serviceWorker" in navigator)) return;

    let cancelled = false;

    const registerBeams = async () => {
      try {
        // Only register after loading official CDN script if not yet loaded
        if (!window.PusherPushNotifications) {
          await new Promise<void>((resolve, reject) => {
            const existing = document.querySelector<HTMLScriptElement>(
              'script[src*="push-notifications-cdn.js"]'
            );
            if (existing) {
              existing.addEventListener("load", () => resolve(), { once: true });
              existing.addEventListener("error", () => reject(new Error("CDN load failed")), { once: true });
              setTimeout(resolve, 1500);
              return;
            }
            const script = document.createElement("script");
            script.src = "https://js.pusher.com/beams/1.0/push-notifications-cdn.js";
            script.async = true;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("CDN load failed"));
            document.head.appendChild(script);
          });
        }
        if (cancelled || !window.PusherPushNotifications) return;

        let registration: ServiceWorkerRegistration | undefined;
        try {
          registration = await navigator.serviceWorker.register("/service-worker.js");
        } catch {
          // Ignore service worker registration errors in unsupported/HTTP contexts
          return;
        }
        if (cancelled || !registration) return;

        const hostKey = (process.env.NEXT_PUBLIC_APP_URL || window.location.origin)
          .replace(/^https?:\/\//, "")
          .replace(/[^a-zA-Z0-9-]/g, "-");
        const beamsUserId = `${hostKey}-${role}-${actorId}`;

        const tokenProvider = new window.PusherPushNotifications.TokenProvider({
          url: `/api/pusher/beams-auth?role=${role}`,
        });
        const beamsClient = new window.PusherPushNotifications.Client({
          instanceId,
          serviceWorkerRegistration: registration,
        });
        const started = await beamsClient.start();
        await started.setUserId(beamsUserId, tokenProvider);
      } catch {
        // Silent fail when notification permission is denied or blocked
      }
    };

    void registerBeams();
    return () => {
      cancelled = true;
    };
  }, [role, actorId, instanceId]);

  return null;
}

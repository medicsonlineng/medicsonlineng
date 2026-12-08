"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { resolveCurrentClientLocation } from "@/lib/client-geolocation";
import {
  persistUserGeoClient,
  readUserGeoClient,
  shouldUpgradeUserGeo,
  type UserGeoLocation,
} from "@/lib/geo-cookie";
import { calculateDistanceKm } from "@/lib/location";

const SESSION_GPS_KEY = "medics_silent_gps_attempted_v1";
const SESSION_DETECT_KEY = "medics_silent_detect_attempted_v1";
const GEO_RELEVANT_PATHS = new Set(["/", "/services", "/search", "/clinics"]);

/**
 * Runs silently on frontend visits to detect each user's current location
 * (Edge/IP passive baseline + silent browser geolocation when granted/supported)
 * and persists it into a per-user cookie (`medics_user_geo`), refreshing SSR views
 * that rank services by nearest hospital without any intrusive prompts or toasts.
 */
export function SilentLocationSync() {
  const router = useRouter();
  const pathname = usePathname();
  const startedRef = useRef(false);
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    let cancelled = false;

    const refreshIfNeeded = () => {
      if (cancelled) return;
      const p = pathRef.current || "/";
      if (
        GEO_RELEVANT_PATHS.has(p) ||
        p.startsWith("/services") ||
        p.startsWith("/search")
      ) {
        router.refresh();
      }
    };

    const runPassiveEdgeOrIpDetect = async () => {
      try {
        if (window.sessionStorage.getItem(SESSION_DETECT_KEY) && readUserGeoClient()) {
          return;
        }
        window.sessionStorage.setItem(SESSION_DETECT_KEY, "1");
        const cur = readUserGeoClient();
        if (cur && (cur.source === "gps" || cur.source === "manual")) {
          return;
        }
        const res = await fetch("/api/location/detect", { cache: "no-store" });
        const d = (await res.json()) as {
          status?: boolean;
          source?: "edge" | "ip";
          lat?: number;
          lng?: number;
          city?: string;
          state?: string;
          label?: string;
        };
        if (cancelled || !d.status || typeof d.lat !== "number" || typeof d.lng !== "number") {
          return;
        }
        const latest = readUserGeoClient();
        const incoming: UserGeoLocation = {
          lat: d.lat,
          lng: d.lng,
          label: d.label || [d.city, d.state].filter(Boolean).join(", ") || undefined,
          city: d.city || undefined,
          state: d.state || undefined,
          source: d.source === "edge" ? "edge" : "ip",
          ts: Date.now(),
        };
        const movedKm = latest
          ? calculateDistanceKm(latest.lat, latest.lng, incoming.lat, incoming.lng)
          : 999;
        if (shouldUpgradeUserGeo(latest, incoming, movedKm)) {
          persistUserGeoClient(incoming);
          refreshIfNeeded();
        }
      } catch {
        // Silent failure by design
      }
    };

    const runBrowserGeo = async (permissionGranted: boolean) => {
      try {
        const cur = readUserGeoClient();
        if (!permissionGranted && window.sessionStorage.getItem(SESSION_GPS_KEY)) {
          return;
        }
        if (!permissionGranted && cur && (cur.source === "gps" || cur.source === "manual")) {
          return;
        }
        window.sessionStorage.setItem(SESSION_GPS_KEY, "1");

        const loc = await resolveCurrentClientLocation();
        if (cancelled || !loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
          return;
        }
        // resolveCurrentClientLocation already persists when shouldUpgradeUserGeo passes;
        // refresh active SSR page if location actually changed or became exact GPS.
        const movedKm = cur
          ? calculateDistanceKm(cur.lat, cur.lng, loc.latitude, loc.longitude)
          : 999;
        if (!cur || cur.source !== "gps" || movedKm > 1.0) {
          refreshIfNeeded();
        }
      } catch {
        // Silent failure by design
      }
    };

    (async () => {
      try {
        const cur = readUserGeoClient();
        let permState: PermissionState | "unknown" = "unknown";
        if (typeof navigator !== "undefined" && navigator.permissions?.query) {
          try {
            const st = await navigator.permissions.query({
              name: "geolocation" as PermissionName,
            });
            permState = st.state;
          } catch {
            permState = "unknown";
          }
        }

        if (permState === "granted") {
          await runBrowserGeo(true);
          return;
        }

        if (permState === "denied") {
          if (!cur) await runPassiveEdgeOrIpDetect();
          return;
        }

        // First-time visitor ("prompt" or unsupported Permissions API):
        // Immediately detect edge/IP baseline silently, and attempt one silent browser location check
        // unless GPS/manual was already saved recently.
        const needsPassive =
          !cur ||
          (cur.source !== "gps" &&
            cur.source !== "manual" &&
            Date.now() - Number(cur.ts || 0) > 30 * 60 * 1000);
        if (needsPassive) {
          await runPassiveEdgeOrIpDetect();
        }
        if (!cur || (cur.source !== "gps" && cur.source !== "manual")) {
          void runBrowserGeo(false);
        }
      } catch {
        // Silent failure
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return null;
}

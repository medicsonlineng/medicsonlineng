"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { resolveCurrentClientLocation } from "@/lib/client-geolocation";
import {
  clearUserGeoClient,
  readUserGeoClient,
  USER_GEO_COOKIE_NAME,
} from "@/lib/geo-cookie";
import { calculateDistanceKm } from "@/lib/location";

const SESSION_GPS_KEY = "medics_silent_realtime_geo_v2";
const GEO_RELEVANT_PATHS = new Set(["/", "/services", "/search", "/clinics"]);

/**
 * Silently resolves each user's real-time browser/device location (Google Location
 * Services / GPS, never ISP/IP city guessing) and persists it in `medics_user_geo`,
 * then refreshes active SSR routes so nearby hospital services rank first.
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
        p.startsWith("/search") ||
        p.startsWith("/doctor-details")
      ) {
        router.refresh();
      }
    };

    // Purge any stale IP/edge cookie ("Lagos, LA, NG") saved before real-time-only change
    const rawCookieEntry = document.cookie
      .split(";")
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${USER_GEO_COOKIE_NAME}=`));
    if (rawCookieEntry && !readUserGeoClient()) {
      clearUserGeoClient();
      refreshIfNeeded();
    }

    const runProbe = async () => {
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

        if (permState === "denied") {
          return;
        }

        const isGranted = permState === "granted";
        const isStale = !cur || Date.now() - Number(cur.ts || 0) > 30 * 60 * 1000;
        if (!isGranted && window.sessionStorage.getItem(SESSION_GPS_KEY) && cur) {
          return;
        }
        if (isGranted && cur && cur.source === "gps" && !isStale) {
          return;
        }
        if (!isGranted) {
          window.sessionStorage.setItem(SESSION_GPS_KEY, "1");
        }

        const loc = await resolveCurrentClientLocation();
        if (cancelled || !loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
          return;
        }

        const movedKm = cur
          ? calculateDistanceKm(cur.lat, cur.lng, loc.latitude, loc.longitude)
          : 999;

        if (!cur || cur.source !== loc.source || movedKm > 0.5 || !cur.label) {
          refreshIfNeeded();
        }
      } catch {
        // Silent detection by design
      }
    };

    const timerId = window.setTimeout(() => {
      if (!cancelled) {
        void runProbe();
      }
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [router]);

  return null;
}

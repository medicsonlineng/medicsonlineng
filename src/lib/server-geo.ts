import { cookies } from "next/headers";
import {
  USER_GEO_COOKIE_NAME,
  decodeUserGeoCookie,
  isValidCoordPair,
  type UserGeoLocation,
} from "@/lib/geo-cookie";

/**
 * Resolves the current requesting user's real-time geolocation strictly for THAT request:
 * 1) Explicit URL query params (?lat=&lng=) if valid
 * 2) Per-user browser cookie (`medics_user_geo`) populated silently by real-time
 *    device/browser geolocation (`gps`/`browser`) or explicit user selection (`manual`).
 * Never uses CDN/Edge IP headers so Nigerian ISP routing never forces "Lagos, LA, NG".
 */
export async function getRequestUserGeo(searchParams?: {
  lat?: string;
  lng?: string;
  loc?: string;
}): Promise<UserGeoLocation | null> {
  if (searchParams?.lat && searchParams?.lng) {
    const qLat = Number(searchParams.lat);
    const qLng = Number(searchParams.lng);
    if (isValidCoordPair(qLat, qLng)) {
      return {
        lat: qLat,
        lng: qLng,
        label: searchParams.loc ? String(searchParams.loc).trim() : undefined,
        source: "manual",
        ts: Date.now(),
      };
    }
  }

  try {
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get(USER_GEO_COOKIE_NAME)?.value;
    const parsed = decodeUserGeoCookie(rawCookie);
    if (parsed) return parsed;
  } catch {
    // cookies() unavailable in static edge cases
  }

  return null;
}

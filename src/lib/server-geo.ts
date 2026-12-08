import { cookies, headers } from "next/headers";
import {
  USER_GEO_COOKIE_NAME,
  decodeUserGeoCookie,
  isValidCoordPair,
  type UserGeoLocation,
} from "@/lib/geo-cookie";

function safeDecodeHeader(val: string | null): string {
  if (!val) return "";
  try {
    return decodeURIComponent(val).trim();
  } catch {
    return val.trim();
  }
}

/**
 * Resolves the current requesting user's geolocation strictly for THAT request:
 * 1) Explicit URL query params (?lat=&lng=) if valid
 * 2) Per-user browser cookie (`medics_user_geo`) populated silently or manually
 * 3) Passive CDN/Edge IP geolocation headers (Vercel / Cloudflare) if present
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

  try {
    const h = await headers();
    const vLat = h.get("x-vercel-ip-latitude") || h.get("cf-iplatitude");
    const vLng = h.get("x-vercel-ip-longitude") || h.get("cf-iplongitude");
    if (vLat && vLng) {
      const eLat = Number(vLat);
      const eLng = Number(vLng);
      if (isValidCoordPair(eLat, eLng)) {
        const city = safeDecodeHeader(h.get("x-vercel-ip-city") || h.get("cf-ipcity"));
        const state = safeDecodeHeader(h.get("x-vercel-ip-country-region") || h.get("cf-region"));
        const country = safeDecodeHeader(h.get("x-vercel-ip-country") || h.get("cf-ipcountry"));
        const label = [city, state, country].filter(Boolean).join(", ") || undefined;
        return {
          lat: eLat,
          lng: eLng,
          city: city || undefined,
          state: state || undefined,
          label,
          source: "edge",
          ts: Date.now(),
        };
      }
    }
  } catch {
    // headers() unavailable
  }

  return null;
}

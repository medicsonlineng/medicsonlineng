import { cookies, headers } from "next/headers";

export const USER_LOC_COOKIE = "medics_user_loc";

export interface ServerUserLocation {
  lat: number;
  lng: number;
  label: string;
  source: "query" | "cookie" | "header";
}

function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)
  );
}

/**
 * Resolves the active user location for SSR pages in priority order:
 * 1) Explicit URL search params (`?lat=...&lng=...&loc=...`)
 * 2) Persisted `medics_user_loc` cookie (set by browser GPS/Chrome Location or manual selection)
 * 3) Vercel edge geo headers (`x-vercel-ip-latitude` / `x-vercel-ip-longitude`) if present
 */
export async function getServerUserLocation(sp?: {
  lat?: string;
  lng?: string;
  loc?: string;
}): Promise<ServerUserLocation | null> {
  if (sp?.lat && sp?.lng) {
    const lat = Number(sp.lat);
    const lng = Number(sp.lng);
    if (isValidCoord(lat, lng)) {
      return {
        lat,
        lng,
        label: (sp.loc || "").trim() || "Selected location",
        source: "query",
      };
    }
  }

  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(USER_LOC_COOKIE)?.value;
    if (raw) {
      const parsed = JSON.parse(decodeURIComponent(raw)) as {
        lat?: unknown;
        lng?: unknown;
        label?: unknown;
      };
      const lat = Number(parsed?.lat);
      const lng = Number(parsed?.lng);
      if (isValidCoord(lat, lng)) {
        return {
          lat,
          lng,
          label: typeof parsed?.label === "string" && parsed.label.trim() ? parsed.label.trim() : "Your location",
          source: "cookie",
        };
      }
    }
  } catch {
    // Ignore malformed cookie
  }

  try {
    const hdrs = await headers();
    const hLat = hdrs.get("x-vercel-ip-latitude");
    const hLng = hdrs.get("x-vercel-ip-longitude");
    if (hLat && hLng) {
      const lat = Number(hLat);
      const lng = Number(hLng);
      if (isValidCoord(lat, lng)) {
        const city = hdrs.get("x-vercel-ip-city") || "";
        const region = hdrs.get("x-vercel-ip-country-region") || "";
        let decodedCity = city;
        try {
          decodedCity = decodeURIComponent(city);
        } catch {}
        const label = [decodedCity, region].filter(Boolean).join(", ") || "Approximate area";
        return { lat, lng, label, source: "header" };
      }
    }
  } catch {
    // Ignore missing headers outside request scope
  }

  return null;
}

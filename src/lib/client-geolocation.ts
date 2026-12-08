import type { GeocodeSuggestion } from "@/components/common/LocationPickerMap";

export interface ResolvedClientLocation {
  ok: boolean;
  source: "gps" | "ip";
  denied?: boolean;
  message?: string;
  latitude?: number;
  longitude?: number;
  formatted_address?: string;
  display_name?: string;
  postcode?: string;
  country_name?: string;
  state_name?: string;
  city_name?: string;
  country_id?: number | null;
  state_id?: number | null;
  city_id?: number | null;
}

function getPos(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

async function fetchReverseAndBuild(
  lat: number,
  lng: number,
  source: "gps" | "ip"
): Promise<ResolvedClientLocation> {
  try {
    const res = await fetch(`/api/location/geocode?mode=reverse&lat=${lat}&lng=${lng}`);
    const d = await res.json();
    if (d.status && d.result) {
      const item = d.result as GeocodeSuggestion;
      return {
        ok: true,
        source,
        latitude: Number(item.latitude || lat),
        longitude: Number(item.longitude || lng),
        formatted_address: item.formatted_address || item.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        display_name: item.display_name || item.formatted_address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        postcode: item.postcode || "",
        country_name: item.country_name || "",
        state_name: item.state_name || "",
        city_name: item.city_name || "",
        country_id: item.country_id ?? null,
        state_id: item.state_id ?? null,
        city_id: item.city_id ?? null,
      };
    }
  } catch {
    // Fall back below
  }
  const fallbackCoord = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  return {
    ok: true,
    source,
    latitude: lat,
    longitude: lng,
    formatted_address: fallbackCoord,
    display_name: fallbackCoord,
  };
}

async function fetchIpLocation(): Promise<ResolvedClientLocation | null> {
  try {
    const res = await fetch("/api/location/geocode?mode=ip");
    const d = await res.json();
    if (d.status && d.result) {
      const item = d.result as GeocodeSuggestion;
      const lat = Number(item.latitude);
      const lng = Number(item.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return {
          ok: true,
          source: "ip",
          latitude: lat,
          longitude: lng,
          formatted_address: item.formatted_address || item.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          display_name: item.display_name || item.formatted_address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          postcode: item.postcode || "",
          country_name: item.country_name || "",
          state_name: item.state_name || "",
          city_name: item.city_name || "",
          country_id: item.country_id ?? null,
          state_id: item.state_id ?? null,
          city_id: item.city_id ?? null,
        };
      }
    }
  } catch {
    // IP geolocation unreachable
  }
  return null;
}

/**
 * Resolves the user's current position cleanly with:
 * 1) High-accuracy browser GPS (6s timeout)
 * 2) Low-accuracy Wi-Fi/OS retry if high-accuracy times out / unavailable (crucial on Windows desktops)
 * 3) Reverse-geocoded human-readable street address, postal code & Country/State/City DB IDs
 * 4) Server-side IP geolocation fallback when hardware GPS is unavailable
 */
export async function resolveCurrentClientLocation(): Promise<ResolvedClientLocation> {
  if (typeof navigator !== "undefined" && "geolocation" in navigator) {
    try {
      const pos = await getPos({ enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 });
      return fetchReverseAndBuild(pos.coords.latitude, pos.coords.longitude, "gps");
    } catch (err1: unknown) {
      const code1 = typeof err1 === "object" && err1 !== null && "code" in err1 ? Number((err1 as { code?: number }).code) : 0;
      if (code1 === 1) {
        return {
          ok: false,
          source: "gps",
          denied: true,
          message: "Location permission was denied. Allow location access in your browser bar or enter an address.",
        };
      }
      // Retry with standard/network accuracy for desktop Windows / indoor browsers
      try {
        const pos2 = await getPos({ enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
        return fetchReverseAndBuild(pos2.coords.latitude, pos2.coords.longitude, "gps");
      } catch (err2: unknown) {
        const code2 = typeof err2 === "object" && err2 !== null && "code" in err2 ? Number((err2 as { code?: number }).code) : 0;
        if (code2 === 1) {
          return {
            ok: false,
            source: "gps",
            denied: true,
            message: "Location permission was denied. Allow location access in your browser bar or enter an address.",
          };
        }
      }
    }
  }

  // Fallback to approximate network/IP location when device lacks GPS hardware
  const ipLoc = await fetchIpLocation();
  if (ipLoc) return ipLoc;

  return {
    ok: false,
    source: "gps",
    message: "Unable to detect GPS or network location. Please type your street or city address directly.",
  };
}

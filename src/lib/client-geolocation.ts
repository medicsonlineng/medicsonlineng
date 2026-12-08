import type { GeocodeSuggestion } from "@/components/common/LocationPickerMap";

export interface ResolvedClientLocation {
  ok: boolean;
  source: "gps" | "coarse" | "ip";
  /** True when the browser/ISP only returned a wide city/gateway PoP estimate (> 5 km or IP lookup) */
  isApproximate?: boolean;
  accuracyMeters?: number;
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

const PRECISE_ACCURACY_METERS = 250;
const MAX_TRUSTED_GPS_ACCURACY_METERS = 5000;

/**
 * Uses watchPosition over a brief window so coarse cell/IP fixes emitted first
 * can be superseded by genuine GPS / Wi-Fi fixes arriving 1-3 seconds later.
 */
function watchBestPosition(totalTimeoutMs = 14000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    let best: GeolocationPosition | null = null;
    let settled = false;
    let refineTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (watchId: number, hardTimer: ReturnType<typeof setTimeout>) => {
      try {
        navigator.geolocation.clearWatch(watchId);
      } catch {
        // ignore
      }
      clearTimeout(hardTimer);
      if (refineTimer) clearTimeout(refineTimer);
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (settled) return;
        const acc = Number(pos.coords.accuracy || 999999);
        if (!best || acc < Number(best.coords.accuracy || 999999)) {
          best = pos;
        }
        // Good GPS / Wi-Fi lock -> return immediately
        if (acc <= PRECISE_ACCURACY_METERS) {
          settled = true;
          cleanup(watchId, hardTimer);
          resolve(pos);
          return;
        }
        // Coarse initial fix -> wait briefly (~3.5s) to see if refined GPS follows
        if (!refineTimer) {
          refineTimer = setTimeout(() => {
            if (!settled && best) {
              settled = true;
              cleanup(watchId, hardTimer);
              resolve(best);
            }
          }, 3500);
        }
      },
      (err) => {
        if (settled) return;
        if (best) {
          settled = true;
          cleanup(watchId, hardTimer);
          resolve(best);
          return;
        }
        settled = true;
        cleanup(watchId, hardTimer);
        reject(err);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: totalTimeoutMs,
      }
    );

    const hardTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      if (best) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {}
        if (refineTimer) clearTimeout(refineTimer);
        resolve(best);
      } else {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {}
        if (refineTimer) clearTimeout(refineTimer);
        reject({ code: 3, message: "Location request timed out." });
      }
    }, totalTimeoutMs);
  });
}

function getStandardPosition(timeoutMs = 8000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      maximumAge: 0,
      timeout: timeoutMs,
    });
  });
}

async function fetchReverseAndBuild(
  lat: number,
  lng: number,
  source: "gps" | "coarse" | "ip",
  accuracyMeters?: number
): Promise<ResolvedClientLocation> {
  const isApproximate =
    source !== "gps" ||
    (typeof accuracyMeters === "number" && accuracyMeters > MAX_TRUSTED_GPS_ACCURACY_METERS);

  try {
    const res = await fetch(`/api/location/geocode?mode=reverse&lat=${lat}&lng=${lng}`);
    const d = await res.json();
    if (d.status && d.result) {
      const item = d.result as GeocodeSuggestion;
      return {
        ok: true,
        source: isApproximate && source === "gps" ? "coarse" : source,
        isApproximate,
        accuracyMeters: typeof accuracyMeters === "number" ? Math.round(accuracyMeters) : undefined,
        latitude: Number(item.latitude || lat),
        longitude: Number(item.longitude || lng),
        formatted_address:
          item.formatted_address || item.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        display_name:
          item.display_name || item.formatted_address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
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
    source: isApproximate && source === "gps" ? "coarse" : source,
    isApproximate,
    accuracyMeters: typeof accuracyMeters === "number" ? Math.round(accuracyMeters) : undefined,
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
          isApproximate: true,
          accuracyMeters: 25000,
          latitude: lat,
          longitude: lng,
          formatted_address:
            item.formatted_address || item.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          display_name:
            item.display_name || item.formatted_address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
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
 * Resolves the user's current position cleanly:
 * 1) Watches fresh high-accuracy GPS / Wi-Fi BSSID fixes (maximumAge: 0, up to 14s) and picks the sharpest accuracy
 * 2) Retries standard OS positioning only if high-accuracy hardware is unavailable
 * 3) Marks ISP / wide-radius (> 5 km) or IP fixes honestly with `isApproximate: true` so desktop users
 *    routed through Lagos ISP hubs (like Abule Egba / Obalende) are warned rather than silently pinned to Lagos
 */
export async function resolveCurrentClientLocation(): Promise<ResolvedClientLocation> {
  if (typeof navigator !== "undefined" && "geolocation" in navigator) {
    try {
      const pos = await watchBestPosition(14000);
      return fetchReverseAndBuild(
        pos.coords.latitude,
        pos.coords.longitude,
        "gps",
        pos.coords.accuracy
      );
    } catch (err1: unknown) {
      const code1 =
        typeof err1 === "object" && err1 !== null && "code" in err1
          ? Number((err1 as { code?: number }).code)
          : 0;
      if (code1 === 1) {
        return {
          ok: false,
          source: "gps",
          denied: true,
          message:
            "Location permission was denied. Allow location access in your browser bar or enter your city/street address.",
        };
      }
      // Retry standard positioning (note: desktop OS often falls back to coarse Wi-Fi/ISP here)
      try {
        const pos2 = await getStandardPosition(8000);
        return fetchReverseAndBuild(
          pos2.coords.latitude,
          pos2.coords.longitude,
          Number(pos2.coords.accuracy || 99999) <= MAX_TRUSTED_GPS_ACCURACY_METERS ? "gps" : "coarse",
          pos2.coords.accuracy
        );
      } catch (err2: unknown) {
        const code2 =
          typeof err2 === "object" && err2 !== null && "code" in err2
            ? Number((err2 as { code?: number }).code)
            : 0;
        if (code2 === 1) {
          return {
            ok: false,
            source: "gps",
            denied: true,
            message:
              "Location permission was denied. Allow location access in your browser bar or enter your city/street address.",
          };
        }
      }
    }
  }

  // Approximate network fallback when OS geolocation is unavailable
  const ipLoc = await fetchIpLocation();
  if (ipLoc) return ipLoc;

  return {
    ok: false,
    source: "gps",
    message:
      "Unable to detect precise device location. Please type your street or city address directly (e.g. Bodija, Ibadan, Oyo State).",
  };
}

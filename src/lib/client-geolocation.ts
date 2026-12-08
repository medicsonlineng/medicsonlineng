import type { GeocodeSuggestion } from "@/components/common/LocationPickerMap";
import { persistUserGeoClient, readUserGeoClient, shouldUpgradeUserGeo } from "@/lib/geo-cookie";
import { calculateDistanceKm } from "@/lib/location";

export interface ResolvedClientLocation {
  ok: boolean;
  source: "gps" | "browser";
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

/**
 * Queries the browser's Geolocation API using watchPosition so Chrome/mobile can
 * immediately resolve on a sharp lock (<= 250 m) or refine over ~2.5 s cleanly.
 */
function watchBrowserPosition(totalTimeoutMs = 15000): Promise<GeolocationPosition> {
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
        if (acc <= PRECISE_ACCURACY_METERS) {
          settled = true;
          cleanup(watchId, hardTimer);
          resolve(pos);
          return;
        }
        if (!refineTimer) {
          refineTimer = setTimeout(() => {
            if (!settled && best) {
              settled = true;
              cleanup(watchId, hardTimer);
              resolve(best);
            }
          }, 2500);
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

function getStandardBrowserPosition(timeoutMs = 12000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      maximumAge: 30000,
      timeout: timeoutMs,
    });
  });
}

async function fetchReverseAndBuild(
  lat: number,
  lng: number,
  source: "gps" | "browser",
  accuracyMeters?: number
): Promise<ResolvedClientLocation> {
  try {
    const res = await fetch(`/api/location/geocode?mode=reverse&lat=${lat}&lng=${lng}`);
    const d = await res.json();
    if (d.status && d.result) {
      const item = d.result as GeocodeSuggestion;
      const finalLat = Number(item.latitude || lat);
      const finalLng = Number(item.longitude || lng);
      const formatted =
        item.formatted_address || item.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      const shortLabel =
        [item.city_name, item.state_name].filter(Boolean).join(", ") || formatted;
      const curGeo = readUserGeoClient();
      const movedKm = curGeo
        ? calculateDistanceKm(curGeo.lat, curGeo.lng, finalLat, finalLng)
        : 999;
      if (
        shouldUpgradeUserGeo(
          curGeo,
          { lat: finalLat, lng: finalLng, source, label: shortLabel, ts: Date.now() },
          movedKm
        )
      ) {
        persistUserGeoClient({
          lat: finalLat,
          lng: finalLng,
          label: shortLabel,
          city: item.city_name || "",
          state: item.state_name || "",
          source,
          accuracyMeters: typeof accuracyMeters === "number" ? Math.round(accuracyMeters) : undefined,
          ts: Date.now(),
        });
      }
      return {
        ok: true,
        source,
        accuracyMeters: typeof accuracyMeters === "number" ? Math.round(accuracyMeters) : undefined,
        latitude: finalLat,
        longitude: finalLng,
        formatted_address: formatted,
        display_name: item.display_name || formatted,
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
    // Fall back cleanly below
  }
  const fallbackCoord = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  persistUserGeoClient({
    lat,
    lng,
    label: fallbackCoord,
    source,
    accuracyMeters: typeof accuracyMeters === "number" ? Math.round(accuracyMeters) : undefined,
    ts: Date.now(),
  });
  return {
    ok: true,
    source,
    accuracyMeters: typeof accuracyMeters === "number" ? Math.round(accuracyMeters) : undefined,
    latitude: lat,
    longitude: lng,
    formatted_address: fallbackCoord,
    display_name: fallbackCoord,
  };
}

/**
 * Fetches user location the exact way Google Maps does in the browser:
 * 1) Native high-accuracy browser Geolocation API (with brief refinement window)
 * 2) Retries browser/Chrome built-in Google Location Services if high-accuracy hardware times out
 * Never overrides browser location with third-party IP-to-Lagos lookups.
 */
export async function resolveCurrentClientLocation(): Promise<ResolvedClientLocation> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return {
      ok: false,
      source: "browser",
      message: "Browser geolocation is unavailable. Please enter your address manually.",
    };
  }

  try {
    const pos = await watchBrowserPosition(15000);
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
        source: "browser",
        denied: true,
        message: "Location permission was denied. Allow location access in your browser bar and try again.",
      };
    }

    // Retry using standard Chrome / OS network location (exact Google Location Provider in Chrome)
    try {
      const pos2 = await getStandardBrowserPosition(12000);
      return fetchReverseAndBuild(
        pos2.coords.latitude,
        pos2.coords.longitude,
        "browser",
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
          source: "browser",
          denied: true,
          message: "Location permission was denied. Allow location access in your browser bar and try again.",
        };
      }
      return {
        ok: false,
        source: "browser",
        message:
          "Your browser/device Location Services could not determine a fix. Turn on Device Location or type your address directly.",
      };
    }
  }
}

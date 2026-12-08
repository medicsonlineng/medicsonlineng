export type UserGeoSource = "gps" | "browser" | "edge" | "ip" | "manual";

export interface UserGeoLocation {
  lat: number;
  lng: number;
  label?: string;
  city?: string;
  state?: string;
  source: UserGeoSource;
  accuracyMeters?: number;
  ts: number;
}

export const USER_GEO_COOKIE_NAME = "medics_user_geo";
export const USER_GEO_STORAGE_KEY = "medics_user_geo";
export const USER_GEO_EVENT = "medics:user-geo-updated";
const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

const SOURCE_PRIORITY: Record<UserGeoSource, number> = {
  manual: 4,
  gps: 3,
  browser: 2,
  edge: 1,
  ip: 1,
};

export function isValidCoordPair(lat: unknown, lng: unknown): boolean {
  const nLat = Number(lat);
  const nLng = Number(lng);
  return (
    Number.isFinite(nLat) &&
    Number.isFinite(nLng) &&
    nLat >= -90 &&
    nLat <= 90 &&
    nLng >= -180 &&
    nLng <= 180 &&
    (Math.abs(nLat) > 0.001 || Math.abs(nLng) > 0.001)
  );
}

export function encodeUserGeoCookie(geo: UserGeoLocation): string {
  const payload = {
    lat: Math.round(geo.lat * 1e6) / 1e6,
    lng: Math.round(geo.lng * 1e6) / 1e6,
    label: geo.label ? String(geo.label).slice(0, 120) : undefined,
    city: geo.city ? String(geo.city).slice(0, 60) : undefined,
    state: geo.state ? String(geo.state).slice(0, 60) : undefined,
    source: geo.source,
    accuracyMeters: geo.accuracyMeters,
    ts: geo.ts || Date.now(),
  };
  return encodeURIComponent(JSON.stringify(payload));
}

export function decodeUserGeoCookie(raw?: string | null): UserGeoLocation | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const decoded = raw.startsWith("{") ? raw : decodeURIComponent(raw);
    const parsed = JSON.parse(decoded) as Partial<UserGeoLocation>;
    if (!isValidCoordPair(parsed.lat, parsed.lng)) return null;
    // Only trust real-time device/browser geolocation or explicit manual picks (never ISP edge/IP guesses)
    if (
      parsed.source !== "gps" &&
      parsed.source !== "browser" &&
      parsed.source !== "manual"
    ) {
      return null;
    }
    const src: UserGeoSource = parsed.source;
    return {
      lat: Number(parsed.lat),
      lng: Number(parsed.lng),
      label: typeof parsed.label === "string" ? parsed.label : undefined,
      city: typeof parsed.city === "string" ? parsed.city : undefined,
      state: typeof parsed.state === "string" ? parsed.state : undefined,
      source: src,
      accuracyMeters:
        typeof parsed.accuracyMeters === "number" ? parsed.accuracyMeters : undefined,
      ts: Number(parsed.ts || Date.now()),
    };
  } catch {
    return null;
  }
}

export function readUserGeoClient(): UserGeoLocation | null {
  if (typeof document === "undefined") return null;
  const cookiePrefix = `${USER_GEO_COOKIE_NAME}=`;
  const parts = document.cookie ? document.cookie.split(";") : [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(cookiePrefix)) {
      const fromCookie = decodeUserGeoCookie(trimmed.slice(cookiePrefix.length));
      if (fromCookie) return fromCookie;
    }
  }
  try {
    const fromLs = window.localStorage.getItem(USER_GEO_STORAGE_KEY);
    return decodeUserGeoCookie(fromLs);
  } catch {
    return null;
  }
}

export function shouldUpgradeUserGeo(
  current: UserGeoLocation | null,
  incoming: UserGeoLocation,
  movedKm = 0
): boolean {
  if (!isValidCoordPair(incoming.lat, incoming.lng)) return false;
  if (!current) return true;
  const curRank = SOURCE_PRIORITY[current.source] ?? 1;
  const nextRank = SOURCE_PRIORITY[incoming.source] ?? 1;

  // Never downgrade recent precise/manual coordinates using coarse IP/edge detection
  const ageMs = Date.now() - Number(current.ts || 0);
  if (nextRank < curRank && ageMs < 6 * 60 * 60 * 1000) {
    return false;
  }
  if (nextRank > curRank) return true;
  if (incoming.source === "manual") return true;
  // Refresh if user moved meaningfully (> 1 km) or label was previously missing
  if (movedKm > 1.0) return true;
  if (!current.label && incoming.label) return true;
  return ageMs > 30 * 60 * 1000;
}

export function persistUserGeoClient(geo: UserGeoLocation): UserGeoLocation | null {
  if (typeof document === "undefined" || !isValidCoordPair(geo.lat, geo.lng)) return null;
  const normalized: UserGeoLocation = {
    ...geo,
    lat: Math.round(geo.lat * 1e6) / 1e6,
    lng: Math.round(geo.lng * 1e6) / 1e6,
    ts: geo.ts || Date.now(),
  };
  const encoded = encodeUserGeoCookie(normalized);
  document.cookie = `${USER_GEO_COOKIE_NAME}=${encoded}; path=/; max-age=${COOKIE_MAX_AGE_SEC}; SameSite=Lax`;
  try {
    window.localStorage.setItem(USER_GEO_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage quota
  }
  try {
    window.dispatchEvent(new CustomEvent(USER_GEO_EVENT, { detail: normalized }));
  } catch {
    // ignore
  }
  return normalized;
}

export function clearUserGeoClient(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${USER_GEO_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  try {
    window.localStorage.removeItem(USER_GEO_STORAGE_KEY);
  } catch {
    // ignore
  }
  try {
    window.dispatchEvent(new CustomEvent(USER_GEO_EVENT, { detail: null }));
  } catch {
    // ignore
  }
}


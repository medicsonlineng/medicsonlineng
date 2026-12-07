/**
 * Geospatial distance utilities matching PHP KiviCare ClinicTrait::getNearestclinic (6371 km Haversine).
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function sortClinicsByDistance<
  T extends { latitude?: string | number | null; longitude?: string | number | null }
>(
  clinics: T[],
  userLat: number,
  userLng: number,
  maxRadiusKm?: number
): Array<T & { distance_km?: number }> {
  if (!Number.isFinite(userLat) || !Number.isFinite(userLng)) return clinics;
  const withDist = clinics.map((clinic) => {
    const lat = Number(clinic.latitude);
    const lng = Number(clinic.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      return { ...clinic, distance_km: undefined };
    }
    const distance_km = calculateDistanceKm(userLat, userLng, lat, lng);
    return { ...clinic, distance_km };
  });

  const filtered =
    maxRadiusKm && maxRadiusKm > 0
      ? withDist.filter((c) => c.distance_km === undefined || c.distance_km <= maxRadiusKm)
      : withDist;

  return filtered.sort((a, b) => {
    const da = a.distance_km ?? Number.MAX_SAFE_INTEGER;
    const db = b.distance_km ?? Number.MAX_SAFE_INTEGER;
    return da - db;
  });
}

export const NIGERIA_CLINIC_COORDS_PRESET: Array<{
  cityMatch: RegExp;
  latitude: string;
  longitude: string;
}> = [
  { cityMatch: /lagoon|ikoyi/i, latitude: "6.4474", longitude: "3.4378" },
  { cityMatch: /reddington|victoria island|vi\b/i, latitude: "6.4281", longitude: "3.4219" },
  { cityMatch: /eko|ikeja/i, latitude: "6.5965", longitude: "3.3489" },
  { cityMatch: /nizamiye|life camp/i, latitude: "9.0765", longitude: "7.3986" },
  { cityMatch: /cedarcrest|garki|abuja/i, latitude: "8.9830", longitude: "7.4760" },
];

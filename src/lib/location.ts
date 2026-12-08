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

export const NIGERIA_CLINIC_COORDS_PRESET: Array<{
  cityMatch: RegExp;
  latitude: string;
  longitude: string;
}> = [
  { cityMatch: /lagoon|ikoyi|falomo/i, latitude: "6.4474", longitude: "3.4378" },
  { cityMatch: /reddington|victoria island|\bvi\b/i, latitude: "6.4281", longitude: "3.4219" },
  { cityMatch: /lekki|chevron|ajah/i, latitude: "6.4698", longitude: "3.5852" },
  { cityMatch: /eko|ikeja/i, latitude: "6.5965", longitude: "3.3489" },
  { cityMatch: /surulere/i, latitude: "6.5059", longitude: "3.3568" },
  { cityMatch: /yaba/i, latitude: "6.5095", longitude: "3.3711" },
  { cityMatch: /lagos/i, latitude: "6.5244", longitude: "3.3792" },
  { cityMatch: /nizamiye|life camp/i, latitude: "9.0765", longitude: "7.3986" },
  { cityMatch: /cedarcrest|garki|apo/i, latitude: "8.9830", longitude: "7.4760" },
  { cityMatch: /maitama|wuse|abuja|fct/i, latitude: "9.0765", longitude: "7.3986" },
  { cityMatch: /pamo|port harcourt|rivers/i, latitude: "4.8156", longitude: "7.0498" },
  { cityMatch: /ibadan|oyo/i, latitude: "7.3775", longitude: "3.9470" },
  { cityMatch: /kano/i, latitude: "12.0022", longitude: "8.5920" },
  { cityMatch: /enugu/i, latitude: "6.4584", longitude: "7.5464" },
  { cityMatch: /kaduna/i, latitude: "10.5105", longitude: "7.4165" },
  { cityMatch: /benin|edo/i, latitude: "6.3350", longitude: "5.6037" },
];

export function inferClinicCoordinates(clinic: {
  latitude?: string | number | null;
  longitude?: string | number | null;
  address?: string | null;
  city_name?: string | null;
  state_name?: string | null;
  name?: string | null;
}): { lat: number; lng: number } | null {
  const lat = Number(clinic.latitude);
  const lng = Number(clinic.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng) && (Math.abs(lat) > 0.001 || Math.abs(lng) > 0.001)) {
    return { lat, lng };
  }
  const haystack = [clinic.address, clinic.city_name, clinic.state_name, clinic.name]
    .filter(Boolean)
    .join(" ");
  if (haystack) {
    const preset = NIGERIA_CLINIC_COORDS_PRESET.find((p) => p.cityMatch.test(haystack));
    if (preset) {
      return { lat: Number(preset.latitude), lng: Number(preset.longitude) };
    }
  }
  return null;
}

export function sortClinicsByDistance<
  T extends {
    latitude?: string | number | null;
    longitude?: string | number | null;
    address?: string | null;
    city_name?: string | null;
    state_name?: string | null;
    name?: string | null;
  }
>(
  clinics: T[],
  userLat: number,
  userLng: number,
  maxRadiusKm?: number
): Array<T & { distance_km?: number }> {
  if (!Number.isFinite(userLat) || !Number.isFinite(userLng)) return clinics;
  const withDist = clinics.map((clinic) => {
    const resolved = inferClinicCoordinates(clinic);
    if (!resolved) {
      return { ...clinic, distance_km: undefined };
    }
    const distance_km = calculateDistanceKm(userLat, userLng, resolved.lat, resolved.lng);
    return { ...clinic, distance_km };
  });

  const filtered =
    maxRadiusKm && maxRadiusKm > 0
      ? withDist.filter((c) => typeof c.distance_km === "number" && c.distance_km <= maxRadiusKm)
      : withDist;

  return filtered.sort((a, b) => {
    const da = a.distance_km ?? Number.MAX_SAFE_INTEGER;
    const db = b.distance_km ?? Number.MAX_SAFE_INTEGER;
    return da - db;
  });
}

export interface SortableServiceClinic {
  id: number;
  name: string;
  city_name: string;
  state_name: string;
  latitude?: string;
  longitude?: string;
  distance_km?: number;
}

/**
 * Computes distance to each linked clinic for every service, puts each service's closest
 * clinic first, and sorts services so those offered at nearby hospitals appear first.
 */
export function sortServicesByDistance<
  T extends {
    id: number;
    clinics?: SortableServiceClinic[];
    nearest_distance_km?: number;
  }
>(
  services: T[],
  userLat?: number,
  userLng?: number,
  preferredIdsOrder?: number[]
): T[] {
  if (
    userLat === undefined ||
    userLng === undefined ||
    !Number.isFinite(userLat) ||
    !Number.isFinite(userLng)
  ) {
    return services;
  }

  const orderRank = preferredIdsOrder?.length
    ? new Map(preferredIdsOrder.map((id, idx) => [id, idx]))
    : null;

  const enriched = services.map((svc, origIdx) => {
    const rawClinics = svc.clinics || [];
    const clinicsWithDist = rawClinics
      .map((clinic) => {
        const resolved = inferClinicCoordinates(clinic);
        const distance_km = resolved
          ? calculateDistanceKm(userLat, userLng, resolved.lat, resolved.lng)
          : undefined;
        return { ...clinic, distance_km };
      })
      .sort((a, b) => {
        const da = a.distance_km ?? Number.MAX_SAFE_INTEGER;
        const db = b.distance_km ?? Number.MAX_SAFE_INTEGER;
        return da - db;
      });

    const nearest_distance_km = clinicsWithDist.find(
      (c) => typeof c.distance_km === "number"
    )?.distance_km;

    return {
      svc: {
        ...svc,
        clinics: clinicsWithDist,
        nearest_distance_km,
      },
      origIdx,
    };
  });

  enriched.sort((a, b) => {
    const da = a.svc.nearest_distance_km ?? Number.MAX_SAFE_INTEGER;
    const db = b.svc.nearest_distance_km ?? Number.MAX_SAFE_INTEGER;
    if (Math.abs(da - db) > 0.05) {
      return da - db;
    }
    if (orderRank) {
      const ra = orderRank.get(a.svc.id) ?? Number.MAX_SAFE_INTEGER;
      const rb = orderRank.get(b.svc.id) ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
    }
    return a.origIdx - b.origIdx;
  });

  return enriched.map((e) => e.svc);
}

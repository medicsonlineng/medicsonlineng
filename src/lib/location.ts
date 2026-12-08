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
  { cityMatch: /new bodija|bodija/i, latitude: "7.4312", longitude: "3.9114" },
  { cityMatch: /ring road|mko abiola|challenge/i, latitude: "7.3675", longitude: "3.8732" },
  { cityMatch: /jericho/i, latitude: "7.3918", longitude: "3.8694" },
  { cityMatch: /akobo/i, latitude: "7.4258", longitude: "3.9498" },
  { cityMatch: /agodi/i, latitude: "7.4028", longitude: "3.9165" },
  { cityMatch: /oluyole/i, latitude: "7.3585", longitude: "3.8540" },
  { cityMatch: /ibadan|oyo/i, latitude: "7.3775", longitude: "3.9470" },
  { cityMatch: /ikoyi|falomo|bourdillon/i, latitude: "6.4474", longitude: "3.4378" },
  { cityMatch: /victoria island|\bvi\b|idowu martins/i, latitude: "6.4281", longitude: "3.4219" },
  { cityMatch: /lagos island|campbell/i, latitude: "6.4531", longitude: "3.3958" },
  { cityMatch: /lekki phase 1|admiralty/i, latitude: "6.4478", longitude: "3.4723" },
  { cityMatch: /lekki|chevron|ajah/i, latitude: "6.4698", longitude: "3.5852" },
  { cityMatch: /ikeja|mobolaji/i, latitude: "6.5965", longitude: "3.3489" },
  { cityMatch: /surulere|adebola/i, latitude: "6.5059", longitude: "3.3568" },
  { cityMatch: /yaba/i, latitude: "6.5095", longitude: "3.3711" },
  { cityMatch: /lagos/i, latitude: "6.5244", longitude: "3.3792" },
  { cityMatch: /life camp|maitama|wuse|abuja|fct/i, latitude: "9.0765", longitude: "7.3986" },
  { cityMatch: /garki|apo/i, latitude: "8.9830", longitude: "7.4760" },
  { cityMatch: /port harcourt|rivers/i, latitude: "4.8156", longitude: "7.0498" },
  { cityMatch: /nassarawa gra|ahmadu bello|kano/i, latitude: "11.9964", longitude: "8.5364" },
  { cityMatch: /independence layout|rangers avenue|enugu/i, latitude: "6.4483", longitude: "7.5139" },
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

function shuffleInPlace<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Interleave and shuffle services across distinct nearby hospitals within reasonable distance bands
 * so users immediately discover services from multiple nearby hospitals rather than all items
 * from only the single closest hospital. Runs on the server during SSR.
 */
function interleaveByHospitalShuffled<
  C extends { id: number },
  T extends { clinics?: C[]; nearest_distance_km?: number | null }
>(bucket: T[]): T[] {
  if (bucket.length <= 1) return bucket;

  const byClinic = new Map<number, T[]>();
  for (const svc of bucket) {
    const primaryClinicId = svc.clinics?.[0]?.id ?? -1;
    const list = byClinic.get(primaryClinicId);
    if (list) {
      list.push(svc);
    } else {
      byClinic.set(primaryClinicId, [svc]);
    }
  }

  const clinicQueues = shuffleInPlace(
    Array.from(byClinic.values()).map((svcs) => shuffleInPlace(svcs))
  );

  const interleaved: T[] = [];
  let round = 0;
  let remaining = true;
  while (remaining) {
    remaining = false;
    for (const queue of clinicQueues) {
      if (round < queue.length) {
        interleaved.push(queue[round]);
        if (round + 1 < queue.length) remaining = true;
      }
    }
    round += 1;
  }
  return interleaved;
}

export function sortServicesByDistance<
  C extends {
    id: number;
    name: string;
    city_name?: string;
    state_name?: string;
    address?: string | null;
    latitude?: string | number | null;
    longitude?: string | number | null;
    distance_km?: number;
  },
  T extends {
    clinics?: C[];
    nearest_distance_km?: number | null;
  }
>(services: T[], userLat?: number, userLng?: number): T[] {
  if (
    userLat === undefined ||
    userLng === undefined ||
    !Number.isFinite(userLat) ||
    !Number.isFinite(userLng)
  ) {
    return services;
  }

  const withDistances = services.map((service) => {
    const clinicsList = Array.isArray(service.clinics) ? service.clinics : [];
    const sortedClinics = clinicsList
      .map((clinic) => {
        const resolved = inferClinicCoordinates(clinic);
        if (!resolved) {
          return { ...clinic, distance_km: undefined };
        }
        return {
          ...clinic,
          distance_km: calculateDistanceKm(userLat, userLng, resolved.lat, resolved.lng),
        };
      })
      .sort((a, b) => {
        const da = a.distance_km ?? Number.MAX_SAFE_INTEGER;
        const db = b.distance_km ?? Number.MAX_SAFE_INTEGER;
        return da - db;
      });

    const nearest =
      typeof sortedClinics[0]?.distance_km === "number"
        ? sortedClinics[0].distance_km
        : null;

    return {
      ...service,
      clinics: sortedClinics,
      nearest_distance_km: nearest,
    };
  });

  const numericDistances = withDistances
    .map((s) => s.nearest_distance_km)
    .filter((d): d is number => typeof d === "number");
  if (numericDistances.length === 0) {
    return withDistances;
  }

  const minDist = Math.min(...numericDistances);
  // Reasonable local metro radius: all hospitals within ~15km of user (or minDist + 12km if further out)
  const coreRadiusKm = Math.max(15, minDist + 12);
  const extendedMetroKm = Math.max(35, minDist + 28);
  const regionalKm = Math.max(80, minDist + 65);

  const coreLocal: T[] = [];
  const extendedMetro: T[] = [];
  const regional: T[] = [];
  const distant: T[] = [];
  const unknown: T[] = [];

  for (const svc of withDistances) {
    const d = svc.nearest_distance_km;
    if (typeof d !== "number") {
      unknown.push(svc);
    } else if (d <= coreRadiusKm) {
      coreLocal.push(svc);
    } else if (d <= extendedMetroKm) {
      extendedMetro.push(svc);
    } else if (d <= regionalKm) {
      regional.push(svc);
    } else {
      distant.push(svc);
    }
  }

  distant.sort(
    (a, b) =>
      (a.nearest_distance_km ?? Number.MAX_SAFE_INTEGER) -
      (b.nearest_distance_km ?? Number.MAX_SAFE_INTEGER)
  );

  return [
    ...interleaveByHospitalShuffled(coreLocal),
    ...interleaveByHospitalShuffled(extendedMetro),
    ...interleaveByHospitalShuffled(regional),
    ...distant,
    ...unknown,
  ];
}

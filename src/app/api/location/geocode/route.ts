import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { Country, State, City } from "@/models";

export interface GeocodeResultItem {
  display_name: string;
  formatted_address: string;
  latitude: string;
  longitude: string;
  postcode: string;
  country_name: string;
  state_name: string;
  city_name: string;
  country_id: number | null;
  state_id: number | null;
  city_id: number | null;
}

const GEO_CACHE = new Map<string, { expiresAt: number; payload: unknown }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function readCache(key: string): unknown | null {
  const hit = GEO_CACHE.get(key);
  if (!hit) return null;
  if (hit.expiresAt < Date.now()) {
    GEO_CACHE.delete(key);
    return null;
  }
  return hit.payload;
}

function writeCache(key: string, payload: unknown): void {
  if (GEO_CACHE.size > 300) {
    const firstKey = GEO_CACHE.keys().next().value;
    if (firstKey) GEO_CACHE.delete(firstKey);
  }
  GEO_CACHE.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
}

function normalizePlaceName(raw: string): string {
  return String(raw || "")
    .toLowerCase()
    .replace(/\b(state|province|municipality|local government|lga|area|city of|territory|territor)\b/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CITY_FALLBACK_COORDS: Array<{
  keywords: RegExp;
  lat: string;
  lng: string;
  city: string;
  state: string;
  postcode?: string;
}> = [
  { keywords: /ikoyi|falomo|dolphin estate|bourdillon/i, lat: "6.447400", lng: "3.437800", city: "Ikoyi, Lagos", state: "Lagos", postcode: "106104" },
  { keywords: /victoria island|\bvi\b|idowu martins|adeola odeku/i, lat: "6.428100", lng: "3.421900", city: "Victoria Island, Lagos", state: "Lagos", postcode: "106104" },
  { keywords: /lagos island|campbell|marina/i, lat: "6.453100", lng: "3.395800", city: "Lagos Island, Lagos", state: "Lagos", postcode: "101223" },
  { keywords: /lekki phase 1|admiralty/i, lat: "6.447800", lng: "3.472300", city: "Lekki Phase 1, Lagos", state: "Lagos", postcode: "106104" },
  { keywords: /lekki|chevron|admiralty|ajah/i, lat: "6.469800", lng: "3.585200", city: "Lekki, Lagos", state: "Lagos", postcode: "105102" },
  { keywords: /ikeja|allen|obafemi awolowo|mobolaji/i, lat: "6.596500", lng: "3.348900", city: "Ikeja", state: "Lagos", postcode: "100271" },
  { keywords: /surulere|bode thomas|adebola/i, lat: "6.505900", lng: "3.356800", city: "Surulere, Lagos", state: "Lagos", postcode: "101283" },
  { keywords: /yaba|akoka/i, lat: "6.509500", lng: "3.371100", city: "Yaba, Lagos", state: "Lagos", postcode: "101212" },
  { keywords: /lagos|eti osa/i, lat: "6.524400", lng: "3.379200", city: "Lagos", state: "Lagos", postcode: "100001" },
  { keywords: /maitama/i, lat: "9.088200", lng: "7.493400", city: "Maitama, Abuja", state: "Abuja", postcode: "900271" },
  { keywords: /wuse/i, lat: "9.074800", lng: "7.476000", city: "Wuse, Abuja", state: "Abuja", postcode: "900288" },
  { keywords: /garki|apo/i, lat: "9.033900", lng: "7.493900", city: "Garki, Abuja", state: "Abuja", postcode: "900247" },
  { keywords: /abuja|fct|federal capital|life camp|gwarinpa/i, lat: "9.076500", lng: "7.398600", city: "Abuja", state: "Abuja", postcode: "900001" },
  { keywords: /port harcourt|new gra|rivers/i, lat: "4.815600", lng: "7.049800", city: "Port Harcourt", state: "Rivers", postcode: "500001" },
  { keywords: /new bodija|bodija|agodi|ui\b|university of ibadan/i, lat: "7.431200", lng: "3.911400", city: "New Bodija, Ibadan", state: "Oyo", postcode: "200212" },
  { keywords: /jericho/i, lat: "7.391800", lng: "3.869400", city: "Jericho GRA, Ibadan", state: "Oyo", postcode: "200272" },
  { keywords: /oluyole/i, lat: "7.358500", lng: "3.854000", city: "Oluyole Estate, Ibadan", state: "Oyo", postcode: "200262" },
  { keywords: /ring road|mko abiola|challenge|dugbe|mokola/i, lat: "7.367500", lng: "3.873200", city: "Ring Road, Ibadan", state: "Oyo", postcode: "200252" },
  { keywords: /akobo|iwo road|egbeda/i, lat: "7.425800", lng: "3.949800", city: "Akobo, Ibadan", state: "Oyo", postcode: "200222" },
  { keywords: /ibadan|oyo/i, lat: "7.377500", lng: "3.947000", city: "Ibadan", state: "Oyo", postcode: "200001" },
  { keywords: /nassarawa gra|ahmadu bello|kano/i, lat: "11.996400", lng: "8.536400", city: "Kano", state: "Kano", postcode: "700213" },
  { keywords: /independence layout|rangers avenue|enugu/i, lat: "6.448300", lng: "7.513900", city: "Enugu", state: "Enugu", postcode: "400102" },
  { keywords: /kaduna/i, lat: "10.510500", lng: "7.416500", city: "Kaduna", state: "Kaduna", postcode: "800001" },
  { keywords: /benin|edo/i, lat: "6.335000", lng: "5.603700", city: "Benin City", state: "Edo", postcode: "300001" },
];

function quickKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearestPresetByCoords(lat: number, lng: number) {
  let best: (typeof CITY_FALLBACK_COORDS)[number] | null = null;
  let bestKm = 90; // only match if reasonably close (~within same metro area)
  for (const preset of CITY_FALLBACK_COORDS) {
    const km = quickKm(lat, lng, Number(preset.lat), Number(preset.lng));
    if (km < bestKm) {
      bestKm = km;
      best = preset;
    }
  }
  return best;
}

const STATE_CAPITAL_CITY_MAP: Array<{ stateRx: RegExp; defaultCity: string }> = [
  { stateRx: /lagos/i, defaultCity: "Lagos" },
  { stateRx: /abuja|fct|federal capital/i, defaultCity: "Abuja" },
  { stateRx: /rivers/i, defaultCity: "Port Harcourt" },
  { stateRx: /oyo/i, defaultCity: "Ibadan" },
  { stateRx: /kano/i, defaultCity: "Kano" },
  { stateRx: /enugu/i, defaultCity: "Enugu" },
  { stateRx: /kaduna/i, defaultCity: "Kaduna" },
  { stateRx: /edo/i, defaultCity: "Benin City" },
];

async function matchGeoHierarchy(
  countryName: string,
  stateName: string,
  cityName: string,
  fallbackDisplayText = ""
) {
  await connectDB();
  let countryId: number | null = null;
  let stateId: number | null = null;
  let cityId: number | null = null;
  let matchedStateName = "";

  const cleanCountry = normalizePlaceName(countryName);
  const cleanState = normalizePlaceName(stateName);
  const cleanCity = normalizePlaceName(cityName.split(",")[0] || cityName);

  if (cleanCountry) {
    const countries = await Country.find({ deleted_at: null })
      .select("id name")
      .lean<Array<{ id: number; name: string }>>();
    const hit =
      countries.find((c) => normalizePlaceName(c.name) === cleanCountry) ||
      countries.find((c) => normalizePlaceName(c.name).includes(cleanCountry));
    if (hit) countryId = Number(hit.id);
  }

  const stateQuery: Record<string, unknown> = { deleted_at: null };
  if (countryId) stateQuery.country_id = countryId;
  if (cleanState) {
    const states = await State.find(stateQuery)
      .select("id name country_id")
      .limit(500)
      .lean<Array<{ id: number; name: string; country_id?: number }>>();
    const isAbujaQuery =
      cleanState.includes("federal capital") || cleanState.includes("abuja") || cleanState === "fct";
    const hitState =
      states.find((s) => {
        const sn = normalizePlaceName(s.name);
        return sn === cleanState || (isAbujaQuery && (sn.includes("abuja") || sn.includes("fct")));
      }) ||
      states.find((s) => {
        const sn = normalizePlaceName(s.name);
        return (
          sn.includes(cleanState) ||
          cleanState.includes(sn) ||
          (isAbujaQuery && (sn.includes("federal capital") || sn.includes("abuja")))
        );
      });
    if (hitState) {
      stateId = Number(hitState.id);
      matchedStateName = hitState.name;
      if (!countryId && hitState.country_id) countryId = Number(hitState.country_id);
    }
  }

  const cityQuery: Record<string, unknown> = { deleted_at: null };
  if (stateId) cityQuery.state_id = stateId;
  const candidateCities =
    cleanCity || matchedStateName
      ? await City.find(cityQuery)
          .select("id name state_id")
          .limit(600)
          .lean<Array<{ id: number; name: string; state_id?: number }>>()
      : [];

  if (cleanCity && candidateCities.length > 0) {
    const hitCity =
      candidateCities.find((c) => normalizePlaceName(c.name) === cleanCity) ||
      candidateCities.find((c) => {
        const cn = normalizePlaceName(c.name);
        return cn.includes(cleanCity) || cleanCity.includes(cn);
      });
    if (hitCity) {
      cityId = Number(hitCity.id);
      if (!stateId && hitCity.state_id) stateId = Number(hitCity.state_id);
    }
  }

  // Fallback for districts/suburbs (e.g. Ikoyi / Victoria Island -> Lagos, Wuse / Garki -> Abuja)
  // Exclude state/country tokens so "Oyo State" or "Kano State" doesn't override sub-district fallbacks
  if (!cityId && candidateCities.length > 0) {
    const rawParts = fallbackDisplayText.split(",");
    const altTokens = rawParts
      .map((t) => ({ raw: t.trim(), norm: normalizePlaceName(t) }))
      .filter(
        ({ raw, norm }) =>
          norm.length >= 3 &&
          norm !== cleanState &&
          norm !== cleanCountry &&
          !/\b(state|province)\b/i.test(raw)
      );
    for (const { norm } of altTokens) {
      const hitAlt = candidateCities.find((c) => normalizePlaceName(c.name) === norm);
      if (hitAlt) {
        cityId = Number(hitAlt.id);
        break;
      }
    }
  }
  if (!cityId && matchedStateName && candidateCities.length > 0) {
    const cap = STATE_CAPITAL_CITY_MAP.find((m) => m.stateRx.test(matchedStateName));
    if (cap) {
      const hitCap = candidateCities.find(
        (c) => normalizePlaceName(c.name) === normalizePlaceName(cap.defaultCity)
      );
      if (hitCap) cityId = Number(hitCap.id);
    }
  }

  return { countryId, stateId, cityId };
}

function buildFormattedAddress(item: Record<string, unknown>): {
  formatted: string;
  postcode: string;
  countryName: string;
  stateName: string;
  cityName: string;
} {
  const addr = (item.address && typeof item.address === "object"
    ? item.address
    : {}) as Record<string, string | undefined>;
  const road = [
    addr.house_number,
    addr.road || addr.pedestrian || addr.residential || addr.footway || addr.neighbourhood,
  ]
    .filter(Boolean)
    .join(" ")
    .trim();
  const suburb = addr.suburb || addr.quarter || addr.city_district || addr.neighbourhood || "";
  const cityName = addr.city || addr.town || addr.village || addr.municipality || addr.county || "";
  const stateName = addr.state || addr.region || addr.state_district || "";
  const countryName = addr.country || "";
  const postcode = addr.postcode || "";

  const parts = Array.from(
    new Set([road, suburb, cityName, stateName, countryName].map((s) => s.trim()).filter(Boolean))
  );
  const rawDisplay = typeof item.display_name === "string" ? item.display_name.trim() : "";
  const formatted = parts.length > 0 ? parts.join(", ") : rawDisplay;
  return { formatted, postcode, countryName, stateName, cityName };
}

async function getGoogleMapsKey(): Promise<string> {
  if (process.env.GOOGLE_MAPS_API_KEY) return process.env.GOOGLE_MAPS_API_KEY.trim();
  if (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) return process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.trim();
  try {
    return (await getSetting("google_maps_api_key", "")).trim();
  } catch {
    return "";
  }
}

function parseGoogleAddressComponents(
  comps: Array<{ long_name?: string; short_name?: string; types?: string[] }> | undefined
) {
  const list = Array.isArray(comps) ? comps : [];
  const findByType = (t: string) =>
    list.find((c) => Array.isArray(c.types) && c.types.includes(t))?.long_name || "";
  return {
    countryName: findByType("country"),
    stateName: findByType("administrative_area_level_1"),
    cityName:
      findByType("locality") ||
      findByType("administrative_area_level_2") ||
      findByType("sublocality_level_1") ||
      findByType("sublocality"),
    postcode: findByType("postal_code"),
  };
}

async function resolveCoordsToItem(lat: number, lng: number): Promise<GeocodeResultItem> {
  const cacheKey = `rev:${lat.toFixed(5)},${lng.toFixed(5)}`;
  const cached = readCache(cacheKey) as GeocodeResultItem | null;
  if (cached) return cached;

  // 0. If Google Maps Geocoding API Key is configured, fetch the exact Google Maps address
  const googleKey = await getGoogleMapsKey();
  if (googleKey) {
    try {
      const gRes = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(googleKey)}`,
        { signal: AbortSignal.timeout(4500), cache: "no-store" }
      );
      if (gRes.ok) {
        const gJson = (await gRes.json()) as {
          status?: string;
          results?: Array<{
            formatted_address?: string;
            geometry?: { location?: { lat?: number; lng?: number } };
            address_components?: Array<{ long_name?: string; short_name?: string; types?: string[] }>;
          }>;
        };
        const first = gJson.status === "OK" ? gJson.results?.[0] : undefined;
        if (first?.formatted_address) {
          const info = parseGoogleAddressComponents(first.address_components);
          const hierarchy = await matchGeoHierarchy(
            info.countryName,
            info.stateName,
            info.cityName,
            first.formatted_address
          );
          const result: GeocodeResultItem = {
            display_name: first.formatted_address,
            formatted_address: first.formatted_address,
            latitude: Number(first.geometry?.location?.lat ?? lat).toFixed(6),
            longitude: Number(first.geometry?.location?.lng ?? lng).toFixed(6),
            postcode: info.postcode,
            country_name: info.countryName,
            state_name: info.stateName,
            city_name: info.cityName,
            country_id: hierarchy.countryId,
            state_id: hierarchy.stateId,
            city_id: hierarchy.cityId,
          };
          writeCache(cacheKey, result);
          return result;
        }
      }
    } catch {
      // Fall through to free geocoders cleanly
    }
  }

  // 1. Primary fallback: OpenStreetMap Nominatim reverse geocode
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`,
      {
        headers: {
          "User-Agent": "MedicsOnline/1.9.1 (https://medicsonline.ng)",
          "Accept-Language": "en",
        },
        signal: AbortSignal.timeout(4500),
        cache: "no-store",
      }
    );
    if (res.ok) {
      const raw = (await res.json()) as Record<string, unknown>;
      if (!raw.error) {
        const info = buildFormattedAddress(raw);
        if (info.formatted) {
          const hierarchy = await matchGeoHierarchy(
            info.countryName,
            info.stateName,
            info.cityName,
            String(raw.display_name || info.formatted)
          );
          const result: GeocodeResultItem = {
            display_name: String(raw.display_name || info.formatted),
            formatted_address: info.formatted,
            latitude: lat.toFixed(6),
            longitude: lng.toFixed(6),
            postcode: info.postcode,
            country_name: info.countryName,
            state_name: info.stateName,
            city_name: info.cityName,
            country_id: hierarchy.countryId,
            state_id: hierarchy.stateId,
            city_id: hierarchy.cityId,
          };
          writeCache(cacheKey, result);
          return result;
        }
      }
    }
  } catch {
    // Fall through to secondary reverse geocoder
  }

  // 2. Secondary: BigDataCloud Reverse Geocode Client API (fast, free, high uptime)
  try {
    const res2 = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
      {
        signal: AbortSignal.timeout(4500),
        cache: "no-store",
      }
    );
    if (res2.ok) {
      const bdc = (await res2.json()) as Record<string, unknown>;
      const locality = String(bdc.locality || "").trim();
      const cityName = String(bdc.city || locality || "").trim();
      const stateName = String(bdc.principalSubdivision || "").trim();
      const countryName = String(bdc.countryName || "").trim();
      const postcode = String(bdc.postcode || "").trim();
      const formattedParts = Array.from(
        new Set([locality, cityName, stateName, countryName].filter(Boolean))
      );
      if (formattedParts.length > 0) {
        const formatted = formattedParts.join(", ");
        const hierarchy = await matchGeoHierarchy(countryName, stateName, cityName, formatted);
        const result: GeocodeResultItem = {
          display_name: formatted,
          formatted_address: formatted,
          latitude: lat.toFixed(6),
          longitude: lng.toFixed(6),
          postcode,
          country_name: countryName,
          state_name: stateName,
          city_name: cityName,
          country_id: hierarchy.countryId,
          state_id: hierarchy.stateId,
          city_id: hierarchy.cityId,
        };
        writeCache(cacheKey, result);
        return result;
      }
    }
  } catch {
    // Fall through to regional preset fallback
  }

  // 3. Offline / Metro preset fallback so address field is NEVER blank
  const nearPreset = findNearestPresetByCoords(lat, lng);
  if (nearPreset) {
    const formatted = `${nearPreset.city}, ${nearPreset.state}, Nigeria`;
    const hierarchy = await matchGeoHierarchy("Nigeria", nearPreset.state, nearPreset.city, formatted);
    return {
      display_name: formatted,
      formatted_address: formatted,
      latitude: lat.toFixed(6),
      longitude: lng.toFixed(6),
      postcode: nearPreset.postcode || "",
      country_name: "Nigeria",
      state_name: nearPreset.state,
      city_name: nearPreset.city,
      country_id: hierarchy.countryId || 160,
      state_id: hierarchy.stateId,
      city_id: hierarchy.cityId,
    };
  }

  const coordLabel = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  return {
    display_name: coordLabel,
    formatted_address: coordLabel,
    latitude: lat.toFixed(6),
    longitude: lng.toFixed(6),
    postcode: "",
    country_name: "",
    state_name: "",
    city_name: "",
    country_id: null,
    state_id: null,
    city_id: null,
  };
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const mode = (sp.get("mode") || "search").toLowerCase();

  // Reverse geocoding from coordinates
  if (mode === "reverse") {
    const lat = Number(sp.get("lat"));
    const lng = Number(sp.get("lng"));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ status: false, message: "Invalid coordinates." }, { status: 422 });
    }
    const result = await resolveCoordsToItem(lat, lng);
    return NextResponse.json({ status: true, result });
  }

  // IP / Hosting-Header approximate geolocation fallback (used when desktop GPS times out or lacks hardware)
  if (mode === "ip") {
    const hLat = Number(request.headers.get("x-vercel-ip-latitude"));
    const hLng = Number(request.headers.get("x-vercel-ip-longitude"));
    if (Number.isFinite(hLat) && Number.isFinite(hLng) && (Math.abs(hLat) > 0.001 || Math.abs(hLng) > 0.001)) {
      const result = await resolveCoordsToItem(hLat, hLng);
      return NextResponse.json({ status: true, source: "ip", result });
    }

    const fwd = (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "")
      .split(",")[0]
      .trim();
    const isPrivateIp =
      !fwd ||
      fwd === "127.0.0.1" ||
      fwd === "::1" ||
      fwd.startsWith("192.168.") ||
      fwd.startsWith("10.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(fwd);

    // 1. ipwho.is (returns lat/lng/city/region/country/postal cleanly over HTTPS without API key)
    try {
      const url = isPrivateIp ? "https://ipwho.is/" : `https://ipwho.is/${encodeURIComponent(fwd)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" });
      if (res.ok) {
        const ipd = (await res.json()) as Record<string, unknown>;
        const lat = Number(ipd.latitude);
        const lng = Number(ipd.longitude);
        if (ipd.success !== false && Number.isFinite(lat) && Number.isFinite(lng)) {
          const resolved = await resolveCoordsToItem(lat, lng);
          const fallbackAddr = Array.from(
            new Set(
              [ipd.city, ipd.region, ipd.country]
                .map((x) => String(x || "").trim())
                .filter(Boolean)
            )
          ).join(", ");
          if (!resolved.formatted_address && fallbackAddr) {
            resolved.formatted_address = fallbackAddr;
            resolved.display_name = fallbackAddr;
          }
          return NextResponse.json({ status: true, source: "ip", result: resolved });
        }
      }
    } catch {
      // Try secondary IP provider
    }

    // 2. ipapi.co fallback
    try {
      const url = isPrivateIp ? "https://ipapi.co/json/" : `https://ipapi.co/${encodeURIComponent(fwd)}/json/`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" });
      if (res.ok) {
        const ipd = (await res.json()) as Record<string, unknown>;
        const lat = Number(ipd.latitude);
        const lng = Number(ipd.longitude);
        if (!ipd.error && Number.isFinite(lat) && Number.isFinite(lng)) {
          const resolved = await resolveCoordsToItem(lat, lng);
          return NextResponse.json({ status: true, source: "ip", result: resolved });
        }
      }
    } catch {
      // Fall through cleanly
    }

    return NextResponse.json(
      { status: false, message: "Could not determine approximate network location." },
      { status: 503 }
    );
  }

  // Forward search mode
  const q = (sp.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ status: true, results: [] });
  }

  const cacheKey = `q:${q.toLowerCase()}`;
  const cached = readCache(cacheKey);
  if (cached) return NextResponse.json(cached);

  const results: GeocodeResultItem[] = [];

  // 0. Exact Google Maps Geocoding / Places Text Search when API key is configured
  const googleKey = await getGoogleMapsKey();
  if (googleKey) {
    try {
      const gRes = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&key=${encodeURIComponent(googleKey)}`,
        { signal: AbortSignal.timeout(4500), cache: "no-store" }
      );
      if (gRes.ok) {
        const gJson = (await gRes.json()) as {
          status?: string;
          results?: Array<{
            formatted_address?: string;
            geometry?: { location?: { lat?: number; lng?: number } };
            address_components?: Array<{ long_name?: string; short_name?: string; types?: string[] }>;
          }>;
        };
        if (gJson.status === "OK" && Array.isArray(gJson.results)) {
          for (const item of gJson.results.slice(0, 5)) {
            const latNum = Number(item.geometry?.location?.lat);
            const lonNum = Number(item.geometry?.location?.lng);
            if (!Number.isFinite(latNum) || !Number.isFinite(lonNum) || !item.formatted_address) continue;
            const info = parseGoogleAddressComponents(item.address_components);
            const hierarchy = await matchGeoHierarchy(
              info.countryName,
              info.stateName,
              info.cityName,
              item.formatted_address
            );
            results.push({
              display_name: item.formatted_address,
              formatted_address: item.formatted_address,
              latitude: latNum.toFixed(6),
              longitude: lonNum.toFixed(6),
              postcode: info.postcode,
              country_name: info.countryName,
              state_name: info.stateName,
              city_name: info.cityName,
              country_id: hierarchy.countryId,
              state_id: hierarchy.stateId,
              city_id: hierarchy.cityId,
            });
          }
        }
      }
    } catch {
      // Fall through cleanly
    }
  }

  if (results.length === 0) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(q)}`,
        {
          headers: {
            "User-Agent": "MedicsOnline/1.9.1 (https://medicsonline.ng)",
            "Accept-Language": "en",
          },
          signal: AbortSignal.timeout(5000),
          cache: "no-store",
        }
      );
      if (res.ok) {
        const arr = (await res.json()) as Array<Record<string, unknown>>;
        if (Array.isArray(arr)) {
          for (const item of arr.slice(0, 5)) {
            const latNum = Number(item.lat);
            const lonNum = Number(item.lon);
            if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) continue;
            const info = buildFormattedAddress(item);
            const hierarchy = await matchGeoHierarchy(
              info.countryName,
              info.stateName,
              info.cityName,
              String(item.display_name || info.formatted)
            );
            results.push({
              display_name: String(item.display_name || info.formatted),
              formatted_address: info.formatted,
              latitude: latNum.toFixed(6),
              longitude: lonNum.toFixed(6),
              postcode: info.postcode,
              country_name: info.countryName,
              state_name: info.stateName,
              city_name: info.cityName,
              country_id: hierarchy.countryId,
              state_id: hierarchy.stateId,
              city_id: hierarchy.cityId,
            });
          }
        }
      }
    } catch {
      // Fall back to Nigerian preset matching below
    }
  }

  if (results.length === 0) {
    const presetMatches = CITY_FALLBACK_COORDS.filter((p) => p.keywords.test(q)).slice(0, 3);
    for (const preset of presetMatches) {
      const formatted = `${preset.city}, ${preset.state}, Nigeria`;
      const hierarchy = await matchGeoHierarchy("Nigeria", preset.state, preset.city, formatted);
      results.push({
        display_name: formatted,
        formatted_address: formatted,
        latitude: preset.lat,
        longitude: preset.lng,
        postcode: preset.postcode || "",
        country_name: "Nigeria",
        state_name: preset.state,
        city_name: preset.city,
        country_id: hierarchy.countryId || 160,
        state_id: hierarchy.stateId,
        city_id: hierarchy.cityId,
      });
    }
  }

  const payload = { status: true, results };
  if (results.length > 0) writeCache(cacheKey, payload);
  return NextResponse.json(payload);
}

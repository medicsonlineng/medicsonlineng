import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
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
    .replace(/\b(state|province|municipality|local government|lga|area|city of)\b/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CITY_FALLBACK_COORDS: Array<{ keywords: RegExp; lat: string; lng: string; city: string; state: string }> = [
  { keywords: /ikoyi|lagoon/i, lat: "6.447400", lng: "3.437800", city: "Ikoyi", state: "Lagos" },
  { keywords: /victoria island|vi\b/i, lat: "6.428100", lng: "3.421900", city: "Victoria Island", state: "Lagos" },
  { keywords: /lekki/i, lat: "6.469800", lng: "3.585200", city: "Lekki", state: "Lagos" },
  { keywords: /ikeja/i, lat: "6.601800", lng: "3.351500", city: "Ikeja", state: "Lagos" },
  { keywords: /surulere/i, lat: "6.505900", lng: "3.356800", city: "Surulere", state: "Lagos" },
  { keywords: /yaba/i, lat: "6.509500", lng: "3.371100", city: "Yaba", state: "Lagos" },
  { keywords: /lagos/i, lat: "6.524400", lng: "3.379200", city: "Lagos", state: "Lagos" },
  { keywords: /maitama/i, lat: "9.088200", lng: "7.493400", city: "Maitama", state: "FCT" },
  { keywords: /wuse/i, lat: "9.074800", lng: "7.476000", city: "Wuse", state: "FCT" },
  { keywords: /garki/i, lat: "9.033900", lng: "7.493900", city: "Garki", state: "FCT" },
  { keywords: /abuja|fct|federal capital/i, lat: "9.076500", lng: "7.398600", city: "Abuja", state: "FCT" },
  { keywords: /port harcourt|rivers/i, lat: "4.815600", lng: "7.049800", city: "Port Harcourt", state: "Rivers" },
  { keywords: /ibadan|oyo/i, lat: "7.377500", lng: "3.947000", city: "Ibadan", state: "Oyo" },
  { keywords: /kano/i, lat: "12.002200", lng: "8.592000", city: "Kano", state: "Kano" },
  { keywords: /enugu/i, lat: "6.458400", lng: "7.546400", city: "Enugu", state: "Enugu" },
  { keywords: /kaduna/i, lat: "10.510500", lng: "7.416500", city: "Kaduna", state: "Kaduna" },
  { keywords: /benin|edo/i, lat: "6.335000", lng: "5.603700", city: "Benin City", state: "Edo" },
];

async function matchGeoHierarchy(countryName: string, stateName: string, cityName: string) {
  await connectDB();
  let countryId: number | null = null;
  let stateId: number | null = null;
  let cityId: number | null = null;

  const cleanCountry = normalizePlaceName(countryName);
  const cleanState = normalizePlaceName(stateName);
  const cleanCity = normalizePlaceName(cityName);

  if (cleanCountry) {
    const countries = await Country.find({ deleted_at: null })
      .select("id name")
      .lean<Array<{ id: number; name: string }>>();
    const hit = countries.find((c) => normalizePlaceName(c.name) === cleanCountry) ||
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
    const altState = cleanState.includes("federal capital territory") ? "abuja" : cleanState;
    const hitState =
      states.find((s) => {
        const sn = normalizePlaceName(s.name);
        return sn === cleanState || sn === altState;
      }) ||
      states.find((s) => {
        const sn = normalizePlaceName(s.name);
        return sn.includes(cleanState) || cleanState.includes(sn) || (altState === "abuja" && (sn.includes("abuja") || sn.includes("fct")));
      });
    if (hitState) {
      stateId = Number(hitState.id);
      if (!countryId && hitState.country_id) countryId = Number(hitState.country_id);
    }
  }

  if (cleanCity) {
    const cityQuery: Record<string, unknown> = { deleted_at: null };
    if (stateId) cityQuery.state_id = stateId;
    const cities = await City.find(cityQuery)
      .select("id name state_id")
      .limit(600)
      .lean<Array<{ id: number; name: string; state_id?: number }>>();
    const hitCity =
      cities.find((c) => normalizePlaceName(c.name) === cleanCity) ||
      cities.find((c) => {
        const cn = normalizePlaceName(c.name);
        return cn.includes(cleanCity) || cleanCity.includes(cn);
      });
    if (hitCity) {
      cityId = Number(hitCity.id);
      if (!stateId && hitCity.state_id) stateId = Number(hitCity.state_id);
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
  const road = [addr.house_number, addr.road || addr.pedestrian || addr.neighbourhood].filter(Boolean).join(" ").trim();
  const suburb = addr.suburb || addr.quarter || addr.city_district || "";
  const cityName = addr.city || addr.town || addr.village || addr.county || "";
  const stateName = addr.state || addr.region || "";
  const countryName = addr.country || "";
  const postcode = addr.postcode || "";

  const parts = Array.from(new Set([road, suburb, cityName, stateName, countryName].filter(Boolean)));
  const formatted = parts.length > 0 ? parts.join(", ") : String(item.display_name || "");
  return { formatted, postcode, countryName, stateName, cityName };
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const mode = (sp.get("mode") || "search").toLowerCase();

  if (mode === "reverse") {
    const lat = Number(sp.get("lat"));
    const lng = Number(sp.get("lng"));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ status: false, message: "Invalid coordinates." }, { status: 422 });
    }
    const cacheKey = `rev:${lat.toFixed(5)},${lng.toFixed(5)}`;
    const cached = readCache(cacheKey);
    if (cached) return NextResponse.json(cached);

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`,
        {
          headers: {
            "User-Agent": "MedicsOnline/1.9.1 (https://medicsonline.ng)",
            "Accept-Language": "en",
          },
          cache: "no-store",
        }
      );
      const raw = (await res.json()) as Record<string, unknown>;
      const info = buildFormattedAddress(raw);
      const hierarchy = await matchGeoHierarchy(info.countryName, info.stateName, info.cityName);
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
      const payload = { status: true, result };
      writeCache(cacheKey, payload);
      return NextResponse.json(payload);
    } catch {
      const payload = {
        status: true,
        result: {
          display_name: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          formatted_address: "",
          latitude: lat.toFixed(6),
          longitude: lng.toFixed(6),
          postcode: "",
          country_name: "Nigeria",
          state_name: "",
          city_name: "",
          country_id: 160,
          state_id: null,
          city_id: null,
        } satisfies GeocodeResultItem,
      };
      return NextResponse.json(payload);
    }
  }

  // Forward search mode
  const q = (sp.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ status: true, results: [] });
  }

  const cacheKey = `q:${q.toLowerCase()}`;
  const cached = readCache(cacheKey);
  if (cached) return NextResponse.json(cached);

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(q)}`,
      {
        headers: {
          "User-Agent": "MedicsOnline/1.9.1 (https://medicsonline.ng)",
          "Accept-Language": "en",
        },
        cache: "no-store",
      }
    );
    const arr = (await res.json()) as Array<Record<string, unknown>>;
    const results: GeocodeResultItem[] = [];
    if (Array.isArray(arr)) {
      for (const item of arr.slice(0, 5)) {
        const latNum = Number(item.lat);
        const lonNum = Number(item.lon);
        if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) continue;
        const info = buildFormattedAddress(item);
        const hierarchy = await matchGeoHierarchy(info.countryName, info.stateName, info.cityName);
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

    if (results.length === 0) {
      const preset = CITY_FALLBACK_COORDS.find((p) => p.keywords.test(q));
      if (preset) {
        const hierarchy = await matchGeoHierarchy("Nigeria", preset.state, preset.city);
        results.push({
          display_name: `${preset.city}, ${preset.state}, Nigeria`,
          formatted_address: `${preset.city}, ${preset.state}, Nigeria`,
          latitude: preset.lat,
          longitude: preset.lng,
          postcode: "",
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
    writeCache(cacheKey, payload);
    return NextResponse.json(payload);
  } catch {
    const preset = CITY_FALLBACK_COORDS.find((p) => p.keywords.test(q));
    const results: GeocodeResultItem[] = [];
    if (preset) {
      const hierarchy = await matchGeoHierarchy("Nigeria", preset.state, preset.city);
      results.push({
        display_name: `${preset.city}, ${preset.state}, Nigeria`,
        formatted_address: `${preset.city}, ${preset.state}, Nigeria`,
        latitude: preset.lat,
        longitude: preset.lng,
        postcode: "",
        country_name: "Nigeria",
        state_name: preset.state,
        city_name: preset.city,
        country_id: hierarchy.countryId || 160,
        state_id: hierarchy.stateId,
        city_id: hierarchy.cityId,
      });
    }
    return NextResponse.json({ status: true, results });
  }
}

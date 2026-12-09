import { connectDB } from "@/lib/db";
import { DoctorRating, DoctorSession, User } from "@/models";

const DEFAULT_SELECT_TTL_MS = 120_000;
const STATIC_LOOKUP_TTL_MS = 120_000;
const DOCTOR_EXTRAS_TTL_MS = 180_000;
const DASHBOARD_TTL_MS = 20_000;
const CRUD_LIST_TTL_MS = 12_000;

interface CacheEntry {
  val: unknown;
  expiresAt: number;
}

const selectOptionsCache = new Map<string, CacheEntry>();
const selectOptionsInFlight = new Map<string, Promise<unknown>>();

const staticLookupCache = new Map<string, CacheEntry>();
const staticLookupInFlight = new Map<string, Promise<unknown>>();

const doctorExtrasCache = new Map<number, CacheEntry>();
const doctorExtrasInFlight = new Map<number, Promise<DoctorDetailExtras>>();

const dashboardCache = new Map<string, CacheEntry>();
const dashboardInFlight = new Map<string, Promise<unknown>>();

const crudListCache = new Map<string, CacheEntry>();
const crudListInFlight = new Map<string, Promise<unknown>>();

export interface DoctorDetailExtras {
  sessions: Array<Record<string, unknown>>;
  ratings: Array<{
    id: number;
    user_id: number;
    rating: number;
    title: string;
    review_msg: string;
    reviewer_name: string;
  }>;
}

export function clearSelectOptionsCache(): void {
  selectOptionsCache.clear();
  selectOptionsInFlight.clear();
}

export function clearStaticLookupCache(prefix?: string): void {
  if (!prefix) {
    staticLookupCache.clear();
    staticLookupInFlight.clear();
    return;
  }
  for (const k of staticLookupCache.keys()) {
    if (k.startsWith(prefix)) staticLookupCache.delete(k);
  }
  for (const k of staticLookupInFlight.keys()) {
    if (k.startsWith(prefix)) staticLookupInFlight.delete(k);
  }
}

export function clearDashboardCache(): void {
  dashboardCache.clear();
  dashboardInFlight.clear();
}

export function clearCrudListCache(resourcePrefix?: string): void {
  if (!resourcePrefix) {
    crudListCache.clear();
    crudListInFlight.clear();
    return;
  }
  for (const k of crudListCache.keys()) {
    if (k.startsWith(`${resourcePrefix}:`)) crudListCache.delete(k);
  }
  for (const k of crudListInFlight.keys()) {
    if (k.startsWith(`${resourcePrefix}:`)) crudListInFlight.delete(k);
  }
}

export function clearDoctorExtrasCache(doctorUserId?: number): void {
  if (typeof doctorUserId === "number") {
    doctorExtrasCache.delete(doctorUserId);
    doctorExtrasInFlight.delete(doctorUserId);
  } else {
    doctorExtrasCache.clear();
    doctorExtrasInFlight.clear();
  }
}

export function clearBackendCaches(): void {
  clearSelectOptionsCache();
  clearStaticLookupCache();
  clearDashboardCache();
  clearCrudListCache();
  clearDoctorExtrasCache();
}

function runCached<T>(
  cacheMap: Map<string, CacheEntry>,
  inFlightMap: Map<string, Promise<unknown>>,
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const hit = cacheMap.get(key);
  if (hit && hit.expiresAt > now) {
    return Promise.resolve(hit.val as T);
  }
  const existing = inFlightMap.get(key);
  if (existing) {
    return existing as Promise<T>;
  }
  const p = loader()
    .then((val) => {
      if (cacheMap.size > 400) {
        const firstKey = cacheMap.keys().next().value;
        if (firstKey) cacheMap.delete(firstKey);
      }
      cacheMap.set(key, { val, expiresAt: Date.now() + ttlMs });
      return val;
    })
    .finally(() => {
      inFlightMap.delete(key);
    });
  inFlightMap.set(key, p);
  return p;
}

export function cachedDashboard<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs: number = DASHBOARD_TTL_MS
): Promise<T> {
  return runCached(dashboardCache, dashboardInFlight, key, ttlMs, loader);
}

export function cachedSelectOption<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs: number = DEFAULT_SELECT_TTL_MS
): Promise<T> {
  return runCached(selectOptionsCache, selectOptionsInFlight, key, ttlMs, loader);
}

export function cachedStaticLookup<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs: number = STATIC_LOOKUP_TTL_MS
): Promise<T> {
  return runCached(staticLookupCache, staticLookupInFlight, key, ttlMs, loader);
}

export function cachedCrudList<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs: number = CRUD_LIST_TTL_MS
): Promise<T> {
  return runCached(crudListCache, crudListInFlight, key, ttlMs, loader);
}

export async function getDoctorDetailExtras(doctorUserId: number): Promise<DoctorDetailExtras> {
  if (!doctorUserId) return { sessions: [], ratings: [] };
  const now = Date.now();
  const hit = doctorExtrasCache.get(doctorUserId);
  if (hit && hit.expiresAt > now) {
    return hit.val as DoctorDetailExtras;
  }
  const existing = doctorExtrasInFlight.get(doctorUserId);
  if (existing) return existing;

  const p = (async (): Promise<DoctorDetailExtras> => {
    await connectDB();
    const [sessions, ratingsRaw] = await Promise.all([
      DoctorSession.find({ doctor_id: doctorUserId, deleted_at: null })
        .select("id day start_time end_time is_holiday breaks")
        .lean<Array<Record<string, unknown>>>(),
      DoctorRating.find({ doctor_id: doctorUserId })
        .select("id user_id rating title review_msg")
        .sort({ id: -1 })
        .lean<Array<Record<string, unknown>>>(),
    ]);

    const rUserIds = Array.from(new Set(ratingsRaw.map((r) => Number(r.user_id)).filter(Boolean)));
    const rUsers = rUserIds.length
      ? await User.find({ id: { $in: rUserIds } })
          .select("id first_name last_name")
          .lean<Array<Record<string, unknown>>>()
      : [];
    const rMap = new Map(
      rUsers.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()])
    );

    const val: DoctorDetailExtras = {
      sessions,
      ratings: ratingsRaw.map((r) => ({
        id: Number(r.id),
        user_id: Number(r.user_id || 0),
        rating: Number(r.rating || 5),
        title: String(r.title || ""),
        review_msg: String(r.review_msg || ""),
        reviewer_name: rMap.get(Number(r.user_id)) || "Verified Patient",
      })),
    };
    doctorExtrasCache.set(doctorUserId, { val, expiresAt: Date.now() + DOCTOR_EXTRAS_TTL_MS });
    return val;
  })().finally(() => {
    doctorExtrasInFlight.delete(doctorUserId);
  });

  doctorExtrasInFlight.set(doctorUserId, p);
  return p;
}

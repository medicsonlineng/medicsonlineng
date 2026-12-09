import { cache } from "react";
import { connectDB } from "@/lib/db";
import { DoctorRating, DoctorSession, User } from "@/models";

const DEFAULT_TTL_MS = 120_000;
const DOCTOR_EXTRAS_TTL_MS = 300_000;
const DASHBOARD_TTL_MS = 15_000;

interface CacheEntry {
  val: unknown;
  expiresAt: number;
}

const selectOptionsCache = new Map<string, CacheEntry>();
const selectOptionsInFlight = new Map<string, Promise<unknown>>();

const doctorExtrasCache = new Map<number, CacheEntry>();
const doctorExtrasInFlight = new Map<number, Promise<DoctorDetailExtras>>();

const dashboardCache = new Map<string, CacheEntry>();
const dashboardInFlight = new Map<string, Promise<unknown>>();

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

export function clearDashboardCache(): void {
  dashboardCache.clear();
  dashboardInFlight.clear();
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
  clearDashboardCache();
  clearDoctorExtrasCache();
}

export async function cachedDashboard<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs: number = DASHBOARD_TTL_MS
): Promise<T> {
  const now = Date.now();
  const hit = dashboardCache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.val as T;
  }
  const existing = dashboardInFlight.get(key);
  if (existing) {
    return (await existing) as T;
  }
  const p = loader()
    .then((val) => {
      dashboardCache.set(key, { val, expiresAt: Date.now() + ttlMs });
      return val;
    })
    .finally(() => {
      dashboardInFlight.delete(key);
    });
  dashboardInFlight.set(key, p);
  return p;
}

export async function cachedSelectOption<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs: number = DEFAULT_TTL_MS
): Promise<T> {
  const now = Date.now();
  const hit = selectOptionsCache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.val as T;
  }
  const existing = selectOptionsInFlight.get(key);
  if (existing) {
    return (await existing) as T;
  }
  const p = loader()
    .then((val) => {
      selectOptionsCache.set(key, { val, expiresAt: Date.now() + ttlMs });
      return val;
    })
    .finally(() => {
      selectOptionsInFlight.delete(key);
    });
  selectOptionsInFlight.set(key, p);
  return p;
}

export const getCachedDoctorDetailExtras = cache(
  async (doctorUserId: number): Promise<DoctorDetailExtras> => {
    const now = Date.now();
    const hit = doctorExtrasCache.get(doctorUserId);
    if (hit && hit.expiresAt > now) {
      return hit.val as DoctorDetailExtras;
    }
    const existing = doctorExtrasInFlight.get(doctorUserId);
    if (existing) {
      return existing;
    }

    const p = (async (): Promise<DoctorDetailExtras> => {
      await connectDB();
      const [sessions, ratingsRaw] = await Promise.all([
        DoctorSession.find({ doctor_id: doctorUserId, deleted_at: null })
          .select("day start_time end_time is_holiday")
          .lean<Array<Record<string, unknown>>>(),
        DoctorRating.find({ doctor_id: doctorUserId })
          .select("id user_id rating title review_msg")
          .sort({ id: -1 })
          .lean<Array<Record<string, unknown>>>(),
      ]);

      const rUserIds = Array.from(
        new Set(ratingsRaw.map((r) => Number(r.user_id || 0)).filter(Boolean))
      );
      const rUsers = rUserIds.length
        ? await User.find({ id: { $in: rUserIds } })
            .select("id first_name last_name")
            .lean<Array<{ id: number; first_name?: string; last_name?: string }>>()
        : [];
      const rMap = new Map(
        rUsers.map((u) => [
          Number(u.id),
          `${u.first_name || ""} ${u.last_name || ""}`.trim() || "Patient",
        ])
      );

      const val: DoctorDetailExtras = {
        sessions,
        ratings: ratingsRaw.map((r) => ({
          id: Number(r.id || 0),
          user_id: Number(r.user_id || 0),
          rating: Number(r.rating || 0),
          title: String(r.title || ""),
          review_msg: String(r.review_msg || ""),
          reviewer_name: rMap.get(Number(r.user_id)) || "Patient",
        })),
      };
      doctorExtrasCache.set(doctorUserId, {
        val,
        expiresAt: Date.now() + DOCTOR_EXTRAS_TTL_MS,
      });
      return val;
    })().finally(() => {
      doctorExtrasInFlight.delete(doctorUserId);
    });

    doctorExtrasInFlight.set(doctorUserId, p);
    return p;
  }
);

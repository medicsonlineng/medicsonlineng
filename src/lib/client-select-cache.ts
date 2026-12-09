"use client";

const SELECT_TTL_MS = 120_000;

interface SelectCacheEntry {
  list: Array<Record<string, unknown>>;
  expiresAt: number;
}

const selectCache = new Map<string, SelectCacheEntry>();
const selectInFlight = new Map<string, Promise<Array<Record<string, unknown>>>>();
const swrCache = new Map<string, { val: unknown; expiresAt: number }>();

export function clearClientSelectResourcesCache(): void {
  selectCache.clear();
  selectInFlight.clear();
}

export function getSwrClientCache<T>(key: string): T | null {
  const hit = swrCache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.val as T;
  }
  return null;
}

export function setSwrClientCache<T>(key: string, val: T, ttlMs: number = 30_000): void {
  if (swrCache.size > 150) {
    const firstKey = swrCache.keys().next().value;
    if (firstKey) swrCache.delete(firstKey);
  }
  swrCache.set(key, { val, expiresAt: Date.now() + ttlMs });
}

export function clearSwrClientCache(prefix?: string): void {
  if (!prefix) {
    swrCache.clear();
    return;
  }
  for (const k of swrCache.keys()) {
    if (k.startsWith(prefix)) swrCache.delete(k);
  }
}

export function clearAllClientDataCaches(): void {
  clearClientSelectResourcesCache();
  clearSwrClientCache();
}

export async function fetchCachedSelectResources(
  resources: string[],
  userIdScope: number | string = "anon"
): Promise<Record<string, Array<Record<string, unknown>>>> {
  const uniq = Array.from(new Set(resources.filter(Boolean)));
  if (uniq.length === 0) return {};

  const prefix = String(userIdScope || "anon");
  const now = Date.now();
  const missing = uniq.filter((rn) => {
    const hit = selectCache.get(`${prefix}:${rn}`);
    return !hit || hit.expiresAt <= now;
  });

  const toFetch = missing.filter((rn) => !selectInFlight.has(`${prefix}:${rn}`));
  if (toFetch.length > 0) {
    const batchPromise = fetch(
      `/api/backend/select-options?resources=${encodeURIComponent(toFetch.join(","))}`,
      { credentials: "include", cache: "no-store" }
    )
      .then((r) => r.json())
      .catch(() => null);

    for (const rn of toFetch) {
      const ck = `${prefix}:${rn}`;
      const p = batchPromise
        .then((json) => {
          const rawList =
            json?.status && json?.data && Array.isArray(json.data[rn])
              ? (json.data[rn] as Array<Record<string, unknown>>)
              : [];
          if (json?.status && json?.data) {
            selectCache.set(ck, {
              list: rawList,
              expiresAt: Date.now() + SELECT_TTL_MS,
            });
          }
          return rawList;
        })
        .finally(() => {
          selectInFlight.delete(ck);
        });
      selectInFlight.set(ck, p);
    }
  }

  const out: Record<string, Array<Record<string, unknown>>> = {};
  await Promise.all(
    uniq.map(async (rn) => {
      const ck = `${prefix}:${rn}`;
      const hit = selectCache.get(ck);
      if (hit && hit.expiresAt > Date.now()) {
        out[rn] = hit.list;
        return;
      }
      const p = selectInFlight.get(ck);
      out[rn] = p ? await p : [];
    })
  );
  return out;
}

const CHUNK_RELOAD_STORAGE_KEY = "medicsonline_chunk_reload_at";
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;
const CHUNK_ERROR_REGEX =
  /ChunkLoadError|Loading (?:CSS )?chunk|Failed to fetch dynamically imported module|Importing a module script failed/i;

/**
 * Determine whether an error or DOM load event represents a stale deployment chunk failure.
 */
export function isChunkLoadError(input: unknown): boolean {
  if (!input) return false;
  if (typeof input === "string") return CHUNK_ERROR_REGEX.test(input);

  if (typeof input === "object") {
    const obj = input as {
      name?: unknown;
      message?: unknown;
      error?: unknown;
      reason?: unknown;
      target?: unknown;
    };

    if (typeof obj.name === "string" && obj.name === "ChunkLoadError") return true;
    if (typeof obj.message === "string" && CHUNK_ERROR_REGEX.test(obj.message)) return true;
    if (obj.error && obj.error !== input && isChunkLoadError(obj.error)) return true;
    if (obj.reason && obj.reason !== input && isChunkLoadError(obj.reason)) return true;

    const target = obj.target as { tagName?: string; src?: string; href?: string } | undefined;
    if (target && (target.tagName === "SCRIPT" || target.tagName === "LINK")) {
      const url = target.src || target.href || "";
      if (url.includes("/_next/static/")) return true;
    }
  }

  return false;
}

/**
 * Reload the page once within the cooldown window so stale tabs load new deployment chunks.
 * Returns true if a reload was triggered, false if blocked by cooldown or SSR.
 */
export function recoverFromChunkError(force = false): boolean {
  if (typeof window === "undefined") return false;
  try {
    const now = Date.now();
    const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || "0");
    if (!force && lastReload > 0 && now - lastReload < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
  } catch {
    // sessionStorage unavailable (private browsing restrictions); proceed if forced or best-effort
  }
  window.location.reload();
  return true;
}

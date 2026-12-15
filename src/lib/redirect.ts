const AUTH_ROUTE_PREFIXES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/multi-factor-auth",
  "/admin/login",
  "/admin/forgot-password",
  "/admin/reset-password",
];

/**
 * Normalizes and validates an internal post-auth redirect target, allowing
 * relative paths and same-origin URLs while blocking open redirects and auth loops.
 */
export function sanitizeRedirectPath(
  raw: unknown,
  fallback = "/",
  allowedOrigin?: string
): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  let candidate = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const originToMatch =
        allowedOrigin ||
        (typeof window !== "undefined" ? window.location.origin : undefined);
      if (!originToMatch || parsed.origin !== originToMatch) {
        return fallback;
      }
      candidate = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return fallback;
    }
  }

  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }

  const pathOnly = candidate.split(/[?#]/)[0];
  if (
    AUTH_ROUTE_PREFIXES.some(
      (prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`)
    )
  ) {
    return fallback;
  }

  return candidate;
}

/**
 * Appends a sanitized `?redirect=...` query parameter onto an auth/route URL.
 */
export function appendRedirectParam(
  href: string,
  redirectPath: unknown,
  allowedOrigin?: string
): string {
  const safe = sanitizeRedirectPath(redirectPath, "/", allowedOrigin);
  if (!safe || safe === "/") return href;
  const sep = href.includes("?") ? "&" : "?";
  return `${href}${sep}redirect=${encodeURIComponent(safe)}`;
}

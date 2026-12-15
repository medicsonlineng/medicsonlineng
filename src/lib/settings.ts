import crypto from "crypto";
import { cache } from "react";
import { unstable_cache, revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { Setting, Currency, FrontendSetting, Plugin } from "@/models";
import { PAYMENT_GATEWAY_SPECS } from "@/lib/payment-gateways";
import {
  type PrimaryCurrencyInfo,
  DEFAULT_NGN_CURRENCY,
  formatCurrencyAmount,
} from "@/lib/currency";

export { type PrimaryCurrencyInfo, DEFAULT_NGN_CURRENCY, formatCurrencyAmount };
export { BRAND_NAME, DEFAULT_LOGOS } from "@/lib/settings-shared";
import { BRAND_NAME, DEFAULT_LOGOS } from "@/lib/settings-shared";

interface SettingsCacheEntry {
  map: Record<string, string>;
  expiresAt: number;
}

const SETTINGS_CACHE_TTL_MS = 120_000;

interface SettingsGlobalCache {
  settingsCache: SettingsCacheEntry | null;
  currencyCache: { val: PrimaryCurrencyInfo; expiresAt: number } | null;
  pluginsCache: { map: Map<string, boolean>; expiresAt: number } | null;
  frontendSettingsCache: { map: Record<string, Record<string, unknown>>; expiresAt: number } | null;
  settingsInFlight: Promise<Record<string, string>> | null;
  currencyInFlight: Promise<PrimaryCurrencyInfo> | null;
  pluginsInFlight: Promise<Map<string, boolean>> | null;
  frontendSettingsInFlight: Promise<Record<string, Record<string, unknown>>> | null;
}

const gSettings = globalThis as unknown as { __kiviSettingsCache?: SettingsGlobalCache };
if (!gSettings.__kiviSettingsCache) {
  gSettings.__kiviSettingsCache = {
    settingsCache: null,
    currencyCache: null,
    pluginsCache: null,
    frontendSettingsCache: null,
    settingsInFlight: null,
    currencyInFlight: null,
    pluginsInFlight: null,
    frontendSettingsInFlight: null,
  };
}
const sCache = gSettings.__kiviSettingsCache;

export function clearSettingsCache(): void {
  sCache.settingsCache = null;
  sCache.currencyCache = null;
  sCache.pluginsCache = null;
  sCache.frontendSettingsCache = null;
  sCache.settingsInFlight = null;
  sCache.currencyInFlight = null;
  sCache.pluginsInFlight = null;
  sCache.frontendSettingsInFlight = null;
  try {
    revalidateTag("settings");
  } catch {
    // Ignore outside Next.js request/cache context (e.g., CLI scripts)
  }
}

export const invalidateSettingsCache = clearSettingsCache;

async function withSettingsDataCache<T>(key: string, loader: () => Promise<T>): Promise<T> {
  try {
    const cachedFn = unstable_cache(loader, ["kivi-settings", key], {
      revalidate: 120,
      tags: ["settings"],
    });
    return await cachedFn();
  } catch {
    return loader();
  }
}

const getSettingsMapMemo = cache(async () => {
  const now = Date.now();
  if (sCache.settingsCache && sCache.settingsCache.expiresAt > now) {
    return sCache.settingsCache.map;
  }
  if (!sCache.settingsInFlight) {
    sCache.settingsInFlight = withSettingsDataCache("settings_map", fetchSettingsMapFromDb)
      .then((map) => {
        sCache.settingsCache = { map, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
        return map;
      })
      .finally(() => {
        sCache.settingsInFlight = null;
      });
  }
  return sCache.settingsInFlight;
});

async function fetchSettingsMapFromDb(): Promise<Record<string, string>> {
  const now = Date.now();
  await connectDB();
  const rows = await Setting.find({ deleted_at: null })
    .select("name val")
    .lean<Array<{ name: string; val: unknown }>>();
  const map: Record<string, string> = {
    app_name: process.env.APP_NAME || BRAND_NAME,
    logo: DEFAULT_LOGOS.logo,
    mini_logo: DEFAULT_LOGOS.mini_logo,
    dark_logo: DEFAULT_LOGOS.dark_logo,
    dark_mini_logo: DEFAULT_LOGOS.dark_mini_logo,
    favicon: DEFAULT_LOGOS.favicon,
    default_time_zone: process.env.APP_TIMEZONE || "UTC",
    date_formate: "Y-m-d",
    time_formate: "g:i A",
    data_table_limit: "10",
    helpline_number: "+234 703 858 7375",
    inquriy_email: "support@medicsonline.ng",
    short_description:
      "MedicsOnline: Simplifying online appointments. Find doctors, book slots, manage health conveniently.",
  };

  for (const row of rows) {
    if (row.name && row.val !== null && row.val !== undefined) {
      map[row.name] = String(row.val);
    }
  }

  // Always guarantee MedicsOnline logos if empty or legacy KiviCare default
  if (!map.logo || map.logo.includes("kivicare")) map.logo = DEFAULT_LOGOS.logo;
  if (!map.dark_logo || map.dark_logo.includes("kivicare")) map.dark_logo = DEFAULT_LOGOS.dark_logo;
  if (!map.mini_logo || map.mini_logo.includes("kivicare")) map.mini_logo = DEFAULT_LOGOS.mini_logo;
  if (!map.dark_mini_logo || map.dark_mini_logo.includes("kivicare")) map.dark_mini_logo = DEFAULT_LOGOS.dark_mini_logo;
  if (!map.favicon || map.favicon.includes("kivicare")) map.favicon = DEFAULT_LOGOS.favicon;
  if (!map.app_name || map.app_name.toLowerCase().includes("kivicare")) {
    map.app_name = process.env.APP_NAME || BRAND_NAME;
  }
  // Never expose legacy third-party KiviCare store links; keep clean generic links until Superadmin configures real URLs
  for (const storeKey of [
    "patient_app_play_store",
    "patient_app_app_store",
    "clinicadmin_app_play_store",
    "clinicadmin_app_app_store",
    "customer_app_play_store",
    "customer_app_app_store",
    "doctor_app_play_store",
    "doctor_app_app_store",
  ]) {
    const val = (map[storeKey] || "").trim();
    if (!val || /kivicare|com\.wellness/i.test(val)) {
      map[storeKey] = "#";
    }
  }

  sCache.settingsCache = { map, expiresAt: now + SETTINGS_CACHE_TTL_MS };
  return map;
}

export async function getSettingsMap(forceRefresh = false): Promise<Record<string, string>> {
  if (forceRefresh) {
    clearSettingsCache();
    return fetchSettingsMapFromDb();
  }
  return getSettingsMapMemo();
}

export async function getSetting(name: string, defaultValue = ""): Promise<string> {
  const map = await getSettingsMap();
  return map[name] !== undefined && map[name] !== "" ? map[name] : defaultValue;
}

export async function setSetting(
  name: string,
  val: string | number | boolean,
  type = "string"
): Promise<void> {
  await connectDB();
  const now = new Date();
  await Setting.findOneAndUpdate(
    { name },
    {
      $set: {
        name,
        val: String(val),
        type,
        updated_at: now,
        deleted_at: null,
      },
      $setOnInsert: { created_at: now },
    },
    { upsert: true }
  );
  clearSettingsCache();
}

export async function upsertSettings(
  pairs: Record<string, string | number | boolean>,
  updatedBy?: number
): Promise<void> {
  await connectDB();
  const now = new Date();
  const ops = Object.entries(pairs)
    .filter(([name]) => Boolean(name))
    .map(([name, val]) => ({
      updateOne: {
        filter: { name },
        update: {
          $set: {
            name,
            val: String(val),
            type: "string",
            updated_at: now,
            ...(updatedBy ? { updated_by: updatedBy } : {}),
            deleted_at: null,
          },
          $setOnInsert: { created_at: now },
        },
        upsert: true,
      },
    }));
  if (ops.length > 0) {
    await Setting.bulkWrite(ops, { ordered: false });
  }
  clearSettingsCache();
}

export async function isMultiVendor(): Promise<boolean> {
  return (await getSetting("is_multi_vendor", "0")) === "1";
}

export async function isBodyChartEnabled(): Promise<boolean> {
  return (await getSetting("is_body_chart", "1")) === "1";
}

export async function isSoapEnabled(): Promise<boolean> {
  return (await getSetting("view_patient_soap", "1")) === "1";
}

export async function isTelemedEnabled(): Promise<boolean> {
  return (await getSetting("is_telemed_setting", "1")) === "1";
}

export const isPluginActive = cache(async (slug: string): Promise<boolean> => {
  const now = Date.now();
  const key = slug.toLowerCase();
  if (sCache.pluginsCache && sCache.pluginsCache.expiresAt > now) {
    if (sCache.pluginsCache.map.has(key)) return Boolean(sCache.pluginsCache.map.get(key));
    return key === "pharma";
  }

  if (!sCache.pluginsInFlight) {
    sCache.pluginsInFlight = withSettingsDataCache("plugins_record", async () => {
      await connectDB();
      const rows = await Plugin.find({ deleted_at: null })
        .select("plugin_name name status")
        .lean<Array<{ plugin_name?: string; name?: string; status?: number }>>();
      const rec: Record<string, boolean> = {};
      for (const p of rows) {
        const active = Number(p.status) === 1;
        if (p.plugin_name) rec[String(p.plugin_name).toLowerCase()] = active;
        if (p.name) rec[String(p.name).toLowerCase()] = active;
      }
      return rec;
    })
      .then((rec) => {
        const map = new Map<string, boolean>(Object.entries(rec));
        sCache.pluginsCache = { map, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
        return map;
      })
      .finally(() => {
        sCache.pluginsInFlight = null;
      });
  }

  const map = await sCache.pluginsInFlight;
  if (map.has(key)) return Boolean(map.get(key));
  return key === "pharma";
});

export const getPrimaryCurrency = cache(async (): Promise<PrimaryCurrencyInfo> => {
  const now = Date.now();
  if (sCache.currencyCache && sCache.currencyCache.expiresAt > now) {
    return sCache.currencyCache.val;
  }

  if (!sCache.currencyInFlight) {
    sCache.currencyInFlight = withSettingsDataCache("primary_currency", async () => {
      await connectDB();
      const cur =
        (await Currency.findOne({ is_primary: 1, deleted_at: null }).lean<PrimaryCurrencyInfo>()) ||
        (await Currency.findOne({ currency_code: "NGN", deleted_at: null }).lean<PrimaryCurrencyInfo>());
      const resolved: PrimaryCurrencyInfo = cur
        ? {
            id: cur.id || 2,
            currency_name: cur.currency_name || "Nigerian Naira",
            currency_symbol: cur.currency_symbol || "₦",
            symbol: cur.currency_symbol || "₦",
            currency_code: cur.currency_code || "NGN",
            currency_position: cur.currency_position || "left",
            no_of_decimal: Number(cur.no_of_decimal ?? 2),
            thousand_separator: cur.thousand_separator || ",",
            decimal_separator: cur.decimal_separator || ".",
          }
        : DEFAULT_NGN_CURRENCY;
      return resolved;
    })
      .then((resolved) => {
        sCache.currencyCache = { val: resolved, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
        return resolved;
      })
      .finally(() => {
        sCache.currencyInFlight = null;
      });
  }

  return sCache.currencyInFlight;
});

export const getFrontendSettingsMap = cache(async (): Promise<Record<string, Record<string, unknown>>> => {
  const now = Date.now();
  if (sCache.frontendSettingsCache && sCache.frontendSettingsCache.expiresAt > now) {
    return sCache.frontendSettingsCache.map;
  }

  if (!sCache.frontendSettingsInFlight) {
    sCache.frontendSettingsInFlight = withSettingsDataCache("frontend_settings_map", async () => {
      await connectDB();
      const rows = await FrontendSetting.find({})
        .select("key type value status")
        .lean<Array<{ key: string; type?: string; value?: string; status?: number }>>();
      const out: Record<string, Record<string, unknown>> = {};
      for (const r of rows) {
        if (!r.key) continue;
        try {
          const parsed = typeof r.value === "string" ? JSON.parse(r.value) : r.value || {};
          out[r.key] = { ...parsed, _status: r.status ?? 1 };
        } catch {
          out[r.key] = { _status: r.status ?? 1 };
        }
      }
      return out;
    })
      .then((out) => {
        sCache.frontendSettingsCache = { map: out, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS };
        return out;
      })
      .finally(() => {
        sCache.frontendSettingsInFlight = null;
      });
  }

  return sCache.frontendSettingsInFlight;
});

export interface ApprovedPaymentGateway {
  id: string;
  key: string;
  label: string;
  description: string;
  icon: string;
  isDigital: boolean;
  configured: boolean;
}

export async function getApprovedPaymentGateways(opts?: {
  includeCash?: boolean;
  includeWallet?: boolean;
}): Promise<ApprovedPaymentGateway[]> {
  const map = await getSettingsMap();
  const includeCash = opts?.includeCash ?? true;
  const includeWallet = opts?.includeWallet ?? true;

  const out: ApprovedPaymentGateway[] = [];
  for (const spec of PAYMENT_GATEWAY_SPECS) {
    if (spec.id === "cash") {
      if (!includeCash || map.cash === "0") continue;
      out.push({
        id: spec.id,
        key: spec.toggleKey,
        label: spec.label,
        description: spec.description,
        icon: spec.icon,
        isDigital: false,
        configured: true,
      });
      continue;
    }
    if (spec.id === "Wallet") {
      if (!includeWallet || map.wallet === "0") continue;
      out.push({
        id: spec.id,
        key: spec.toggleKey,
        label: spec.label,
        description: spec.description,
        icon: spec.icon,
        isDigital: false,
        configured: true,
      });
      continue;
    }
    if (map[spec.toggleKey] !== "1") continue;
    const hasSettingCreds =
      spec.requiredSettingKeys.length === 0 ||
      spec.requiredSettingKeys.every((k) => Boolean(map[k] && map[k].trim()));
    const hasEnvCreds =
      Boolean(spec.requiredEnvKeys?.length) &&
      spec.requiredEnvKeys!.every((ek) => Boolean(process.env[ek]?.trim()));
    out.push({
      id: spec.id,
      key: spec.toggleKey,
      label: spec.label,
      description: spec.description,
      icon: spec.icon,
      isDigital: true,
      configured: hasSettingCreds || hasEnvCreds,
    });
  }
  return out;
}

export async function getEnabledPaymentMethods(includeCash = true): Promise<string[]> {
  const gateways = await getApprovedPaymentGateways({ includeCash, includeWallet: true });
  return gateways.map((g) => g.id);
}

function normalizePaymentMethodKey(raw: string): string {
  const low = raw.trim().toLowerCase();
  if (low === "razorpay" || low === "razor_payment_method") return "razor";
  if (low === "phonepe" || low === "phonepay_payment_method") return "phonepay";
  if (low === "cinetpay" || low === "cinet_payment_method") return "cinet";
  if (low === "str_payment_method") return "stripe";
  if (low === "paystack_payment_method") return "paystack";
  if (low === "flutterwave_payment_method") return "flutterwave";
  if (low === "paypal_payment_method") return "paypal";
  if (low === "airtel_payment_method") return "airtel";
  if (low === "midtrans_payment_method") return "midtrans";
  if (low === "sadad_payment_method") return "sadad";
  return low;
}

export async function resolveActiveBookingPaymentGateway(
  requestedMethod?: string | null,
  opts?: {
    includeCash?: boolean;
    includeWallet?: boolean;
    requireConfigured?: boolean;
  }
): Promise<
  | { ok: true; gateway: ApprovedPaymentGateway; gateways: ApprovedPaymentGateway[] }
  | { ok: false; message: string; gateways: ApprovedPaymentGateway[] }
> {
  const approved = await getApprovedPaymentGateways({
    includeCash: opts?.includeCash ?? true,
    includeWallet: opts?.includeWallet ?? true,
  });
  const gateways = opts?.requireConfigured
    ? approved.filter((g) => !g.isDigital || g.configured)
    : approved;

  if (gateways.length === 0) {
    return {
      ok: false,
      message: "No active payment option is currently enabled by the administrator.",
      gateways,
    };
  }

  const raw = String(requestedMethod || "").trim();
  if (!raw) {
    return { ok: true, gateway: gateways[0], gateways };
  }

  const targetNorm = normalizePaymentMethodKey(raw);
  const matched = gateways.find(
    (g) =>
      normalizePaymentMethodKey(g.id) === targetNorm ||
      g.label.toLowerCase() === raw.toLowerCase() ||
      g.key.toLowerCase() === raw.toLowerCase()
  );

  if (!matched) {
    return {
      ok: false,
      message: `"${raw}" payment option is disabled by administrator. Active option(s): ${gateways
        .map((g) => g.label)
        .join(", ")}.`,
      gateways,
    };
  }

  return { ok: true, gateway: matched, gateways };
}

export function resolveRequestOrigin(request?: {
  headers?: Headers;
  nextUrl?: { origin?: string };
}): string {
  const fwdHost = request?.headers?.get("x-forwarded-host")?.split(",")[0]?.trim();
  const fwdProto = request?.headers?.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (fwdHost) {
    const isLocal = fwdHost.startsWith("localhost") || fwdHost.startsWith("127.0.0.1");
    return `${fwdProto || (isLocal ? "http" : "https")}://${fwdHost}`.replace(/\/+$/, "");
  }
  const host = request?.headers?.get("host")?.trim();
  if (host) {
    const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
    return `${fwdProto || (isLocal ? "http" : "https")}://${host}`.replace(/\/+$/, "");
  }
  if (request?.nextUrl?.origin && request.nextUrl.origin !== "null") {
    return request.nextUrl.origin.replace(/\/+$/, "");
  }
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function resolveGoogleOAuthOrigin(
  request?: { headers?: Headers; nextUrl?: { origin?: string } },
  settings?: Record<string, string>
): string {
  const customBase = String(settings?.google_redirect_base_url || "").trim().replace(/\/+$/, "");
  if (customBase && /^https?:\/\//i.test(customBase)) {
    return customBase;
  }

  let origin = resolveRequestOrigin(request);
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    const portPart = parsed.port ? `:${parsed.port}` : "";

    // Normalize 127.0.0.1 -> localhost for local Google OAuth callback compatibility
    if (host === "127.0.0.1") {
      return `${parsed.protocol}//localhost${portPart}`;
    }

    // Production domain canonicalization:
    // Google Cloud OAuth authorized redirect URI is registered on apex `https://medicsonline.ng`,
    // while Vercel redirects `medicsonline.ng` -> `https://www.medicsonline.ng` preserving query params.
    if (host === "www.medicsonline.ng" || host.endsWith(".vercel.app")) {
      return "https://medicsonline.ng";
    }
  } catch {
    // keep origin fallback
  }
  return origin;
}

function isLocalhostUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "0.0.0.0";
  } catch {
    return /localhost|127\.0\.0\.1/i.test(url);
  }
}

/**
 * Resolve the canonical clickable web origin for outbound emails.
 * Prefers a verified non-localhost request origin, then non-local env/DB URL,
 * and falls back to `https://medicsonline.ng` when running without a live domain request.
 */
export function resolveEmailBaseUrl(
  request?: { headers?: Headers; nextUrl?: { origin?: string } },
  settings?: Record<string, string>
): string {
  const candidates: string[] = [];

  if (request) {
    const reqOrigin = resolveRequestOrigin(request);
    if (reqOrigin) {
      try {
        const parsed = new URL(reqOrigin);
        const host = parsed.hostname.toLowerCase();
        if (host === "medicsonline.ng" || host === "www.medicsonline.ng" || host.endsWith(".vercel.app")) {
          candidates.push("https://medicsonline.ng");
        } else {
          candidates.push(reqOrigin.replace(/\/+$/, ""));
        }
      } catch {
        candidates.push(reqOrigin.replace(/\/+$/, ""));
      }
    }
  }

  const envAppUrl = String(process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
  if (envAppUrl && /^https?:\/\//i.test(envAppUrl) && !isLocalhostUrl(envAppUrl)) {
    candidates.push(envAppUrl);
  }

  const dbSiteUrl = String(settings?.site_url || settings?.app_url || settings?.website_url || "")
    .trim()
    .replace(/\/+$/, "");
  if (dbSiteUrl && /^https?:\/\//i.test(dbSiteUrl) && !isLocalhostUrl(dbSiteUrl)) {
    candidates.push(dbSiteUrl);
  }

  const vercelProd = String(process.env.VERCEL_PROJECT_PRODUCTION_URL || "").trim();
  if (vercelProd) {
    candidates.push(`https://${vercelProd.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`);
  }

  const nonLocal = candidates.find((u) => /^https?:\/\//i.test(u) && !isLocalhostUrl(u));
  if (nonLocal) return nonLocal;

  // Allow localhost origin ONLY when an HTTP request actually came from localhost
  if (candidates[0] && /^https?:\/\//i.test(candidates[0])) {
    return candidates[0];
  }

  return "https://medicsonline.ng";
}

function getOAuthStateSecret(): string {
  return (
    process.env.JWT_ADMIN_SECRET ||
    process.env.JWT_USER_SECRET ||
    "medicsonline-oauth-state-secret-key"
  );
}

export function signOAuthState(payload: Record<string, unknown>): string {
  const data = Buffer.from(
    JSON.stringify({ ...payload, iat: Date.now() }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getOAuthStateSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifyOAuthState(token: string | null | undefined): Record<string, unknown> | null {
  if (!token || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getOAuthStateSecret())
    .update(data)
    .digest("base64url");
  try {
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as Record<string, unknown>;
    const iat = Number(parsed.iat || 0);
    if (!iat || Date.now() - iat > 15 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function resolveGoogleOAuthConfig(
  settings: Record<string, string>,
  mode: "login" | "telemed"
): { clientId: string; clientSecret: string } {
  if (mode === "telemed") {
    return {
      clientId: (
        settings.google_clientid ||
        settings.google_client_id ||
        process.env.GOOGLE_CLIENT_ID ||
        ""
      ).trim(),
      clientSecret: (
        settings.google_secret_key ||
        settings.google_client_secret ||
        settings.google_secretkey ||
        process.env.GOOGLE_CLIENT_SECRET ||
        ""
      ).trim(),
    };
  }
  return {
    clientId: (
      settings.google_client_id ||
      settings.google_clientid ||
      process.env.GOOGLE_CLIENT_ID ||
      ""
    ).trim(),
    clientSecret: (
      settings.google_client_secret ||
      settings.google_secretkey ||
      settings.google_secret_key ||
      process.env.GOOGLE_CLIENT_SECRET ||
      ""
    ).trim(),
  };
}

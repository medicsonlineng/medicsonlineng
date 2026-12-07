import { connectDB } from "@/lib/db";
import { Setting, Currency, FrontendSetting, Plugin } from "@/models";

export const BRAND_NAME = "MedicsOnline";
export const DEFAULT_LOGOS = {
  logo: "/img/logo/logo.webp",
  mini_logo: "/img/logo/mini_logo.webp",
  dark_logo: "/img/logo/dark_logo.webp",
  dark_mini_logo: "/img/logo/dark_mini_logo.webp",
  favicon: "/img/logo/favicon.webp",
  dark_favicon: "/img/logo/dark_favicon.webp",
};

interface SettingsCacheEntry {
  map: Record<string, string>;
  expiresAt: number;
}

let settingsCache: SettingsCacheEntry | null = null;

export function clearSettingsCache(): void {
  settingsCache = null;
}

export const invalidateSettingsCache = clearSettingsCache;

export async function getSettingsMap(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && settingsCache && settingsCache.expiresAt > now) {
    return settingsCache.map;
  }

  await connectDB();
  const rows = await Setting.find({ deleted_at: null }).lean<Array<{ name: string; val: unknown }>>();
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
    helpline_number: "+234 800 633 4276",
    inquriy_email: "support@medicsonline.com",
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

  settingsCache = { map, expiresAt: now + 15_000 };
  return map;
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
  for (const [name, val] of Object.entries(pairs)) {
    if (!name) continue;
    await Setting.findOneAndUpdate(
      { name },
      {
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
      { upsert: true }
    );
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

export async function isPluginActive(slug: string): Promise<boolean> {
  await connectDB();
  const plugin = await Plugin.findOne({
    $or: [
      { plugin_name: new RegExp(`^${slug}$`, "i") },
      { name: new RegExp(`^${slug}$`, "i") },
    ],
    deleted_at: null,
  }).lean<{ status?: number }>();
  // Default pharma to active when seeded or if status === 1
  if (!plugin) return slug.toLowerCase() === "pharma";
  return Number(plugin.status) === 1;
}

export interface PrimaryCurrencyInfo {
  id: number;
  currency_name: string;
  currency_symbol: string;
  symbol?: string;
  currency_code: string;
  currency_position: string;
  no_of_decimal: number;
  thousand_separator: string;
  decimal_separator: string;
}

export async function getPrimaryCurrency(): Promise<PrimaryCurrencyInfo> {
  await connectDB();
  const cur = await Currency.findOne({ is_primary: 1, deleted_at: null }).lean<PrimaryCurrencyInfo>();
  if (cur) {
    const sym = cur.currency_symbol || "$";
    return {
      id: cur.id || 1,
      currency_name: cur.currency_name || "United States Dollar",
      currency_symbol: sym,
      symbol: sym,
      currency_code: cur.currency_code || "USD",
      currency_position: cur.currency_position || "left",
      no_of_decimal: Number(cur.no_of_decimal ?? 2),
      thousand_separator: cur.thousand_separator || ",",
      decimal_separator: cur.decimal_separator || ".",
    };
  }
  return {
    id: 1,
    currency_name: "United States Dollar",
    currency_symbol: "$",
    symbol: "$",
    currency_code: "USD",
    currency_position: "left",
    no_of_decimal: 2,
    thousand_separator: ",",
    decimal_separator: ".",
  };
}

export function formatCurrencyAmount(
  amount: number | string | null | undefined,
  currency: Pick<
    PrimaryCurrencyInfo,
    "currency_symbol" | "currency_position" | "no_of_decimal" | "thousand_separator" | "decimal_separator"
  >
): string {
  const num = Number(amount || 0);
  const decimals = Number(currency.no_of_decimal ?? 2);
  const fixed = num.toFixed(decimals);
  const [intPart, decPart] = fixed.split(".");
  const formattedInt = intPart.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    currency.thousand_separator || ","
  );
  const numberStr = decPart !== undefined
    ? `${formattedInt}${currency.decimal_separator || "."}${decPart}`
    : formattedInt;

  const sym = currency.currency_symbol || "$";
  switch (currency.currency_position) {
    case "right":
      return `${numberStr}${sym}`;
    case "left_with_space":
      return `${sym} ${numberStr}`;
    case "right_with_space":
      return `${numberStr} ${sym}`;
    default:
      return `${sym}${numberStr}`;
  }
}

export async function getFrontendSettingsMap(): Promise<Record<string, Record<string, unknown>>> {
  await connectDB();
  const rows = await FrontendSetting.find({}).lean<
    Array<{ key: string; type?: string; value?: string; status?: number }>
  >();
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
}

export async function getEnabledPaymentMethods(includeCash = true): Promise<string[]> {
  const map = await getSettingsMap();
  const list: Array<[string, string]> = [
    ["Stripe", "str_payment_method"],
    ["Paystack", "paystack_payment_method"],
    ["PayPal", "paypal_payment_method"],
    ["Flutterwave", "flutterwave_payment_method"],
    ["Airtel", "airtel_payment_method"],
    ["PhonePay", "phonepay_payment_method"],
    ["Midtrans", "midtrans_payment_method"],
    ["Cinet", "cinet_payment_method"],
    ["Sadad", "sadad_payment_method"],
    ["Razor", "razor_payment_method"],
  ];

  const enabled: string[] = includeCash ? ["cash", "Wallet"] : ["Wallet"];
  for (const [label, key] of list) {
    if (map[key] === "1") {
      enabled.push(label);
    }
  }
  return enabled;
}

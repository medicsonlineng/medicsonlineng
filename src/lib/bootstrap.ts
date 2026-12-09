import { connectDB } from "@/lib/db";
import { getSessionUser, type AuthSessionUser } from "@/lib/auth";
import { getSettingsMap, getPrimaryCurrency, isMultiVendor, isPluginActive } from "@/lib/settings";
import { type PrimaryCurrencyInfo } from "@/lib/currency";
import {
  DEFAULT_CUSTOMIZATION_CONFIG,
  parseCustomizationFromSettings,
  type ThemeCustomizationConfig,
} from "@/lib/theme-customization";
import { Notification, Wallet } from "@/models";

export interface InitialAppBootstrap {
  user: AuthSessionUser | null;
  walletBalance: number;
  unreadNotifications: number;
  currency: PrimaryCurrencyInfo;
  flags: {
    multiVendor: boolean;
    pharmaActive: boolean;
    bodyChartEnabled: boolean;
    soapEnabled: boolean;
    telemedEnabled: boolean;
    dummyCredentials: boolean;
  };
  branding: {
    app_name: string;
    logo: string;
    dark_logo: string;
    mini_logo: string;
    dark_mini_logo: string;
    favicon: string;
    helpline_number: string;
    inquriy_email: string;
    short_description: string;
  };
  customization: ThemeCustomizationConfig;
}

const USER_EXTRAS_TTL_MS = 25_000;
const userExtrasCache = new Map<string, { unreadNotifications: number; walletBalance: number; expiresAt: number }>();
const userExtrasInFlight = new Map<string, Promise<{ unreadNotifications: number; walletBalance: number }>>();

export function clearUserExtrasCache(userId?: number): void {
  if (typeof userId === "number") {
    for (const key of [`${userId}:1`, `${userId}:0`]) {
      userExtrasCache.delete(key);
      userExtrasInFlight.delete(key);
    }
  } else {
    userExtrasCache.clear();
    userExtrasInFlight.clear();
  }
}

export const clearUserBootstrapCache = clearUserExtrasCache;

export async function getCachedUserExtras(
  userId: number,
  isAdmin: boolean
): Promise<{ unreadNotifications: number; walletBalance: number }> {
  const key = `${userId}:${isAdmin ? 1 : 0}`;
  const now = Date.now();
  const hit = userExtrasCache.get(key);
  if (hit && hit.expiresAt > now) {
    return {
      unreadNotifications: hit.unreadNotifications,
      walletBalance: hit.walletBalance,
    };
  }
  const existing = userExtrasInFlight.get(key);
  if (existing) return existing;

  const p = (async () => {
    await connectDB();
    const [unread, wallet] = await Promise.all([
      Notification.countDocuments(isAdmin ? { read_at: null } : { notifiable_id: userId, read_at: null }),
      Wallet.findOne({ user_id: userId, deleted_at: null })
        .select("amount")
        .lean<{ amount?: number }>(),
    ]);
    const val = {
      unreadNotifications: unread,
      walletBalance: Number(wallet?.amount || 0),
    };
    userExtrasCache.set(key, { ...val, expiresAt: Date.now() + USER_EXTRAS_TTL_MS });
    return val;
  })().finally(() => {
    userExtrasInFlight.delete(key);
  });

  userExtrasInFlight.set(key, p);
  return p;
}

export async function getInitialAppBootstrap(): Promise<InitialAppBootstrap> {
  try {
    const [user, settings, currency, multiVendor, pharmaActive] = await Promise.all([
      getSessionUser(),
      getSettingsMap(),
      getPrimaryCurrency(),
      isMultiVendor(),
      isPluginActive("pharma"),
    ]);

    let unreadNotifications = 0;
    let walletBalance = 0;

    if (user) {
      const isAdmin = user.roles.includes("admin") || user.roles.includes("demo_admin");
      const extras = await getCachedUserExtras(user.id, isAdmin);
      unreadNotifications = extras.unreadNotifications;
      walletBalance = extras.walletBalance;
    }

    return {
      user,
      walletBalance,
      unreadNotifications,
      currency,
      flags: {
        multiVendor,
        pharmaActive,
        bodyChartEnabled: settings.is_body_chart === "1",
        soapEnabled: settings.view_patient_soap === "1",
        telemedEnabled: settings.is_telemed_setting === "1",
        dummyCredentials: settings.is_dummy_credentials === "1",
      },
      branding: {
        app_name: settings.app_name || "MedicsOnline",
        logo: settings.logo || "/img/logo/logo.webp",
        dark_logo: settings.dark_logo || "/img/logo/dark_logo.webp",
        mini_logo: settings.mini_logo || "/img/logo/mini_logo.webp",
        dark_mini_logo: settings.dark_mini_logo || "/img/logo/dark_mini_logo.webp",
        favicon: settings.favicon || "/img/logo/favicon.webp",
        helpline_number: settings.helpline_number || "+234 703 858 7375",
        inquriy_email: settings.inquriy_email || "support@medicsonline.ng",
        short_description: settings.short_description || "MedicsOnline: Simplifying online appointments.",
      },
      customization: parseCustomizationFromSettings(settings),
    };
  } catch {
    return {
      user: null,
      walletBalance: 0,
      unreadNotifications: 0,
      currency: {
        id: 1,
        currency_name: "Nigerian Naira",
        currency_symbol: "₦",
        symbol: "₦",
        currency_code: "NGN",
        currency_position: "left",
        no_of_decimal: 2,
        thousand_separator: ",",
        decimal_separator: ".",
      },
      flags: {
        multiVendor: true,
        pharmaActive: true,
        bodyChartEnabled: true,
        soapEnabled: true,
        telemedEnabled: true,
        dummyCredentials: true,
      },
      branding: {
        app_name: "MedicsOnline",
        logo: "/img/logo/logo.webp",
        dark_logo: "/img/logo/dark_logo.webp",
        mini_logo: "/img/logo/mini_logo.webp",
        dark_mini_logo: "/img/logo/dark_mini_logo.webp",
        favicon: "/img/logo/favicon.webp",
        helpline_number: "+234 703 858 7375",
        inquriy_email: "support@medicsonline.ng",
        short_description: "MedicsOnline: Simplifying online appointments.",
      },
      customization: DEFAULT_CUSTOMIZATION_CONFIG,
    };
  }
}

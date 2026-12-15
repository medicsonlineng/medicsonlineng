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
  misc: {
    google_analytics: string;
    default_language: string;
    default_time_zone: string;
    data_table_limit: string;
    date_formate: string;
    time_formate: string;
  };
}

const DEFAULT_BOOTSTRAP_FALLBACK: InitialAppBootstrap = {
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
  misc: {
    google_analytics: "",
    default_language: "en",
    default_time_zone: "Africa/Lagos",
    data_table_limit: "10",
    date_formate: "Y-m-d",
    time_formate: "g:i A",
  },
};

function buildBootstrapFromSettings(
  settings: Record<string, string>,
  currency: PrimaryCurrencyInfo,
  multiVendor: boolean,
  pharmaActive: boolean,
  user: AuthSessionUser | null = null,
  walletBalance = 0,
  unreadNotifications = 0
): InitialAppBootstrap {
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
    misc: {
      google_analytics: settings.google_analytics || "",
      default_language: settings.default_language || "en",
      default_time_zone: settings.default_time_zone || "Africa/Lagos",
      data_table_limit: settings.data_table_limit || "10",
      date_formate: settings.date_formate || "Y-m-d",
      time_formate: settings.time_formate || "g:i A",
    },
  };
}

/**
 * Cookie-free public bootstrap for RootLayout so public catalog/detail pages
 * can use ISR / Edge caching instead of forcing every route dynamic.
 */
export async function getInitialPublicBootstrap(): Promise<InitialAppBootstrap> {
  try {
    const [settings, currency, multiVendor, pharmaActive] = await Promise.all([
      getSettingsMap(),
      getPrimaryCurrency(),
      isMultiVendor(),
      isPluginActive("pharma"),
    ]);
    return buildBootstrapFromSettings(settings, currency, multiVendor, pharmaActive);
  } catch {
    return DEFAULT_BOOTSTRAP_FALLBACK;
  }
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
      await connectDB();
      const [unread, wallet] = await Promise.all([
        Notification.countDocuments({ notifiable_id: user.id, read_at: null }),
        Wallet.findOne({ user_id: user.id, deleted_at: null }).lean<{ amount?: number }>(),
      ]);
      unreadNotifications = unread;
      walletBalance = Number(wallet?.amount || 0);
    }

    return buildBootstrapFromSettings(
      settings,
      currency,
      multiVendor,
      pharmaActive,
      user,
      walletBalance,
      unreadNotifications
    );
  } catch {
    return DEFAULT_BOOTSTRAP_FALLBACK;
  }
}

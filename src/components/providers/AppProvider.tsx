"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import type { AuthSessionUser } from "@/lib/auth";
import type { PrimaryCurrencyInfo } from "@/lib/currency";
import type { InitialAppBootstrap } from "@/lib/bootstrap";
import {
  DEFAULT_CUSTOMIZATION_CONFIG,
  buildThemeCssText,
  type ThemeCustomizationConfig,
} from "@/lib/theme-customization";
import { translate, type LocaleCode, AVAILABLE_LOCALES } from "@/lib/i18n";
import { formatWithPhpDate, formatWithPhpTime } from "@/lib/date-format";
import { isChunkLoadError, recoverFromChunkError } from "@/lib/chunk-recovery";

export interface AppMiscSettings {
  google_analytics: string;
  default_language: string;
  default_time_zone: string;
  data_table_limit: string;
  date_formate: string;
  time_formate: string;
}

export interface AppBranding {
  app_name: string;
  logo: string;
  dark_logo: string;
  mini_logo: string;
  dark_mini_logo: string;
  favicon: string;
  helpline_number: string;
  inquriy_email: string;
  short_description: string;
}

export interface AppFlags {
  multiVendor: boolean;
  pharmaActive: boolean;
  bodyChartEnabled: boolean;
  soapEnabled: boolean;
  telemedEnabled: boolean;
  dummyCredentials: boolean;
}

export interface AppContextValue {
  user: AuthSessionUser | null;
  walletBalance: number;
  unreadNotifications: number;
  locale: LocaleCode;
  dir: "ltr" | "rtl";
  theme: "light" | "dark";
  currency: PrimaryCurrencyInfo;
  branding: AppBranding;
  flags: AppFlags;
  customization: ThemeCustomizationConfig;
  misc: AppMiscSettings;
  loading: boolean;
  refreshAuth: (fresh?: boolean) => Promise<void>;
  applyCustomization: (next: ThemeCustomizationConfig) => void;
  toggleTheme: () => void;
  setLocale: (loc: LocaleCode) => Promise<void>;
  t: (key: string, fallback?: string, replacements?: Record<string, string | number>) => string;
  formatCurrency: (amount: number | string | null | undefined) => string;
  formatDate: (input: Date | string | number | null | undefined) => string;
  formatTime: (input: Date | string | number | null | undefined) => string;
  hasPermission: (perm: string | string[]) => boolean;
  hasRole: (role: string | string[]) => boolean;
}

const DEFAULT_CURRENCY: PrimaryCurrencyInfo = {
  id: 1,
  currency_name: "Nigerian Naira",
  currency_symbol: "₦",
  symbol: "₦",
  currency_code: "NGN",
  currency_position: "left",
  no_of_decimal: 2,
  thousand_separator: ",",
  decimal_separator: ".",
};

const DEFAULT_BRANDING: AppBranding = {
  app_name: "MedicsOnline",
  logo: "/img/logo/logo.webp",
  dark_logo: "/img/logo/dark_logo.webp",
  mini_logo: "/img/logo/mini_logo.webp",
  dark_mini_logo: "/img/logo/dark_mini_logo.webp",
  favicon: "/img/logo/favicon.webp",
  helpline_number: "+234 703 858 7375",
  inquriy_email: "support@medicsonline.ng",
  short_description: "MedicsOnline: Simplifying online appointments.",
};

const DEFAULT_FLAGS: AppFlags = {
  multiVendor: true,
  pharmaActive: true,
  bodyChartEnabled: true,
  soapEnabled: true,
  telemedEnabled: true,
  dummyCredentials: true,
};

const DEFAULT_MISC: AppMiscSettings = {
  google_analytics: "",
  default_language: "en",
  default_time_zone: "Africa/Lagos",
  data_table_limit: "10",
  date_formate: "Y-m-d",
  time_formate: "g:i A",
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  children,
  initialLocale = "en",
  initialDir = "ltr",
  initialState,
}: {
  children: React.ReactNode;
  initialLocale?: LocaleCode;
  initialDir?: "ltr" | "rtl";
  initialState?: InitialAppBootstrap;
}) {
  const [user, setUser] = useState<AuthSessionUser | null>(initialState?.user ?? null);
  const [walletBalance, setWalletBalance] = useState<number>(initialState?.walletBalance ?? 0);
  const [unreadNotifications, setUnreadNotifications] = useState<number>(initialState?.unreadNotifications ?? 0);
  const [locale, setLocaleState] = useState<LocaleCode>(initialLocale);
  const [dir, setDir] = useState<"ltr" | "rtl">(initialDir);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [currency, setCurrency] = useState<PrimaryCurrencyInfo>(initialState?.currency ?? DEFAULT_CURRENCY);
  const [branding, setBranding] = useState<AppBranding>(initialState?.branding ?? DEFAULT_BRANDING);
  const [flags, setFlags] = useState<AppFlags>(initialState?.flags ?? DEFAULT_FLAGS);
  const [customization, setCustomization] = useState<ThemeCustomizationConfig>(
    initialState?.customization ?? DEFAULT_CUSTOMIZATION_CONFIG
  );
  const [misc, setMisc] = useState<AppMiscSettings>(initialState?.misc ?? DEFAULT_MISC);
  const [loading, setLoading] = useState<boolean>(!initialState);

  const applyCustomization = useCallback((next: ThemeCustomizationConfig) => {
    setCustomization(next);
    if (typeof document !== "undefined") {
      const themeColor = next.theme_color || "default";
      document.documentElement.setAttribute("data-bs-theme-color", themeColor);
      document.body.setAttribute("data-bs-theme-color", themeColor);
      document.body.classList.remove("card-default", "card-glass", "card-transparent");
      if (next.card_style) {
        document.body.classList.add(next.card_style);
      }
      let styleEl = document.getElementById("kivi-theme-customization") as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "kivi-theme-customization";
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = buildThemeCssText(next);
    }
  }, []);

  const refreshAuth = useCallback(async (fresh = false) => {
    try {
      const res = await fetch(fresh ? "/api/auth/me?fresh=1" : "/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user || null);
      setWalletBalance(Number(data.wallet_balance || 0));
      setUnreadNotifications(Number(data.unread_notifications || 0));
      if (data.locale) {
        setLocaleState(data.locale);
        const nextDir = AVAILABLE_LOCALES[data.locale as LocaleCode]?.dir || "ltr";
        setDir(nextDir);
        document.documentElement.setAttribute("dir", nextDir);
        document.documentElement.setAttribute("lang", data.locale);
      }
      if (data.currency) setCurrency(data.currency);
      if (data.branding) setBranding(data.branding);
      if (data.flags) setFlags(data.flags);
      if (data.customization) applyCustomization(data.customization);
      if (data.misc) setMisc(data.misc);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const saved = (localStorage.getItem("data-bs-theme") as "light" | "dark") || "light";
    setTheme(saved);
    document.documentElement.setAttribute("data-bs-theme", saved);
    document.documentElement.classList.toggle("dark", saved === "dark");
    document.body.setAttribute("data-bs-theme", saved);
    if (!initialState) {
      refreshAuth();
    } else if (initialState.customization) {
      applyCustomization(initialState.customization);
    }
  }, [refreshAuth, applyCustomization, initialState]);

  useEffect(() => {
    const onChunkFailure = (event: ErrorEvent | PromiseRejectionEvent | Event) => {
      if (isChunkLoadError(event)) {
        recoverFromChunkError(false);
      }
    };
    window.addEventListener("error", onChunkFailure, true);
    window.addEventListener("unhandledrejection", onChunkFailure);
    return () => {
      window.removeEventListener("error", onChunkFailure, true);
      window.removeEventListener("unhandledrejection", onChunkFailure);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const syncNotifications = () => {
      refreshAuth();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshAuth();
    };
    window.addEventListener("medics:notifications-updated", syncNotifications);
    window.addEventListener("focus", syncNotifications);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshAuth();
    }, 30_000);
    return () => {
      window.removeEventListener("medics:notifications-updated", syncNotifications);
      window.removeEventListener("focus", syncNotifications);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, [user, refreshAuth]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("data-bs-theme", next);
      document.documentElement.setAttribute("data-bs-theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      document.body.setAttribute("data-bs-theme", next);
      return next;
    });
  }, []);

  const setLocale = useCallback(async (loc: LocaleCode) => {
    await fetch(`/api/language/${loc}`, { method: "POST" });
    setLocaleState(loc);
    const nextDir = AVAILABLE_LOCALES[loc]?.dir || "ltr";
    setDir(nextDir);
    document.documentElement.setAttribute("dir", nextDir);
    document.documentElement.setAttribute("lang", loc);
    window.location.reload();
  }, []);

  const t = useCallback(
    (key: string, fallback?: string, replacements?: Record<string, string | number>) => {
      return translate(locale, key, replacements, fallback);
    },
    [locale]
  );

  const formatCurrency = useCallback(
    (amount: number | string | null | undefined) => {
      const num = Number(amount || 0);
      const dec = Number(currency.no_of_decimal ?? 2);
      const fixed = num.toFixed(dec);
      const [intP, decP] = fixed.split(".");
      const formattedInt = intP.replace(/\B(?=(\d{3})+(?!\d))/g, currency.thousand_separator || ",");
      const numberStr = decP !== undefined ? `${formattedInt}${currency.decimal_separator || "."}${decP}` : formattedInt;
      const sym = currency.currency_symbol || "₦";
      if (currency.currency_position === "right") return `${numberStr}${sym}`;
      if (currency.currency_position === "left_with_space") return `${sym} ${numberStr}`;
      if (currency.currency_position === "right_with_space") return `${numberStr} ${sym}`;
      return `${sym}${numberStr}`;
    },
    [currency]
  );

  const formatDate = useCallback(
    (input: Date | string | number | null | undefined) =>
      formatWithPhpDate(input, misc.date_formate || "Y-m-d", misc.default_time_zone || "Africa/Lagos"),
    [misc.date_formate, misc.default_time_zone]
  );

  const formatTime = useCallback(
    (input: Date | string | number | null | undefined) =>
      formatWithPhpTime(input, misc.time_formate || "g:i A", misc.default_time_zone || "Africa/Lagos"),
    [misc.time_formate, misc.default_time_zone]
  );

  const hasRole = useCallback(
    (role: string | string[]) => {
      if (!user) return false;
      const arr = Array.isArray(role) ? role : [role];
      return arr.some((r) => user.roles.includes(r) || user.user_type === r);
    },
    [user]
  );

  const hasPermission = useCallback(
    (perm: string | string[]) => {
      if (!user) return false;
      if (user.roles.includes("admin")) return true;
      const arr = Array.isArray(perm) ? perm : [perm];
      return arr.some((p) => user.permissions.includes(p));
    },
    [user]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        walletBalance,
        unreadNotifications,
        locale,
        dir,
        theme,
        currency,
        branding,
        flags,
        customization,
        misc,
        loading,
        refreshAuth,
        applyCustomization,
        toggleTheme,
        setLocale,
        t,
        formatCurrency,
        formatDate,
        formatTime,
        hasPermission,
        hasRole,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

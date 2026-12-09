import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSessionUser, LOCALE_COOKIE_NAME } from "@/lib/auth";
import { getSettingsMap, getPrimaryCurrency, isMultiVendor, isPluginActive } from "@/lib/settings";
import { normalizeLocale, isRtlLocale } from "@/lib/i18n";
import { parseCustomizationFromSettings } from "@/lib/theme-customization";
import { getCachedUserExtras } from "@/lib/bootstrap";

export async function GET() {
  try {
    const [user, settings, currency, multiVendor, pharmaActive, cookieStore] = await Promise.all([
      getSessionUser(),
      getSettingsMap(),
      getPrimaryCurrency(),
      isMultiVendor(),
      isPluginActive("pharma"),
      cookies(),
    ]);

    const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
    let unreadNotifications = 0;
    let walletBalance = 0;

    if (user) {
      const isAdmin = user.roles.includes("admin") || user.roles.includes("demo_admin");
      const extras = await getCachedUserExtras(user.id, isAdmin);
      unreadNotifications = extras.unreadNotifications;
      walletBalance = extras.walletBalance;
    }

    return NextResponse.json({
      status: true,
      user,
      wallet_balance: walletBalance,
      unread_notifications: unreadNotifications,
      locale,
      dir: isRtlLocale(locale) ? "rtl" : "ltr",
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
        short_description: settings.short_description || "",
      },
      customization: parseCustomizationFromSettings(settings),
    });
  } catch (err) {
    console.error("[Auth Me]", err);
    return NextResponse.json({ status: false, user: null }, { status: 500 });
  }
}

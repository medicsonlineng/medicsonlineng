import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSessionUser, LOCALE_COOKIE_NAME, SESSION_HINT_COOKIE_NAME } from "@/lib/auth";
import { getSettingsMap, getPrimaryCurrency, isMultiVendor, isPluginActive } from "@/lib/settings";
import { normalizeLocale, isRtlLocale } from "@/lib/i18n-shared";
import { parseCustomizationFromSettings } from "@/lib/theme-customization";
import { connectDB } from "@/lib/db";
import { Notification, Wallet } from "@/models";

export async function GET(request: NextRequest) {
  try {
    const fresh = request.nextUrl.searchParams.get("fresh") === "1";
    const [user, settings, currency, multiVendor, pharmaActive, cookieStore] = await Promise.all([
      getSessionUser(),
      getSettingsMap(fresh),
      getPrimaryCurrency(),
      isMultiVendor(),
      isPluginActive("pharma"),
      cookies(),
    ]);

    const locale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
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

    const response = NextResponse.json({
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
      misc: {
        google_analytics: settings.google_analytics || "",
        default_language: settings.default_language || "en",
        default_time_zone: settings.default_time_zone || "Africa/Lagos",
        data_table_limit: settings.data_table_limit || "10",
        date_formate: settings.date_formate || "Y-m-d",
        time_formate: settings.time_formate || "g:i A",
      },
    });
    if (user) {
      response.cookies.set(SESSION_HINT_COOKIE_NAME, "1", {
        httpOnly: false,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    } else {
      response.cookies.set(SESSION_HINT_COOKIE_NAME, "", {
        httpOnly: false,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
    }
    return response;
  } catch (err) {
    console.error("[Auth Me]", err);
    return NextResponse.json({ status: false, user: null }, { status: 500 });
  }
}

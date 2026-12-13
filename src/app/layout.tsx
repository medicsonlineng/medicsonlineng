import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Toaster } from "sonner";
import { AppProvider } from "@/components/providers/AppProvider";
import { LOCALE_COOKIE_NAME } from "@/lib/auth";
import { normalizeLocale, isRtlLocale } from "@/lib/i18n";
import { BRAND_NAME } from "@/lib/settings";
import { getInitialAppBootstrap } from "@/lib/bootstrap";
import { buildThemeCssText } from "@/lib/theme-customization";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: `${BRAND_NAME} — Complete Clinic Management System`,
    template: `%s | ${BRAND_NAME}`,
  },
  description:
    "MedicsOnline: Simplifying online appointments, clinical encounters, telemedicine, bed management, and pharmacy care.",
  icons: {
    icon: "/img/logo/favicon.webp",
    apple: "/img/logo/favicon.png",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [cookieStore, initialBootstrap] = await Promise.all([cookies(), getInitialAppBootstrap()]);
  const locale = normalizeLocale(
    cookieStore.get(LOCALE_COOKIE_NAME)?.value || initialBootstrap.misc.default_language
  );
  const dir = isRtlLocale(locale) ? "rtl" : "ltr";
  const customThemeCss = buildThemeCssText(initialBootstrap.customization);
  const themeColorAttr = initialBootstrap.customization.theme_color || "default";
  const rawGaId = (initialBootstrap.misc.google_analytics || "").trim();
  const safeGaId = /^(G-[A-Z0-9]+|UA-\d+-\d+|GT-[A-Z0-9]+)$/i.test(rawGaId) ? rawGaId : "";

  return (
    <html
      lang={locale}
      dir={dir}
      data-bs-theme="light"
      data-bs-theme-color={themeColorAttr}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("data-bs-theme");if(t==="dark"||t==="light"){document.documentElement.setAttribute("data-bs-theme",t);document.documentElement.classList.toggle("dark",t==="dark");}}catch(e){}})();`,
          }}
        />
        <style id="kivi-theme-customization" dangerouslySetInnerHTML={{ __html: customThemeCss }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter+Tight:ital,wght@0,100..900;1,100..900&family=Jaldi:wght@400;700&family=Kalam:wght@300;400;700&display=swap"
          rel="stylesheet"
        />
        <link rel="stylesheet" href="/iconly/css/style.css" />
        <link rel="stylesheet" href="/phosphor-icons/style.css" />
        <link rel="stylesheet" href="/phosphor-icons/fill/style.css" />
        <link rel="stylesheet" href="/css/icon.min.css" />
        {dir === "rtl" && <link rel="stylesheet" href="/css/rtl.css" />}
        {safeGaId && (
          <>
            <script async src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(safeGaId)}`} />
            <script
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${safeGaId}');`,
              }}
            />
          </>
        )}
      </head>
      <body>
        <AppProvider initialLocale={locale} initialDir={dir} initialState={initialBootstrap}>
          {children}
          <Toaster position="bottom-right" richColors closeButton />
        </AppProvider>
      </body>
    </html>
  );
}

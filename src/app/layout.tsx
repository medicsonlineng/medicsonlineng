import type { Metadata, Viewport } from "next";
import { Inter_Tight, Jaldi, Kalam } from "next/font/google";
import { Toaster } from "sonner";
import { AppProvider } from "@/components/providers/AppProvider";
import { getClientMessages, isRtlLocale, normalizeLocale } from "@/lib/i18n";
import { BRAND_NAME } from "@/lib/settings";
import { getInitialPublicBootstrap } from "@/lib/bootstrap";
import { buildThemeCssText } from "@/lib/theme-customization";
import "./globals.css";

const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-inter-tight",
  display: "swap",
});

const jaldi = Jaldi({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-jaldi",
  display: "swap",
});

const kalam = Kalam({
  subsets: ["latin"],
  weight: ["300", "400", "700"],
  variable: "--font-kalam",
  display: "swap",
});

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
  const initialBootstrap = await getInitialPublicBootstrap();
  const locale = normalizeLocale(initialBootstrap.misc.default_language);
  const dir = isRtlLocale(locale) ? "rtl" : "ltr";
  const initialMessages = await getClientMessages(locale);
  const customThemeCss = buildThemeCssText(initialBootstrap.customization);
  const themeColorAttr = initialBootstrap.customization.theme_color || "default";
  const rawGaId = (initialBootstrap.misc.google_analytics || "").trim();
  const safeGaId = /^(G-[A-Z0-9]+|UA-\d+-\d+|GT-[A-Z0-9]+)$/i.test(rawGaId) ? rawGaId : "";

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${interTight.variable} ${jaldi.variable} ${kalam.variable}`}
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
        <link rel="stylesheet" href="/phosphor-icons/style.css" />
        <link rel="stylesheet" href="/phosphor-icons/fill/style.css" />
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
        <AppProvider
          initialLocale={locale}
          initialDir={dir}
          initialState={initialBootstrap}
          initialMessages={initialMessages}
        >
          {children}
          <Toaster position="bottom-right" richColors closeButton />
        </AppProvider>
      </body>
    </html>
  );
}

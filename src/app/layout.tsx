import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Montserrat, Outfit, Inter, Karla, Josefin_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { getTranslator } from "@/lib/i18n";
import { getBasicSettings, getSetupSeo } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { I18nProvider } from "@/components/shared/I18nContext";
import NavigationProgress from "@/components/shared/NavigationProgress";

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap",
});

const outfit = Outfit({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-outfit",
  display: "swap",
  preload: false,
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const karla = Karla({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-karla",
  display: "swap",
  preload: false,
});

const josefin = Josefin_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-josefin",
  display: "swap",
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const [settings, seo, { t }] = await Promise.all([
    getBasicSettings(),
    getSetupSeo(),
    getTranslator(),
  ]);
  const fav = getPublicAssetUrl(settings.site_fav, "image-assets");
  const title: string =
    (seo?.title && String(seo.title).trim()) ||
    `${t(settings.site_name)} - ${t(settings.site_title)}`;
  const description: string =
    (seo?.desc && String(seo.desc).trim()) || t(settings.site_title);
  const keywords =
    Array.isArray(seo?.tags) && seo.tags.length > 0
      ? seo.tags.map((tag) => String(tag))
      : undefined;
  return {
    title,
    description,
    ...(keywords ? { keywords } : {}),
    icons: { icon: fav },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { locale, clientMessages } = await getTranslator();
  const fontClasses = `${montserrat.variable} ${outfit.variable} ${inter.variable} ${karla.variable} ${josefin.variable}`;
  const r2Origin = process.env.R2_PUBLIC_URL?.replace(/\/+$/, "");

  return (
    <html lang={locale.code} dir={locale.dir} className={fontClasses}>
      <head>
        {r2Origin ? <link rel="preconnect" href={r2Origin} crossOrigin="anonymous" /> : null}
      </head>
      <body className={locale.dir === "rtl" ? "rtl" : ""}>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <I18nProvider locale={locale.code} dir={locale.dir} messages={clientMessages}>
          {children}
        </I18nProvider>
        <Toaster position="top-right" richColors duration={5000} />
      </body>
    </html>
  );
}

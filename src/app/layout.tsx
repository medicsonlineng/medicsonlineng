import type { Metadata } from "next";
import { Montserrat, Inter, Karla, Josefin_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { getTranslator } from "@/lib/i18n";
import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { I18nProvider } from "@/components/shared/I18nContext";

export const dynamic = "force-dynamic";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const karla = Karla({
  subsets: ["latin"],
  weight: ["200", "300", "400", "500", "600", "700", "800"],
  variable: "--font-karla",
  display: "swap",
});

const josefin = Josefin_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-josefin",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const [settings, { t }] = await Promise.all([
    getBasicSettings(),
    getTranslator(),
  ]);
  const fav = getPublicAssetUrl(settings.site_fav, "image-assets");
  return {
    title: `${t(settings.site_name)} - ${t(settings.site_title)}`,
    description: t(settings.site_title),
    icons: { icon: fav },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { locale, clientMessages } = await getTranslator();
  const fontClasses = `${montserrat.variable} ${inter.variable} ${karla.variable} ${josefin.variable}`;

  return (
    <html lang={locale.code} dir={locale.dir} className={fontClasses}>
      <body className={locale.dir === "rtl" ? "rtl" : ""}>
        <I18nProvider locale={locale.code} dir={locale.dir} messages={clientMessages}>
          {children}
        </I18nProvider>
        <Toaster position="top-right" richColors duration={5000} />
      </body>
    </html>
  );
}

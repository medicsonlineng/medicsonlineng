import { cookies } from "next/headers";
import FrontendHeader from "@/components/frontend/Header";
import FrontendFooter from "@/components/frontend/Footer";
import {
  CookieBanner,
  ScrollToTop,
  TawkToWidget,
} from "@/components/frontend/FrontendWidgets";
import {
  getActiveLanguages,
  getBasicSettings,
  getMultipleSiteSections,
  getSetupPages,
  getTawkExtension,
  getUsefulLinks,
} from "@/lib/data/site-data";
import { getActiveLocale, resolveLangField } from "@/lib/i18n";
import { getSession } from "@/lib/auth/session";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { SiteSectionConst } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function PublicChromeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [
    settings,
    pages,
    languages,
    locale,
    sectionsMap,
    usefulLinks,
    tawk,
    userSession,
    hospitalSession,
    cookieStore,
  ] = await Promise.all([
    getBasicSettings(),
    getSetupPages(),
    getActiveLanguages(),
    getActiveLocale(),
    getMultipleSiteSections([
      SiteSectionConst.FOOTER_SECTION,
      SiteSectionConst.SITE_COOKIE,
    ]),
    getUsefulLinks(),
    getTawkExtension(),
    getSession("user"),
    getSession("hospital"),
    cookies(),
  ]);
  const footerSection = sectionsMap[SiteSectionConst.FOOTER_SECTION] || {};
  const cookieSection = sectionsMap[SiteSectionConst.SITE_COOKIE] || {};

  const logoUrl = getPublicAssetUrl(settings.site_logo, "image-assets");
  const dashboardHref = hospitalSession
    ? "/hospitals/dashboard"
    : userSession
    ? "/user/dashboard"
    : null;

  const footerContact = (footerSection?.contact || {}) as Record<string, unknown>;
  const footerDesc = resolveLangField(footerContact, "contact_desc", locale.code);
  const socialLinks = (footerContact?.social_links as Array<{ icon: string; link: string }>) || [];

  const formattedUsefulLinks = usefulLinks.map((l) => ({
    slug: l.slug,
    title: resolveLangField(l.title, "title", locale.code) || l.slug,
  }));

  const tawkShortcode = tawk?.shortcode as
    | { property_id?: { value?: string }; widget_id?: { value?: string } }
    | undefined;

  return (
    <div id="top">
      <FrontendHeader
        logoUrl={logoUrl}
        siteName={settings.site_name}
        pages={pages.map((p) => ({ slug: p.slug, title: p.title, url: p.url }))}
        languages={languages.map((l) => ({ code: l.code, name: l.name }))}
        activeLang={locale.code}
        dashboardHref={dashboardHref}
      />
      <main>{children}</main>
      <FrontendFooter
        logoUrl={logoUrl}
        siteName={settings.site_name}
        description={footerDesc}
        socialLinks={socialLinks}
        usefulLinks={formattedUsefulLinks}
      />
      <ScrollToTop />
      <CookieBanner
        enabled={Boolean(cookieSection?.status)}
        desc={String(cookieSection?.desc || "")}
        linkSlug={String(cookieSection?.link || "privacy-policy")}
        alreadyConsented={Boolean(cookieStore.get("dh_cookie_consent")?.value)}
      />
      <TawkToWidget
        propertyId={tawkShortcode?.property_id?.value}
        widgetId={tawkShortcode?.widget_id?.value}
      />
    </div>
  );
}

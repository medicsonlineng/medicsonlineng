import Link from "next/link";
import { getSiteSection } from "@/lib/data/site-data";
import { getActiveLocale, getTranslator, resolveLangField } from "@/lib/i18n";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { SiteSectionConst } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  const [locale, services, { t }] = await Promise.all([
    getActiveLocale(),
    getSiteSection(SiteSectionConst.SERVICES_SECTION),
    getTranslator(),
  ]);
  const lang = locale.code;
  const items = Object.values((services.items as Record<string, Record<string, unknown>>) || {});

  const quickActions = [
    { href: "/find-doctor", label: t("Find a Doctor"), icon: "las la-user-md" },
    { href: "/home-service", label: t("Book Home Service"), icon: "las la-ambulance" },
    { href: "/investigation", label: t("Investigations"), icon: "las la-vials" },
    { href: "/health-package", label: t("Health Packages"), icon: "las la-notes-medical" },
    { href: "/branch", label: t("Find Branches"), icon: "las la-hospital" },
  ];

  return (
    <section className="service-section ptb-80">
      <div className="container">
        <div className="row align-items-end justify-content-between mb-2">
          <div className="col-lg-8">
            <h4 className="title text--base pb-20">
              {resolveLangField(services, "title", lang) || t("Our Services")}
            </h4>
            <h2 className="title">
              {resolveLangField(services, "heading", lang) || t("Comprehensive Healthcare Services")}
            </h2>
            <p>{resolveLangField(services, "sub_heading", lang)}</p>
          </div>
          <div className="col-lg-12 mt-3">
            <div className="d-flex flex-wrap gap-2">
              {quickActions.map((act) => (
                <Link key={act.href} href={act.href} className="btn--base" style={{ padding: "8px 16px", fontSize: "13px" }}>
                  <i className={`${act.icon} me-1`} /> {act.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
        <div className="row pt-40 mb-30-none">
          {items.map((item, idx) => {
            const imgSrc = item.image
              ? getPublicAssetUrl(String(item.image), "site-section")
              : "/frontend/images/site-section/5e683f82-2f38-400c-9975-96c88cb1f1f9.webp";
            return (
              <div key={String(item.id || idx)} className="col-xxl-3 col-xl-4 col-lg-4 col-md-6 mb-30">
                <div className="service-area h-100">
                  <div className="service-icon">
                    <img src={imgSrc} alt="icon" />
                  </div>
                  <div className="service-type">
                    <h3 className="title">{resolveLangField(item, "title", lang)}</h3>
                    <p>{resolveLangField(item, "description", lang)}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

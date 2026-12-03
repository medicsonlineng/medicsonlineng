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

  return (
    <section className="service-section ptb-80">
      <div className="container">
        <div className="row">
          <div className="col-lg-8">
            <h4 className="title text--base pb-20">
              {resolveLangField(services, "title", lang) || t("Our Services")}
            </h4>
            <h2 className="title">
              {resolveLangField(services, "heading", lang) || t("Comprehensive Healthcare Services")}
            </h2>
            <p>{resolveLangField(services, "sub_heading", lang)}</p>
          </div>
        </div>
        <div className="row pt-40 mb-30-none">
          {items.map((item, idx) => {
            const imgSrc = item.image
              ? getPublicAssetUrl(String(item.image), "site-section")
              : "/frontend/images/site-section/5e683f82-2f38-400c-9975-96c88cb1f1f9.webp";
            return (
              <div key={String(item.id || idx)} className="col-xxl-3 col-xl-4 col-lg-4 col-md-6 mb-30">
                <div className="service-area">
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

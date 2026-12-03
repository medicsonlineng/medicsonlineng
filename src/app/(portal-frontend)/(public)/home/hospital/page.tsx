import Link from "next/link";
import { getMultipleSiteSections } from "@/lib/data/site-data";
import { getTranslator, resolveLangField } from "@/lib/i18n";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { SiteSectionConst } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function HospitalLandingPage() {
  const [{ locale, t }, sections] = await Promise.all([
    getTranslator(),
    getMultipleSiteSections([
      SiteSectionConst.VENDOR_BANNER_SECTION,
      SiteSectionConst.VENDOR_FEATURES_SECTION,
      SiteSectionConst.VENDOR_REQUIREMENTS_SECTION,
    ]),
  ]);
  const lang = locale.code;

  const banner = sections[SiteSectionConst.VENDOR_BANNER_SECTION] || {};
  const features = sections[SiteSectionConst.VENDOR_FEATURES_SECTION] || {};
  const featureItems = Object.values((features.items as Record<string, Record<string, unknown>>) || {});
  const half = Math.ceil(featureItems.length / 2);
  const part1 = featureItems.slice(0, half);
  const part2 = featureItems.slice(half);

  const reqs = sections[SiteSectionConst.VENDOR_REQUIREMENTS_SECTION] || {};
  const reqItems = Object.values((reqs.items as Record<string, Record<string, unknown>>) || {});

  const bgUrl = banner.image
    ? getPublicAssetUrl(String(banner.image), "site-section")
    : "/frontend/images/banner/vendor-banner.webp";

  return (
    <>
      <section
        className="vendor-banner bg-overlay-vendor bg_img vendor-bg"
        style={{ backgroundImage: `url(${bgUrl})` }}
      >
        <div className="container">
          <div className="row">
            <div className="col-xl-8 col-lg-10 col-md-12">
              <div className="vendor-banner-content">
                <div className="banner-title">
                  <h1 className="title">{resolveLangField(banner, "heading", lang)}</h1>
                </div>
                <div className="banner-subtitle">
                  <p>{resolveLangField(banner, "sub_heading", lang)}</p>
                </div>
                <div className="banner-btn">
                  <Link href="/hospitals/login" className="btn--base">
                    {resolveLangField(banner, "button", lang) || t("Hospital Login")}{" "}
                    <i className="las la-stethoscope" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="vendor-feature ptb-80">
        <div className="container">
          <div className="section-tag pb-30">
            <span>
              <i className="las la-heart" />{" "}
              {resolveLangField(features, "section_title", lang)}
            </span>
            <div className="row">
              <div className="col-xl-10 col-lg-12">
                <div className="section-title">
                  <h2 className="title">{resolveLangField(features, "heading", lang)}</h2>
                  <p>{resolveLangField(features, "description", lang)}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="row mb-20-none">
            <div className="col-lg-6 mb-20">
              {part1.map((item, idx) => {
                const details = Object.values(
                  (item.detailsItem as Record<string, Record<string, unknown>>) || {}
                );
                return (
                  <div key={String(item.id || idx)} className="feature-content">
                    <h3 className="heading text--base">
                      {idx + 1}. {resolveLangField(item, "title", lang)}
                    </h3>
                    <ul className="feature-listing">
                      {details.map((d, dIdx) => (
                        <li key={String(d.id || dIdx)}>
                          {resolveLangField(d, "details", lang)}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
            <div className="col-lg-6 mb-20">
              {part2.map((item, idx) => {
                const details = Object.values(
                  (item.detailsItem as Record<string, Record<string, unknown>>) || {}
                );
                return (
                  <div key={String(item.id || idx)} className="feature-content">
                    <h3 className="heading text--base">
                      {part1.length + idx + 1}. {resolveLangField(item, "title", lang)}
                    </h3>
                    <ul className="feature-listing">
                      {details.map((d, dIdx) => (
                        <li key={String(d.id || dIdx)}>
                          {resolveLangField(d, "details", lang)}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="hospital-requirements pb-80">
        <div className="container">
          <div className="section-tag pb-30">
            <span>
              <i className="las la-heart" /> {resolveLangField(reqs, "title", lang)}
            </span>
            <div className="row">
              <div className="col-xl-10 col-lg-12">
                <div className="section-title">
                  <h2 className="title">{resolveLangField(reqs, "heading", lang)}</h2>
                  <p>{resolveLangField(reqs, "sub_heading", lang)}</p>
                </div>
              </div>
            </div>
          </div>
          <div className="row mb-30-none justify-content-center">
            {reqItems.map((item, idx) => (
              <div key={String(item.id || idx)} className="col-xl-4 col-lg-6 col-sm-6 mb-30">
                <div className="required-content-area">
                  <div className="icon">
                    <i className={String(item.icon || "fas fa-hospital")} />
                  </div>
                  <div className="required-content">
                    <h3 className="title">{resolveLangField(item, "item_title", lang)}</h3>
                    <p>{resolveLangField(item, "item_description", lang)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

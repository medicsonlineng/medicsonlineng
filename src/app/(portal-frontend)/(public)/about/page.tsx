import { getMultipleSiteSections } from "@/lib/data/site-data";
import { getTranslator, resolveLangField } from "@/lib/i18n";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { SiteSectionConst } from "@/lib/constants";
import {
  FaqAccordion,
  TestimonialSlider,
} from "@/components/frontend/FrontendWidgets";

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const [{ locale, t }, sections] = await Promise.all([
    getTranslator(),
    getMultipleSiteSections([
      SiteSectionConst.ABOUT_US_SECTION,
      SiteSectionConst.FAQ_SECTION,
      SiteSectionConst.CLIENT_FEEDBACK_SECTION,
    ]),
  ]);
  const lang = locale.code;

  const about = sections[SiteSectionConst.ABOUT_US_SECTION] || {};
  const aboutItems = Object.values(
    (about.items as Record<string, Record<string, unknown>>) || {}
  );

  const faq = sections[SiteSectionConst.FAQ_SECTION] || {};
  const faqItems = Object.values(
    (faq.items as Record<string, Record<string, unknown>>) || {}
  )
    .filter((item) => item.status === undefined || Number(item.status) === 1)
    .map((item, idx) => ({
      id: String(item.id || idx),
      question: resolveLangField(item, "question", lang),
      answer: resolveLangField(item, "answer", lang),
    }));

  const feedback = sections[SiteSectionConst.CLIENT_FEEDBACK_SECTION] || {};
  const feedbackItems = Object.values(
    (feedback.items as Record<string, Record<string, unknown>>) || {}
  ).map((item, idx) => ({
    id: String(item.id || idx),
    name: resolveLangField(item, "name", lang) || String(item.name || ""),
    designation:
      resolveLangField(item, "designation", lang) || String(item.designation || ""),
    star: Number(item.star || 5),
    comment: resolveLangField(item, "comment", lang),
    imageUrl: getPublicAssetUrl(String(item.image || ""), "site-section"),
  }));

  const latestClients = feedbackItems.slice(-3);

  return (
    <>
      <section className="about-section pt-60">
        <div className="container">
          <div className="section-tag">
            <span>
              <i className="las la-heart" /> {resolveLangField(about, "title", lang)}
            </span>
          </div>
          <div className="row mb-30-none">
            <div className="col-lg-6 mb-30">
              <div className="about-content">
                <h2 className="title">{resolveLangField(about, "heading", lang)}</h2>
                <p className="sub-title">
                  {resolveLangField(about, "sub_heading", lang)}
                </p>
                <div className="about-website">
                  <ul className="about-list">
                    {aboutItems.map((item, idx) => (
                      <li key={String(item.id || idx)}>
                        <i className="las la-arrow-right" />{" "}
                        {resolveLangField(item, "title", lang)}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            <div className="col-lg-6 mb-30">
              <div className="about-img">
                <img
                  src={getPublicAssetUrl(String(about.image || ""), "site-section")}
                  alt="img"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="faq-section pb-80">
        <div className="container">
          <div className="section-header-title">
            <div className="section-tag">
              <span>
                <i className="las la-heart" /> {resolveLangField(faq, "title", lang)}
              </span>
            </div>
            <div className="faq-title pb-20">
              <h2 className="title">{resolveLangField(faq, "heading", lang)}</h2>
            </div>
          </div>
          <FaqAccordion items={faqItems} />
        </div>
      </section>

      <section className="testimonial-section pb-80">
        <div className="container">
          <div className="section-tag pb-20">
            <span>
              <i className="las la-heart" /> {resolveLangField(feedback, "title", lang)}
            </span>
          </div>
          <div className="row mb-40-none">
            <div className="col-lg-6 col-md-12 mb-40">
              <div className="customer-says">
                <h3 className="title">{resolveLangField(feedback, "heading", lang)}</h3>
                <p>{resolveLangField(feedback, "sub_heading", lang)}</p>
                <div className="client-img d-flex">
                  {latestClients.map((c) => (
                    <div key={c.id} className="img-1">
                      <img
                        src={c.imageUrl}
                        alt="client"
                        style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }}
                      />
                    </div>
                  ))}
                </div>
                <div className="comment pt-2">
                  <p>
                    <span className="text--base">{feedbackItems.length} </span> {t("Customer")}{" "}
                    {t("Reviews")}
                  </p>
                </div>
              </div>
            </div>
            <div className="col-lg-6 col-md-12 mb-40">
              <TestimonialSlider items={feedbackItems} />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

import Link from "next/link";
import QRCode from "qrcode";
import { getAppSettings, getMultipleSiteSections } from "@/lib/data/site-data";
import { getTranslator, resolveLangField } from "@/lib/i18n";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { SiteSectionConst } from "@/lib/constants";
import {
  OdometerCounter,
  PlanSlider,
} from "@/components/frontend/FrontendWidgets";

export const dynamic = "force-dynamic";

const DEFAULT_SEEDED_QR_IMAGES = new Set([
  "81085ca3-2dae-49ff-9e28-79c8f3279369.webp",
  "b787183e-c0f7-4f6a-9b07-16d2ae89ab6b.webp",
]);

const _qrDataUrlCache = new Map<string, string>();

async function getCachedQrDataUrl(url: string): Promise<string> {
  const cached = _qrDataUrlCache.get(url);
  if (cached) return cached;
  const dataUrl = await QRCode.toDataURL(url, {
    width: 240,
    margin: 1,
    color: { dark: "#111827", light: "#ffffff" },
  });
  if (_qrDataUrlCache.size > 50) _qrDataUrlCache.clear();
  _qrDataUrlCache.set(url, dataUrl);
  return dataUrl;
}

const DEFAULT_STORE_LINKS = new Set([
  "https://play.google.com",
  "https://apps.apple.com",
  "https://www.apple.com/app-store/",
]);

export default async function HomePage() {
  const [{ locale, t }, sections, appSettings] = await Promise.all([
    getTranslator(),
    getMultipleSiteSections([
      SiteSectionConst.BANNER_SECTION,
      SiteSectionConst.FEATURES_SECTION,
      SiteSectionConst.HOW_ITS_WORK_SECTION,
      SiteSectionConst.STATISTICS,
      SiteSectionConst.DOWNLOAD_APP_SECTION,
    ]),
    getAppSettings(),
  ]);
  const lang = locale.code;

  const banner = sections[SiteSectionConst.BANNER_SECTION] || {};
  const bannerItems = Object.values((banner.items as Record<string, Record<string, unknown>>) || {});
  const features = sections[SiteSectionConst.FEATURES_SECTION] || {};
  const featureItems = Object.values((features.items as Record<string, Record<string, unknown>>) || {});
  const howItWorks = sections[SiteSectionConst.HOW_ITS_WORK_SECTION] || {};
  const howItems = Object.values((howItWorks.items as Record<string, Record<string, unknown>>) || {});
  const half = Math.ceil(howItems.length / 2);
  const howPart1 = howItems.slice(0, half);
  const howPart2 = howItems.slice(half);
  const stats = sections[SiteSectionConst.STATISTICS] || {};
  const statItems = Object.values((stats.items as Record<string, Record<string, unknown>>) || {});
  const downloadApp = sections[SiteSectionConst.DOWNLOAD_APP_SECTION] || {};
  const showDownloadQr = downloadApp.show_qr === true;
  const rawDownloadItems = Object.values((downloadApp.items as Record<string, Record<string, unknown>>) || {});
  const downloadItems = await Promise.all(
    rawDownloadItems.map(async (item) => {
      const iconStr = String(item.icon || "fab fa-google-play").toLowerCase();
      const isAndroid = iconStr.includes("google-play") || iconStr.includes("android");
      const isIos = iconStr.includes("apple");
      let effectiveLink = String(item.link || "").trim();
      if (isAndroid && appSettings?.android_url && (!effectiveLink || DEFAULT_STORE_LINKS.has(effectiveLink))) {
        effectiveLink = String(appSettings.android_url).trim();
      }
      if (isIos && appSettings?.iso_url && (!effectiveLink || DEFAULT_STORE_LINKS.has(effectiveLink))) {
        effectiveLink = String(appSettings.iso_url).trim();
      }
      const rawImg = String(item.image || "").trim();
      const isDefaultSeededImg = !rawImg || DEFAULT_SEEDED_QR_IMAGES.has(rawImg.split("/").pop() || "");
      const shouldAutoQr =
        showDownloadQr &&
        (item.auto_qr === true ||
          !rawImg ||
          (item.auto_qr !== false &&
            Boolean(effectiveLink && effectiveLink.startsWith("http")) &&
            isDefaultSeededImg &&
            !DEFAULT_STORE_LINKS.has(effectiveLink)));

      let qrSrc = showDownloadQr ? getPublicAssetUrl(rawImg, "site-section") : "";
      if (shouldAutoQr && effectiveLink && effectiveLink.startsWith("http")) {
        try {
          qrSrc = await getCachedQrDataUrl(effectiveLink);
        } catch {
          qrSrc = getPublicAssetUrl(rawImg, "site-section");
        }
      }
      return {
        ...item,
        id: String(item.id || ""),
        icon: String(item.icon || "fab fa-google-play"),
        effectiveLink: effectiveLink || "#",
        qrSrc,
      } as Record<string, unknown> & {
        id: string;
        icon: string;
        effectiveLink: string;
        qrSrc: string;
      };
    })
  );

  const bannerBg = banner.image
    ? getPublicAssetUrl(String(banner.image), "site-section")
    : "/frontend/images/banner/banner-bg.webp";
  const bannerElementImg = banner.secondary_image
    ? getPublicAssetUrl(String(banner.secondary_image), "site-section")
    : "/frontend/images/banner/banner-element.webp";

  return (
    <>
      {/* 1. Hero Banner Section */}
      <div
        className="banner-section bg-overlay-banner bg_img"
        style={{ backgroundImage: `url(${bannerBg})` }}
      >
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-xl-8 col-lg-10">
              <div className="banner-content">
                <h1 className="title">
                  {resolveLangField(banner, "heading", lang)}
                </h1>
                <p>{resolveLangField(banner, "sub_heading", lang)}</p>
                <div className="banner-btn">
                  <Link href="/find-doctor" className="btn--base btn">
                    {resolveLangField(banner, "left_button", lang) || t("Find Doctor")}
                  </Link>
                  <Link href="/hospitals/login" className="btn--base btn">
                    {resolveLangField(banner, "right_button", lang) || t("Hospital Login")}{" "}
                    <i className="fab fa-telegram-plane" />
                  </Link>
                </div>
                <div className="banner-element">
                  <img src={bannerElementImg} alt="MedicsOnline" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Overlapping Banner Bottom Widgets */}
      <section className="banner-bottom-section">
        <div className="container">
          <div className="banner-bottom-area">
            <div className="row justify-content-center mb-20-none">
              {bannerItems.map((item, idx) => (
                <div key={String(item.id || idx)} className="col-lg-4 col-md-6 mb-20">
                  <div className="banner-bottom-wedget">
                    <div className="icon">
                      <img
                        src={getPublicAssetUrl(String(item.image || "location.gif"), "site-section")}
                        alt="icon"
                      />
                    </div>
                    <div className="wedget-deatils">
                      <h3 className="title">{resolveLangField(item, "title", lang)}</h3>
                      <p>{resolveLangField(item, "description", lang)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Quick-Access Service Slider */}
      <PlanSlider />

      {/* 3. Features Section */}
      <section className="feature-section pt-80">
        <div className="container">
          <div className="section-tag pb-20">
            <span>
              <i className="las la-heart" />{" "}
              {resolveLangField(features, "section_title", lang)}
            </span>
            <h2 className="title">{resolveLangField(features, "heading", lang)}</h2>
          </div>
          <div
            className="feature-section-area bg-overlay-base bg_img"
            style={{ backgroundImage: "url(/frontend/images/element/feature-bg.webp)" }}
          >
            <div className="feature-list mb-20-none">
              {featureItems.map((item, idx) => (
                <div key={String(item.id || idx)} className="feature-item mb-20">
                  <div className="feature-sirial">
                    <label>{resolveLangField(item, "title", lang)}</label>
                    <div className="sirial-number">{idx + 1}</div>
                  </div>
                  <div className="feature-details">
                    <div className="content">
                      <p>{resolveLangField(item, "details", lang)}</p>
                    </div>
                    <div className="icon">
                      <i className="las la-heart" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. How It Works Section */}
      <section className="how-work-section ptb-80">
        <div className="container">
          <div className="section-tag pb-20">
            <span>
              <i className="las la-heart" />{" "}
              {resolveLangField(howItWorks, "section_title", lang)}
            </span>
            <div className="row">
              <div className="col-xl-10 col-lg-12">
                <div className="section-title">
                  <h2 className="title">
                    {resolveLangField(howItWorks, "heading", lang)}
                  </h2>
                </div>
              </div>
            </div>
          </div>
          <div className="how-work-area">
            <div className="row mb-20-none">
              <div className="col-lg-6 mb-20">
                <div className="steps-content">
                  <div className="step-listing">
                    <div className="row mb-20-none">
                      {howPart1.map((item, idx) => (
                        <div key={String(item.id || idx)} className="col-lg-12 mb-20">
                          <div className="content">
                            <span>Step {idx + 1}</span>
                            <h4 className="title">{resolveLangField(item, "title", lang)}</h4>
                            <p>{resolveLangField(item, "description", lang)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="col-lg-6 mb-20">
                <div className="steps-content">
                  <div className="step-listing">
                    <div className="row mb-20-none">
                      {howPart2.map((item, idx) => (
                        <div key={String(item.id || idx)} className="col-lg-12 mb-20">
                          <div className="content">
                            <span>Step {idx + 1}</span>
                            <h4 className="title">{resolveLangField(item, "title", lang)}</h4>
                            <p>{resolveLangField(item, "description", lang)}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Statistics Section */}
      <div className="statistics-section ptb-80">
        <div className="container">
          <div className="section-tag pb-20">
            <span>
              <i className="las la-heart" /> {resolveLangField(stats, "title", lang)}
            </span>
            <div className="row">
              <div className="col-xl-10 col-lg-12">
                <div className="section-title">
                  <h2 className="title">{resolveLangField(stats, "heading", lang)}</h2>
                </div>
              </div>
            </div>
          </div>
          <div className="row justify-content-center pt-40 mb-20-none">
            {statItems.map((item, idx) => (
              <div key={String(item.id || idx)} className="col-lg-3 col-md-6 col-sm-6 mb-20">
                <div className="overview-details-area">
                  <div className="counter">
                    <OdometerCounter
                      rawValue={resolveLangField(item, "item_counter_value", lang) || "0"}
                    />
                  </div>
                  <div className="overview-details">
                    <h4 className="title">
                      {resolveLangField(item, "item_title", lang)}
                    </h4>
                    <p>{resolveLangField(item, "item_description", lang)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6. Download App Section */}
      <section className="app-section ptb-80">
        <div className="container">
          <div className="section-tag">
            <span>
              <i className="las la-heart" />{" "}
              {resolveLangField(downloadApp, "section_title", lang)}
            </span>
            <div className="row">
              <div className="col-xl-10 col-lg-12">
                <div className="section-title">
                  <h2 className="title">{resolveLangField(downloadApp, "heading", lang)}</h2>
                  <p>{resolveLangField(downloadApp, "sub_heading", lang)}</p>
                </div>
              </div>
            </div>
          </div>
          <div className="row">
            <div className="col-lg-5 pb-30">
              <div className="app-btn-wrapper">
                {downloadItems.map((item, idx) => (
                  <a
                    key={String(item.id || idx)}
                    href={item.effectiveLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="app-btn"
                    style={!showDownloadQr ? { justifyContent: "flex-start", gap: "10px" } : undefined}
                  >
                    <div className="app-icon">
                      <i className={String(item.icon || "fab fa-google-play")} />
                    </div>
                    <div className="content">
                      <span>{resolveLangField(item, "item_title", lang)}</span>
                      <h5 className="title">
                        {resolveLangField(item, "item_heading", lang)}
                      </h5>
                    </div>
                    {showDownloadQr && item.qrSrc && (
                      <>
                        <div className="icon">
                          <img src={item.qrSrc} alt="QR" />
                        </div>
                        <div className="app-qr">
                          <img src={item.qrSrc} alt="Scan QR" />
                        </div>
                      </>
                    )}
                  </a>
                ))}
              </div>
            </div>
            <div className="col-lg-7">
              <div className="app-img">
                <img
                  src={getPublicAssetUrl(
                    String(downloadApp.image || ""),
                    "site-section"
                  )}
                  alt="Download App"
                  loading="lazy"
                  decoding="async"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

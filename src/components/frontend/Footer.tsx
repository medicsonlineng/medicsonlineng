"use client";

import Link from "next/link";
import { useI18n } from "@/components/shared/I18nContext";

interface FooterProps {
  logoUrl: string;
  siteName: string;
  description: string;
  socialLinks: Array<{ icon: string; link: string }>;
  usefulLinks: Array<{ slug: string; title: string }>;
}

export default function FrontendFooter({
  logoUrl,
  siteName,
  description,
  socialLinks,
  usefulLinks,
}: FooterProps) {
  const { t } = useI18n();
  return (
    <footer
      className="footer-section bg-overlay-footer bg_img"
      style={{
        backgroundImage: "url(/frontend/images/element/footer-bg.webp)",
      }}
    >
      <div className="container">
        <div className="footer-area">
          <div className="row justify-content-center text-center">
            <div className="col-lg-8 col-md-10">
              <div className="footer-logo">
                <Link href="/">
                  <img src={logoUrl} alt={siteName} />
                </Link>
              </div>
              <div className="footer-social-icon">
                {socialLinks.map((item, idx) => (
                  <a
                    key={idx}
                    href={item.link || "#"}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <i className={item.icon} />
                  </a>
                ))}
              </div>
              <div className="footer-content">
                <p>{description}</p>
              </div>
            </div>
          </div>
          <div className="copyright-area">
            <div className="left-side">
              <div className="copyright-text">
                <p>
                  {t("Copyright")} &copy; {new Date().getFullYear()}, {t("All Rights Reserved.")}{" "}
                  <a>{siteName}</a>
                </p>
              </div>
            </div>
            <div className="right-side">
              <div className="page-link-item">
                {usefulLinks.map((item) => (
                  <li key={item.slug}>
                    <Link href={`/link/${item.slug}`}>{t(item.title)}</Link>
                  </li>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

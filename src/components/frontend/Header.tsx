"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/shared/I18nContext";

interface HeaderProps {
  logoUrl: string;
  siteName: string;
  pages: Array<{ slug: string; title: string; url: string }>;
  languages: Array<{ code: string; name: string }>;
  activeLang: string;
  dashboardHref: string | null;
}

export default function FrontendHeader({
  logoUrl,
  siteName,
  pages,
  languages,
  activeLang,
  dashboardHref,
}: HeaderProps) {
  const pathname = usePathname();
  const { t, locale, switchLanguage } = useI18n();
  const [fixed, setFixed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const selectedLang = locale || activeLang;

  useEffect(() => {
    const onScroll = () => setFixed(window.scrollY > 100);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <>
      {mobileOpen && (
        <div
          className="mobile-nav-backdrop d-xl-none"
          aria-hidden="true"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <header
        className={`header-section position-relative ${
          fixed ? "animated fadeInDown header-fixed" : ""
        }`}
        style={{ zIndex: mobileOpen ? 1050 : 1030 }}
      >
        <div className="header">
          <div className="header-bottom-area">
            <div className="container custom-container">
              <div className="header-menu-content">
                <nav className="navbar navbar-expand-xl p-0 position-relative">
                  <Link className="site-logo site-title" href="/">
                    <img src={logoUrl} alt={siteName} />
                  </Link>
                  <button
                    className="navbar-toggler ms-auto"
                    type="button"
                    aria-expanded={mobileOpen}
                    aria-label="Toggle navigation"
                    onClick={() => setMobileOpen((v) => !v)}
                  >
                    <span className={mobileOpen ? "fas fa-times" : "fas fa-bars"} />
                  </button>
                  <div
                    className={`collapse navbar-collapse ${mobileOpen ? "show" : ""}`}
                    id="navbarSupportedContent"
                  >
                    <ul className="navbar-nav main-menu ms-auto">
                      {pages.map((item) => {
                        const isActive =
                          item.url === "/"
                            ? pathname === "/"
                            : pathname === item.url || pathname.startsWith(`${item.url}/`);
                        return (
                          <li key={item.slug}>
                            <Link
                              href={item.url}
                              className={isActive ? "active" : ""}
                              onClick={() => setMobileOpen(false)}
                            >
                              {t(item.title)}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="language-select">
                      <select
                        className="form--control langSel nice-select"
                        name="lang_switcher"
                        value={selectedLang}
                        onChange={(e) => void switchLanguage(e.target.value)}
                      >
                        {languages.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {t(lang.name)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="header-action">
                      {dashboardHref ? (
                        <Link className="btn--base" href={dashboardHref} onClick={() => setMobileOpen(false)}>
                          {t("Dashboard")}
                        </Link>
                      ) : (
                        <Link href="/login" className="btn--base" onClick={() => setMobileOpen(false)}>
                          {t("Login Now")}
                        </Link>
                      )}
                    </div>
                  </div>
                </nav>
              </div>
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

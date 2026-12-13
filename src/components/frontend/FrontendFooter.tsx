import React from "react";
import Link from "next/link";
import type { EnrichedCategory, EnrichedService } from "@/lib/frontend-data";
import { BRAND_NAME, DEFAULT_LOGOS } from "@/lib/settings";

export function FrontendFooter({
  footerConfig,
  settings,
  pages,
  topServices,
  topCategories,
}: {
  footerConfig: Record<string, unknown>;
  settings: Record<string, string>;
  pages: Array<{ id: number; name: string; slug: string }>;
  topServices: EnrichedService[];
  topCategories: EnrichedCategory[];
}) {
  const shortDesc =
    settings.short_description ||
    "MedicsOnline: Simplifying online appointments. Find doctors, book slots, manage health conveniently.";
  const helpline = settings.helpline_number || "";
  const email = settings.inquriy_email || "support@medicsonline.ng";
  const year = new Date().getFullYear();

  const footerEnabled =
    Number(footerConfig._status ?? footerConfig.footer_setting ?? 1) === 1 &&
    Number(footerConfig.footer_setting ?? footerConfig._status ?? 1) === 1;

  return (
    <footer className="footer">
      {footerEnabled && (
        <div className="footer-top">
          <div className="container-fluid">
            <div className="row">
              <div className="col-xxl-4 col-xl-4 col-md-6">
                <div className="footer-inner">
                  <div className="footer-logo mb-4">
                    <Link className="navbar-brand text-primary" href="/">
                      <img src={settings.dark_logo || DEFAULT_LOGOS.dark_logo} height={40} alt={BRAND_NAME} loading="lazy" decoding="async" />
                    </Link>
                  </div>
                  <span className="footer-description font-size-14 body-text">{shortDesc}</span>

                  <div className="mt-4 pt-md-4">
                    {helpline && (
                      <div className="d-flex gap-4 footer-action-card">
                        <div className="footer-icon">
                          <i className="ph ph-phone-call" />
                        </div>
                        <div>
                          <p className="fw-medium font-size-14 footer-action-info mb-2">Helpline number</p>
                          <a href={`tel:${helpline}`} className="footer-action-link">
                            {helpline}
                          </a>
                        </div>
                      </div>
                    )}
                    {email && (
                      <div className="d-flex gap-4 footer-action-card mt-4 pt-2">
                        <div className="footer-icon">
                          <i className="ph ph-envelope-simple" />
                        </div>
                        <div>
                          <p className="fw-medium font-size-14 footer-action-info mb-2">Email us</p>
                          <a href={`mailto:${email}`} className="footer-action-link">
                            {email}
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {Number(footerConfig.enable_top_service ?? 1) === 1 && topServices.length > 0 && (
                <div className="col-xxl-3 col-xl-3 col-md-6 mt-md-0 mt-5">
                  <h4 className="footer-title">Top Services</h4>
                  <ul className="list-inline m-0 footer-menu">
                    {topServices.slice(0, 6).map((svc) => (
                      <li key={svc.id}>
                        <div className="d-flex gap-4 services-option">
                          <div className="services-option-image">
                            <Link href={`/service-details/${svc.id}`}>
                              <img
                                src={svc.file_url}
                                alt={svc.name}
                                loading="lazy"
                                decoding="async"
                                className="img-fluid object-fit-cover border-0"
                              />
                            </Link>
                          </div>
                          <div className="services-option-content">
                            <h6 className="service-title line-count-1 mt-0 mb-2">
                              <Link href={`/service-details/${svc.id}`}>{svc.name}</Link>
                            </h6>
                            <p className="font-size-12 text-white-50 mb-0">{svc.duration_min} Minutes</p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {Number(footerConfig.enable_quick_link ?? 1) === 1 && (
                <div className="col-xxl-3 col-xl-3 col-md-6 mt-xl-0 mt-5">
                  <h4 className="footer-title">Quick Links</h4>
                  <ul className="list-inline m-0 footer-menu column-count-2">
                    <li><Link href="/contact-us">Contact Us</Link></li>
                    <li><Link href="/faq">FAQ</Link></li>
                    <li><Link href="/blogs">Blogs</Link></li>
                    <li><Link href="/quick-booking">Quick Booking</Link></li>
                    {pages.map((p) => (
                      <li key={p.id}>
                        <Link href={`/page/${p.slug}`}>{p.name}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {Number(footerConfig.enable_top_category ?? 1) === 1 && topCategories.length > 0 && (
                <div className="col-xxl-2 col-xl-2 col-md-6 mt-xl-0 mt-5">
                  <h4 className="footer-title">Top Categories</h4>
                  <ul className="list-inline m-0 footer-menu">
                    {topCategories.slice(0, 6).map((cat) => (
                      <li key={cat.id}>
                        <Link href={`/services?category_id=${cat.id}`}>{cat.name}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="footer-bottom">
        <div className="container-fluid">
          <div className="row">
            <div className="col-sm-6">
              <div className="text-white font-size-14 d-flex align-items-center justify-content-center justify-content-sm-start">
                <span className="d-flex align-items-center gap-1">
                  © {year}{" "}
                  <Link href="/" className="text-primary fw-semibold">
                    {BRAND_NAME}
                  </Link>{" "}
                  <span>All Rights Reserved</span>
                </span>
              </div>
            </div>
            <div className="col-sm-6 text-center text-sm-end mt-2 mt-sm-0">
              <Link href="/admin/login" className="text-white-50 font-size-13 text-decoration-none">
                Staff / Clinic Admin Login
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

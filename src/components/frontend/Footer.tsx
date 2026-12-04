"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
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
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned) {
      toast.error(t("Please enter a valid email address."));
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/global", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "subscribe", email: cleaned }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Unable to subscribe right now."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Subscribed successfully."));
      setEmail("");
    } catch {
      toast.error(t("Network error. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };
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
              <form
                onSubmit={handleSubscribe}
                className="mt-4 mx-auto footer-subscribe-form"
                style={{ maxWidth: "460px" }}
              >
                <div
                  className="footer-subscribe-box d-flex align-items-center bg-white rounded-pill p-1 shadow-sm"
                  style={{ border: "1px solid rgba(255,255,255,0.22)" }}
                >
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t("Enter your email to subscribe...")}
                    className="form-control border-0 bg-transparent px-3 shadow-none"
                    style={{ fontSize: "14px", color: "#0f172a", minWidth: 0, flex: "1 1 auto" }}
                    disabled={submitting}
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn--base rounded-pill px-4 py-2 flex-shrink-0"
                    style={{ fontSize: "13px", whiteSpace: "nowrap" }}
                  >
                    {submitting ? t("Subscribing...") : t("Subscribe")}
                  </button>
                </div>
              </form>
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

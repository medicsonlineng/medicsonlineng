"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay, Navigation, Pagination } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";
import { useI18n } from "@/components/shared/I18nContext";

export function ScrollToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY >= 100);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <a
      href="#top"
      className={`scrollToTop ${visible ? "active" : ""}`}
      onClick={(e) => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    >
      <i className="las la-angle-up" />
      <small>top</small>
    </a>
  );
}

export function CookieBanner({
  enabled,
  desc,
  linkSlug,
  alreadyConsented,
}: {
  enabled: boolean;
  desc: string;
  linkSlug: string;
  alreadyConsented: boolean;
}) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!enabled || alreadyConsented) return;
    const timer = setTimeout(() => setShow(true), 2000);
    return () => clearTimeout(timer);
  }, [enabled, alreadyConsented]);

  if (!show) return null;

  const respond = async (type: "allow" | "decline") => {
    setShow(false);
    await fetch("/api/global", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set-cookie", type }),
    });
  };

  return (
    <div className="cookie-main-wrapper show">
      <div className="cookie-content">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
          <path d="M510.52 255.82c-69.97-.85-126.47-57.69-126.47-127.86-70.17 0-127-56.49-127.86-126.45-27.26-4.14-55.13.3-79.72 12.82l-69.13 35.22a132.221 132.221 0 0 0-57.79 57.81l-35.1 68.88a132.645 132.645 0 0 0-12.82 80.95l12.08 76.27a132.521 132.521 0 0 0 37.16 72.96l54.77 54.76a132.036 132.036 0 0 0 72.71 37.06l76.71 12.15c27.51 4.36 55.7-.11 80.53-12.76l69.13-35.21a132.273 132.273 0 0 0 57.79-57.81l35.1-68.88c12.56-24.64 17.01-52.58 12.91-79.91zM176 368c-17.67 0-32-14.33-32-32s14.33-32 32-32 32 14.33 32 32-14.33 32-32 32zm32-160c-17.67 0-32-14.33-32-32s14.33-32 32-32 32 14.33 32 32-14.33 32-32 32zm160 128c-17.67 0-32-14.33-32-32s14.33-32 32-32 32 14.33 32 32-14.33 32-32 32z" />
        </svg>
        <p className="text-white">
          {t(desc)}{" "}
          <Link href={`/link/${linkSlug}`} className="text-white" style={{ borderBottom: "1px dotted #fff" }}>
            {t("Privacy Policy")}
          </Link>
        </p>
      </div>
      <div className="cookie-btn-area">
        <button className="cookie-btn" type="button" onClick={() => respond("allow")}>
          {t("Allow")}
        </button>
        <button className="cookie-btn-cross" type="button" onClick={() => respond("decline")}>
          {t("Decline")}
        </button>
      </div>
    </div>
  );
}

export function TawkToWidget({
  propertyId,
  widgetId,
}: {
  propertyId?: string;
  widgetId?: string;
}) {
  if (!propertyId || !widgetId) return null;
  return (
    <Script
      id="tawk-to-widget"
      strategy="lazyOnload"
      src={`https://embed.tawk.to/${propertyId}/${widgetId}`}
    />
  );
}

const PLAN_ITEMS = [
  { href: "/find-doctor", icon: "fas fa-stethoscope", label: "Find Doctor" },
  { href: "/find-doctor", icon: "fas fa-user-nurse", label: "Doctor List" },
  { href: "/investigation", icon: "fab fa-searchengin", label: "Investigation" },
  { href: "/home-service", icon: "fas fa-clinic-medical", label: "Home Service" },
  { href: "/health-package", icon: "fas fa-briefcase-medical", label: "Health Package" },
  { href: "/branch", icon: "fas fa-code-branch", label: "Branches" },
];

export function PlanSlider() {
  const { t } = useI18n();
  return (
    <section className="project-plan pt-80">
      <div className="container">
        <div className="row text-center">
          <div className="plan-slider-wrapper">
            <div className="plan-slider">
              <Swiper
                modules={[Autoplay, Navigation]}
                spaceBetween={30}
                slidesPerView={5}
                loop
                speed={1000}
                autoplay={{ delay: 3000, disableOnInteraction: false }}
                navigation={{
                  prevEl: ".plan-slider-prev",
                  nextEl: ".plan-slider-next",
                }}
                breakpoints={{
                  0: { slidesPerView: 2 },
                  576: { slidesPerView: 3 },
                  768: { slidesPerView: 4 },
                  992: { slidesPerView: 5 },
                }}
              >
                {PLAN_ITEMS.map((item, idx) => (
                  <SwiperSlide key={idx}>
                    <Link href={item.href}>
                      <div className="plan-item">
                        <i className={item.icon} />
                      </div>
                      <p>{t(item.label)}</p>
                    </Link>
                  </SwiperSlide>
                ))}
              </Swiper>
              <div className="slider-prev slider-nav plan-slider-prev">
                <i className="las la-angle-left" />
              </div>
              <div className="slider-next slider-nav plan-slider-next">
                <i className="las la-angle-right" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function OdometerCounter({ rawValue }: { rawValue: string }) {
  const numMatch = rawValue.match(/[\d.]+/);
  const target = numMatch ? parseFloat(numMatch[0]) : 0;
  const suffix = rawValue.replace(/[\d.\s]+/g, "");
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !started.current) {
          started.current = true;
          const start = performance.now();
          const duration = 1200;
          const tick = (now: number) => {
            const p = Math.min((now - start) / duration, 1);
            setDisplay(Math.round(target * p));
            if (p < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [target]);

  return (
    <div ref={ref} className="odo-area d-flex justify-content-center align-items-baseline">
      <h5 className="odo-title odometer">{display}</h5>
      {suffix && <h3 className="title">{suffix}</h3>}
    </div>
  );
}

export function FaqAccordion({
  items,
}: {
  items: Array<{ id: string; question: string; answer: string }>;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const mid = Math.ceil(items.length / 2);
  const col1 = items.slice(0, mid);
  const col2 = items.slice(mid);

  const renderCol = (list: typeof items, wrapperClass: string) => (
    <div className="col-xl-6 col-lg-6 mb-20">
      <div className={wrapperClass}>
        {list.map((item) => {
          const isOpen = openId === item.id;
          return (
            <div key={item.id} className={`faq-item ${isOpen ? "active open" : ""}`}>
              <h3
                className="faq-title"
                onClick={() => setOpenId(isOpen ? null : item.id)}
              >
                <span className="title">{item.question}</span>
                <span className="right-icon" />
              </h3>
              <div
                className="faq-content"
                style={{ display: isOpen ? "block" : "none" }}
              >
                <p>{item.answer}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="row justify-content-center mb-20-none">
      {renderCol(col1, "faq-wrapper")}
      {renderCol(col2, "faq-wrapper pb-30")}
    </div>
  );
}

export function TestimonialSlider({
  items,
}: {
  items: Array<{
    id: string;
    name: string;
    designation: string;
    star: number;
    comment: string;
    imageUrl: string;
  }>;
}) {
  return (
    <div className="testimonial-slider-box">
      <div className="testimonial-slider">
        <Swiper
          modules={[Autoplay, Pagination]}
          slidesPerView={1}
          spaceBetween={30}
          speed={1000}
          loop={items.length > 1}
          autoplay={{ delay: 3000, disableOnInteraction: false }}
          pagination={{ el: ".testimonial-swiper-pagination", clickable: true }}
        >
          {items.map((item) => (
            <SwiperSlide key={item.id}>
              <div className="testimonial-wrapper">
                <div className="testimonial-ratings">
                  {Array.from({ length: Number(item.star) || 5 }).map((_, i) => (
                    <i key={i} className="fas fa-star" />
                  ))}
                </div>
                <p>{item.comment}</p>
                <div className="client-details d-flex align-items-center justify-content-between">
                  <div className="client-img">
                    <img
                      src={item.imageUrl}
                      alt="client"
                      style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }}
                    />
                  </div>
                  <div className="client-title text--base">
                    <h4 className="title text--base">{item.name}</h4>
                    <p>{item.designation}</p>
                  </div>
                </div>
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
      <div className="swiper-pagination testimonial-swiper-pagination" />
    </div>
  );
}

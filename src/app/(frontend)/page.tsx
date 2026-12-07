import React from "react";
import Link from "next/link";
import { getHomeLandingData } from "@/lib/frontend-data";
import { HomeBannerClient } from "@/components/frontend/HomeBannerClient";
import { CategoryCard, ClinicCard, DoctorCard, ServiceCard } from "@/components/frontend/Cards";
import { BRAND_NAME } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getHomeLandingData();
  const { sectionData, settings, currency, paymentMethods, categories, services, clinics, doctors, sliders, faqs, blogs, ratings } = data;

  const s1 = sectionData.section_1 || { section_1: 1 };
  const s2 = sectionData.section_2 || { section_2: 1, title: "Category", subtitle: "Discover Our Premier Specialties" };
  const s3 = sectionData.section_3 || { section_3: 1, title: "Services", subtitle: "Our Popular Service" };
  const s4 = sectionData.section_4 || { section_4: 1, title: "Effortlessly Elevate Your Health Experience with Our App", description: "From effortless booking to instant teleconsultations and digital prescriptions, manage your care from anywhere." };
  const s5 = sectionData.section_5 || { section_5: 1, title: "Clinics", subtitle: "Find Your Perfect Clinic" };
  const s6 = sectionData.section_6 || { section_6: 1, title: "Doctors", subtitle: "Our Popular Doctors" };
  const s7 = sectionData.section_7 || { section_7: 1, title: "FAQ", subtitle: "Frequently Asked Questions" };
  const s8 = sectionData.section_8 || { section_8: 1 };
  const s9 = sectionData.section_9 || { section_9: 1, title: "Blog", subtitle: "Daily Tips to Remember" };

  return (
    <div>
      {/* Section 1: Main Banner + Sliders + Quick Booking */}
      {Number(s1.section_1 ?? 1) === 1 && (
        <div id="banner-section" className="banner-section">
          <HomeBannerClient
            sliders={sliders}
            section1={s1}
            services={services}
            clinics={clinics}
            paymentMethods={paymentMethods}
          />
        </div>
      )}

      {/* Section 2: Categories */}
      {Number(s2.section_2 ?? 1) === 1 && categories.length > 0 && (
        <section className="category-section section-spacing">
          <div className="container">
            <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
              <div>
                <span className="text-primary fw-semibold text-uppercase font-size-14">
                  {String(s2.title || "Category")}
                </span>
                <h3 className="mb-0 mt-1 fw-semibold">
                  {String(s2.subtitle || "Discover Our Premier Specialties")}
                </h3>
              </div>
              <Link href="/categories" className="btn btn-primary-subtle">
                View All
              </Link>
            </div>
            <div className="row row-cols-2 row-cols-md-3 row-cols-lg-5 g-4">
              {categories.slice(0, 5).map((cat) => (
                <div key={cat.id} className="col">
                  <CategoryCard category={cat} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 3: Popular Services */}
      {Number(s3.section_3 ?? 1) === 1 && services.length > 0 && (
        <section className="service-section section-spacing section-bg">
          <div className="container">
            <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
              <div>
                <span className="text-primary fw-semibold text-uppercase font-size-14">
                  {String(s3.title || "Services")}
                </span>
                <h3 className="mb-0 mt-1 fw-semibold">
                  {String(s3.subtitle || "Our Popular Services")}
                </h3>
              </div>
              <Link href="/services" className="btn btn-primary-subtle">
                View All
              </Link>
            </div>
            <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
              {services.slice(0, 8).map((svc) => (
                <div key={svc.id} className="col">
                  <ServiceCard service={svc} currency={currency} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 4: Mobile App Showcase */}
      {Number(s4.section_4 ?? 1) === 1 && (
        <section className="section-spacing">
          <div className="container">
            <div className="rounded p-5 text-white" style={{ background: "linear-gradient(135deg, #5670CC 0%, #3d54a8 100%)" }}>
              <div className="row align-items-center g-4">
                <div className="col-lg-7">
                  <span className="badge bg-white text-primary mb-3 px-3 py-2">
                    {BRAND_NAME} Mobile Apps
                  </span>
                  <h2 className="text-white fw-bold mb-3">
                    {String(s4.title || "Effortlessly Elevate Your Health Experience with Our App")}
                  </h2>
                  <p className="text-white-50 mb-4">
                    {String(
                      s4.description ||
                        "From effortless booking to video consultations, digital prescriptions, and encounter records — carry your healthcare companion everywhere."
                    )}
                  </p>
                  <div className="d-flex flex-wrap gap-3">
                    {settings.patient_app_play_store && (
                      <a
                        href={settings.patient_app_play_store}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-light fw-semibold px-4"
                      >
                        <i className="ph ph-google-play-logo me-2" /> Google Play
                      </a>
                    )}
                    {settings.patient_app_app_store && (
                      <a
                        href={settings.patient_app_app_store}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary fw-semibold px-4"
                      >
                        <i className="ph ph-apple-logo me-2" /> App Store
                      </a>
                    )}
                    <Link href="/quick-booking" className="btn btn-outline-light fw-semibold px-4">
                      <i className="ph ph-calendar-check me-2" /> Quick Booking Widget
                    </Link>
                  </div>
                </div>
                <div className="col-lg-5 text-center">
                  <img
                    src="/img/frontend/doctor-service-img.jpeg"
                    alt="MedicsOnline App"
                    className="img-fluid rounded shadow-lg"
                    style={{ maxHeight: 300, objectFit: "cover" }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Section 5: Featured Clinics */}
      {Number(s5.section_5 ?? 1) === 1 && clinics.length > 0 && (
        <section className="client-section section-spacing section-bg">
          <div className="container">
            <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
              <div>
                <span className="text-primary fw-semibold text-uppercase font-size-14">
                  {String(s5.title || "Clinics")}
                </span>
                <h3 className="mb-0 mt-1 fw-semibold">
                  {String(s5.subtitle || "Find Your Perfect Clinic")}
                </h3>
              </div>
              <Link href="/clinics" className="btn btn-primary-subtle">
                View All
              </Link>
            </div>
            <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
              {clinics.slice(0, 6).map((clinic) => (
                <div key={clinic.id} className="col">
                  <ClinicCard clinic={clinic} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 6: Popular Doctors */}
      {Number(s6.section_6 ?? 1) === 1 && doctors.length > 0 && (
        <section className="doctor-section section-spacing">
          <div className="container">
            <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
              <div>
                <span className="text-primary fw-semibold text-uppercase font-size-14">
                  {String(s6.title || "Doctors")}
                </span>
                <h3 className="mb-0 mt-1 fw-semibold">
                  {String(s6.subtitle || "Our Popular Doctors")}
                </h3>
              </div>
              <Link href="/doctors" className="btn btn-primary-subtle">
                View All
              </Link>
            </div>
            <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
              {doctors.slice(0, 4).map((doc) => (
                <div key={doc.id} className="col">
                  <DoctorCard doctor={doc} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 7: FAQ Accordion */}
      {Number(s7.section_7 ?? 1) === 1 && faqs.length > 0 && (
        <section className="faq-section section-spacing section-bg">
          <div className="container">
            <div className="row g-4 align-items-start">
              <div className="col-lg-5">
                <span className="text-primary fw-semibold text-uppercase font-size-14">
                  {String(s7.title || "FAQ")}
                </span>
                <h3 className="mt-1 mb-3 fw-semibold">
                  {String(s7.subtitle || "Frequently Asked Questions")}
                </h3>
                <p className="text-body mb-4">
                  {String(
                    s7.description ||
                      `Ask anything related to ${BRAND_NAME} appointments, clinics, and telemedicine care.`
                  )}
                </p>
                <Link href="/faq" className="btn btn-primary">
                  View All FAQs
                </Link>
              </div>
              <div className="col-lg-7">
                <div className="d-flex flex-column gap-3">
                  {faqs.slice(0, 5).map((f) => (
                    <details key={f.id} className="bg-body rounded p-3 shadow-sm">
                      <summary className="fw-semibold cursor-pointer d-flex justify-content-between align-items-center">
                        <span>{f.question}</span>
                        <i className="ph ph-caret-down text-primary" />
                      </summary>
                      <p className="text-body font-size-14 mt-3 mb-0">{f.answer}</p>
                    </details>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Section 8: Patient Testimonials */}
      {Number(s8.section_8 ?? 1) === 1 && ratings.length > 0 && (
        <section className="testimonial-section section-spacing">
          <div className="container">
            <div className="d-flex justify-content-between align-items-end mb-4">
              <div>
                <span className="text-primary fw-semibold text-uppercase font-size-14">Testimonials</span>
                <h3 className="mb-0 mt-1 fw-semibold">What Our Patients Say</h3>
              </div>
              <Link href="/reviews" className="btn btn-primary-subtle">
                All Reviews
              </Link>
            </div>
            <div className="row row-cols-1 row-cols-md-3 g-4">
              {ratings.slice(0, 3).map((r) => (
                <div key={r.id} className="col">
                  <div className="section-bg rounded p-4 h-100">
                    <div className="mb-2">
                      {[1, 2, 3, 4, 5].map((st) => (
                        <i
                          key={st}
                          className={`${st <= r.rating ? "ph-fill" : "ph"} ph-star text-warning me-1`}
                        />
                      ))}
                    </div>
                    {r.title && <h6 className="fw-semibold">{r.title}</h6>}
                    <p className="font-size-14 text-body mb-3">&ldquo;{r.review_msg}&rdquo;</p>
                    <div className="fw-semibold font-size-14 text-primary">— {r.user_name}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 9: Blogs */}
      {Number(s9.section_9 ?? 1) === 1 && blogs.length > 0 && (
        <section className="blog-section section-spacing section-bg">
          <div className="container">
            <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
              <div>
                <span className="text-primary fw-semibold text-uppercase font-size-14">
                  {String(s9.title || "Blog")}
                </span>
                <h3 className="mb-0 mt-1 fw-semibold">
                  {String(s9.subtitle || "Daily Tips to Remember")}
                </h3>
              </div>
              <Link href="/blogs" className="btn btn-primary-subtle">
                View All
              </Link>
            </div>
            <div className="row row-cols-1 row-cols-md-3 g-4">
              {blogs.slice(0, 3).map((blog) => (
                <div key={blog.id} className="col">
                  <div className="blog-card bg-body rounded overflow-hidden h-100 d-flex flex-column shadow-sm">
                    <Link href={`/blog-details/${blog.id}`}>
                      <img
                        src={blog.image}
                        alt={blog.title}
                        className="w-100"
                        style={{ height: 200, objectFit: "cover" }}
                      />
                    </Link>
                    <div className="p-4 flex-grow-1 d-flex flex-column">
                      <div className="font-size-12 text-muted mb-2">
                        <i className="ph ph-user me-1" /> {blog.author_name} ·{" "}
                        <i className="ph ph-eye me-1" /> {blog.total_views} views
                      </div>
                      <h6 className="fw-semibold line-count-2 mb-3">
                        <Link href={`/blog-details/${blog.id}`}>{blog.title}</Link>
                      </h6>
                      <Link href={`/blog-details/${blog.id}`} className="text-secondary fw-semibold mt-auto font-size-14">
                        Read More <i className="ph ph-arrow-right align-middle" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

import React from "react";
import Link from "next/link";
import { getHomeLandingData } from "@/lib/frontend-data";
import { HomeBannerClient } from "@/components/frontend/HomeBannerClient";
import { CategoryCard, ClinicCard, DoctorCard, ServiceCard } from "@/components/frontend/Cards";
import { FaqAccordionClient } from "@/components/frontend/FaqAccordionClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getHomeLandingData();
  const { sectionData, settings, currency, paymentMethods, categories, services, clinics, doctors, sliders, faqs, blogs, ratings } = data;

  const s1 = sectionData.section_1 || { section_1: 1 };
  const s2 = sectionData.section_2 || { section_2: 1, title: "Category", subtitle: "Discover Our Premier Specialties" };
  const s3 = sectionData.section_3 || { section_3: 1, title: "Services", subtitle: "Our Popular Service" };
  const s4 = sectionData.section_4 || {
    section_4: 1,
    title: "Effortlessly Elevate Your Health Experience with Our App",
    description:
      "From effortless hospital booking across Nigeria to instant video consultations, digital prescriptions, and encounter records — manage your healthcare from anywhere.",
  };
  const s5 = sectionData.section_5 || { section_5: 1, title: "Clinics", subtitle: "Find Your Perfect Hospital & Clinic" };
  const s6 = sectionData.section_6 || { section_6: 1, title: "Doctors", subtitle: "Our Popular Doctors" };
  const s7 = sectionData.section_7 || {
    section_7: 1,
    title: "FAQ",
    subtitle: "Frequently Asked Questions",
    description: "Everything you need to know about booking hospitals, doctors, telemed visits, and Naira payments on MedicsOnline.",
  };
  const s8 = sectionData.section_8 || { section_8: 1 };
  const s9 = sectionData.section_9 || { section_9: 1, title: "Blog", subtitle: "Daily Tips to Remember" };

  const playStoreUrl = settings.patient_app_play_store || settings.customer_app_play_store || "/quick-booking";
  const appStoreUrl = settings.patient_app_app_store || settings.customer_app_app_store || "/quick-booking";

  return (
    <div>
      {/* Section 1: Main Banner + Sliders + Quick Booking (Exact banner.blade.php) */}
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

      {/* Section 2: Categories (Exact category_section.blade.php) */}
      {Number(s2.section_2 ?? 1) === 1 && categories.length > 0 && (
        <div className="category-section">
          <div className="section-spacing">
            <div className="container">
              <div className="section-title d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
                <div className="title-info">
                  <span className="sub-title">{String(s2.title || "Category")}</span>
                  <h5 className="m-0 title">{String(s2.subtitle || "Discover Our Premier Specialties")}</h5>
                </div>
                <div>
                  <Link href="/categories" className="btn btn-secondary">
                    View All
                  </Link>
                </div>
              </div>
              <div className="row row-cols-2 row-cols-md-3 row-cols-lg-5 g-3 g-md-4">
                {categories.slice(0, 5).map((cat) => (
                  <div key={cat.id} className="col">
                    <CategoryCard category={cat} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Popular Services (Exact service_section.blade.php) */}
      {Number(s3.section_3 ?? 1) === 1 && services.length > 0 && (
        <div className="service-section">
          <div className="section-spacing section-bg">
            <div className="container">
              <div className="section-title d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
                <div className="title-info">
                  <span className="sub-title">{String(s3.title || "Services")}</span>
                  <h5 className="m-0 title">{String(s3.subtitle || "Our Popular Services")}</h5>
                </div>
                <div>
                  <Link href="/services" className="btn btn-secondary">
                    View All
                  </Link>
                </div>
              </div>
              <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
                {services.slice(0, 8).map((svc) => (
                  <div key={svc.id} className="col">
                    <ServiceCard service={svc} currency={currency} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 4: Mobile App Showcase (Exact appurl_section.blade.php) */}
      {Number(s4.section_4 ?? 1) === 1 && (
        <div
          className="app-section bg-primary-subtle"
          style={{
            backgroundImage: "url('/img/frontend/bg-vector.png')",
            backgroundPosition: "center center",
            backgroundRepeat: "no-repeat",
            backgroundSize: "cover",
          }}
        >
          <div className="container">
            <div className="row align-items-center">
              <div className="col-lg-5 col-md-6 align-self-center">
                <div className="section-spacing">
                  <h4 className="mb-3 fw-bold">
                    {String(s4.title || "Effortlessly Elevate Your Health Experience with Our App")}
                  </h4>
                  <p className="text-body mb-4">
                    {String(
                      s4.description ||
                        "From effortless hospital booking across Nigeria to instant video consultations, digital prescriptions, and encounter records — manage your healthcare from anywhere."
                    )}
                  </p>
                  <div className="d-flex flex-wrap gap-3 mt-4 pt-2 app-section-btn">
                    <a href={playStoreUrl} target={playStoreUrl.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                      <img src="/img/frontend/android-btn.png" alt="Google Play" className="img-fluid rounded" style={{ height: 46 }} />
                    </a>
                    <a href={appStoreUrl} target={appStoreUrl.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                      <img src="/img/frontend/ios-btn.png" alt="App Store" className="img-fluid rounded" style={{ height: 46 }} />
                    </a>
                  </div>
                </div>
              </div>
              <div className="col-lg-1 d-lg-block d-none" />
              <div className="col-lg-5 col-md-6 position-relative app-box-image py-4">
                <img
                  src="/img/frontend/app-images.png"
                  alt="MedicsOnline App"
                  className="w-100 object-fit-contain app-images rounded"
                  style={{ maxHeight: 380 }}
                />
                <div className="try-now d-lg-block d-none">
                  <p className="vector-title m-0">Try Now</p>
                  <img src="/img/frontend/vector-1.png" alt="Try Now" className="w-75 h-75" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 5: Featured Clinics (Exact clinic_section.blade.php) */}
      {Number(s5.section_5 ?? 1) === 1 && clinics.length > 0 && (
        <div className="client-section">
          <div className="section-spacing section-bg">
            <div className="container">
              <div className="section-title d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
                <div className="title-info">
                  <span className="sub-title">{String(s5.title || "Clinics")}</span>
                  <h5 className="m-0 title">{String(s5.subtitle || "Find Your Perfect Hospital & Clinic")}</h5>
                </div>
                <div>
                  <Link href="/clinics" className="btn btn-secondary">
                    View All
                  </Link>
                </div>
              </div>
              <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
                {clinics.slice(0, 6).map((clinic) => (
                  <div key={clinic.id} className="col">
                    <ClinicCard clinic={clinic} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 6: Popular Doctors (Exact doctor_section.blade.php) */}
      {Number(s6.section_6 ?? 1) === 1 && doctors.length > 0 && (
        <div className="doctor-section">
          <div className="section-spacing">
            <div className="container">
              <div className="section-title d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
                <div className="title-info">
                  <span className="sub-title">{String(s6.title || "Doctors")}</span>
                  <h5 className="m-0 title">{String(s6.subtitle || "Our Popular Doctors")}</h5>
                </div>
                <div>
                  <Link href="/doctors" className="btn btn-secondary">
                    View All
                  </Link>
                </div>
              </div>
              <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
                {doctors.slice(0, 4).map((doc) => (
                  <div key={doc.id} className="col">
                    <DoctorCard doctor={doc} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 7: FAQ Accordion (Exact faq_section.blade.php) */}
      {Number(s7.section_7 ?? 1) === 1 && faqs.length > 0 && (
        <div className="faq-section">
          <div className="section-spacing section-bg">
            <div className="container">
              <div className="row">
                <div className="col-lg-4">
                  <div className="d-flex justify-content-between flex-column h-100">
                    <div className="section-title">
                      <div className="title-info mb-4 pb-2">
                        <span className="sub-title">{String(s7.title || "FAQ")}</span>
                        <h5 className="mb-3 title">{String(s7.subtitle || "Frequently Asked Questions")}</h5>
                        <p className="mb-0 text-body">
                          {String(
                            s7.description ||
                              "Everything you need to know about booking Nigerian hospitals, verified doctors, telemed visits, and Naira payments on MedicsOnline."
                          )}
                        </p>
                      </div>
                      <Link href="/faq" className="text-secondary font-size-14 fw-bold">
                        View All
                      </Link>
                    </div>
                    <div className="mt-4 d-none d-lg-block">
                      <img src="/img/frontend/vector-2.png" alt="Ask anything" className="vector-arrow" />
                      <p className="vector-title m-0">Ask anything</p>
                    </div>
                  </div>
                </div>
                <div className="col-lg-2 d-none d-lg-block" />
                <div className="col-lg-6 mt-lg-0 mt-4">
                  <FaqAccordionClient faqs={faqs.slice(0, 6)} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 8: Patient Testimonials (Exact testimonial_section.blade.php + testimonial_card.blade.php) */}
      {Number(s8.section_8 ?? 1) === 1 && ratings.length > 0 && (
        <div className="testimonial-section">
          <div
            className="section-spacing bg-primary-subtle text-body"
            style={{
              backgroundImage: "url('/img/frontend/bg-vector.png')",
              backgroundPosition: "center center",
              backgroundRepeat: "no-repeat",
              backgroundSize: "cover",
            }}
          >
            <div className="container">
              <div className="section-title d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
                <div className="title-info">
                  <span className="sub-title">Testimonials</span>
                  <h5 className="m-0 title">What Our Patients Say</h5>
                </div>
                <div>
                  <Link href="/reviews" className="btn btn-secondary">
                    All Reviews
                  </Link>
                </div>
              </div>
              <div className="row row-cols-1 row-cols-md-3 g-4">
                {ratings.slice(0, 3).map((r) => (
                  <div key={r.id} className="col">
                    <div className="testimonial-card section-bg rounded p-4 position-relative h-100 d-flex flex-column">
                      <div className="d-flex align-items-center justify-content-center gap-2 mb-3">
                        <div className="d-flex align-items-center flex-shrink-0">
                          {[1, 2, 3, 4, 5].map((st) => (
                            <i
                              key={st}
                              className={`${st <= r.rating ? "ph-fill" : "ph"} ph-star text-warning me-1`}
                            />
                          ))}
                        </div>
                        <h6 className="m-0 fw-bold font-size-12">{r.rating}.0</h6>
                      </div>
                      <p className="fw-medium fst-italic font-size-15 mb-4 testimonial-desc text-center flex-grow-1">
                        &ldquo;{r.review_msg}&rdquo;
                      </p>
                      <div className="d-flex justify-content-center align-items-center gap-3 mt-auto">
                        <img
                          src={r.user_image || "/img/avatar/avatar.webp"}
                          alt={r.user_name}
                          className="img-fluid author-img rounded-circle object-fit-cover"
                          style={{ width: 48, height: 48 }}
                        />
                        <div>
                          <h6 className="line-count-1 mb-0">{r.user_name}</h6>
                          <span className="m-0 font-size-12 text-muted">Verified Patient</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 9: Blogs (Exact blog_section.blade.php + blog_card.blade.php) */}
      {Number(s9.section_9 ?? 1) === 1 && blogs.length > 0 && (
        <div className="blog-section">
          <div className="section-spacing">
            <div className="container">
              <div className="section-title d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
                <div className="title-info">
                  <span className="sub-title">{String(s9.title || "Blog")}</span>
                  <h5 className="m-0 title">{String(s9.subtitle || "Daily Tips to Remember")}</h5>
                </div>
                <div>
                  <Link href="/blogs" className="btn btn-secondary">
                    View All
                  </Link>
                </div>
              </div>
              <div className="row row-cols-1 row-cols-md-3 g-4">
                {blogs.slice(0, 3).map((blog) => (
                  <div key={blog.id} className="col">
                    <Link href={`/blog-details/${blog.id}`} className="card-link text-decoration-none d-block h-100">
                      <div className="blog-card rounded overflow-hidden h-100 d-flex flex-column shadow-sm">
                        <div className="blog-img" style={{ height: 220, overflow: "hidden" }}>
                          <img
                            src={blog.image}
                            alt={blog.title}
                            className="w-100 h-100 object-fit-cover"
                          />
                        </div>
                        <div className="card-body blog-content p-4 d-flex flex-column flex-grow-1">
                          <div className="d-flex align-items-center gap-2 mb-2 text-muted font-size-12">
                            <span><i className="ph ph-eye me-1" /> {blog.total_views} views</span>
                          </div>
                          <h6 className="line-count-2 mb-4">{blog.title}</h6>
                          <div className="mt-auto">
                            <span className="font-size-12 text-muted d-block">Words by</span>
                            <span className="font-size-14 text-uppercase text-primary text-decoration-underline fw-semibold blog-author">
                              {blog.author_name}
                            </span>
                          </div>
                        </div>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

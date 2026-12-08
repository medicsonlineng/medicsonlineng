import React from "react";
import Link from "next/link";
import { getHomeLandingData } from "@/lib/frontend-data";
import { HomeBannerClient } from "@/components/frontend/HomeBannerClient";
import { CategoryCarouselClient } from "@/components/frontend/CategoryCarouselClient";
import { ClinicCard, DoctorCard, ServiceCard } from "@/components/frontend/Cards";
import { FaqAccordionClient } from "@/components/frontend/FaqAccordionClient";
import { TestimonialCarouselClient } from "@/components/frontend/TestimonialCarouselClient";
import { getRequestUserGeo } from "@/lib/server-geo";
import { sortClinicsByDistance, sortServicesByDistance } from "@/lib/location";

export const dynamic = "force-dynamic";

function formatShortDate(dateInput?: string): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default async function HomePage() {
  const [data, userGeo] = await Promise.all([getHomeLandingData(), getRequestUserGeo()]);
  const {
    sectionData,
    settings,
    currency,
    paymentMethods,
    categories,
    services,
    clinics,
    doctors,
    sliders,
    faqs,
    blogs,
    ratings,
  } = data;

  const s1 = sectionData.section_1 || { section_1: 1 };
  const s2 = sectionData.section_2 || { section_2: 1, title: "Category", subtitle: "Discover Our Premier Specialties" };
  const s3 = sectionData.section_3 || { section_3: 1, title: "Services", subtitle: "Our Popular Service" };
  const s4 = sectionData.section_4 || {
    section_4: 1,
    title: "Effortlessly Elevate Your Health Experience with Our App",
    description:
      "From effortless hospital booking across Nigeria to instant video consultations, digital prescriptions, and encounter records — manage your healthcare from anywhere.",
  };
  const s5 = sectionData.section_5 || { section_5: 1, title: "Clinics", subtitle: "Find Your Perfect Clinic" };
  const s6 = sectionData.section_6 || { section_6: 1, title: "Doctors", subtitle: "Our Popular Doctors" };
  const s7 = sectionData.section_7 || {
    section_7: 1,
    title: "FAQ",
    subtitle: "Frequently Asked Questions",
    description:
      "Everything you need to know about booking Nigerian hospitals, verified doctors, telemed visits, and Naira payments on MedicsOnline.",
  };
  const s8 = sectionData.section_8 || { section_8: 1 };
  const s9 = sectionData.section_9 || { section_9: 1, title: "Blog", subtitle: "Daily Tips to Remember" };

  // Respect section_* configured item IDs when present, preserving Laravel behavior
  const pickByIds = <T extends { id: number }>(items: T[], ids: unknown, limit: number): T[] => {
    if (Array.isArray(ids) && ids.length > 0) {
      const idSet = ids.map(Number).filter(Boolean);
      const picked = idSet
        .map((id) => items.find((item) => item.id === id))
        .filter((item): item is T => Boolean(item));
      if (picked.length > 0) return picked.slice(0, limit);
    }
    return items.slice(0, limit);
  };

  const hasUserGeo = Boolean(userGeo && Number.isFinite(userGeo.lat) && Number.isFinite(userGeo.lng));
  const localizedServices = hasUserGeo
    ? sortServicesByDistance(services, userGeo!.lat, userGeo!.lng)
    : services;
  const localizedClinics = hasUserGeo
    ? sortClinicsByDistance(clinics, userGeo!.lat, userGeo!.lng)
    : clinics;

  const initialPickedCategories = pickByIds(categories, s2.category_id, categories.length);
  const pickedCatIds = new Set(initialPickedCategories.map((c) => c.id));
  const featuredCategories = [
    ...initialPickedCategories,
    ...categories.filter((c) => c.featured === 1 && !pickedCatIds.has(c.id)),
  ];
  const featuredServices = hasUserGeo
    ? localizedServices.slice(0, 8)
    : pickByIds(services, s3.service_id, 8);
  const featuredClinics = hasUserGeo
    ? localizedClinics.slice(0, 6)
    : pickByIds(clinics, s5.clinic_id, 6);
  const featuredDoctors = pickByIds(doctors, s6.doctor_id, 4);
  const featuredBlogs = pickByIds(blogs, s9.blog_id, 3);

  const rawPlayUrl = settings.customer_app_play_store || settings.patient_app_play_store || "";
  const rawAppUrl = settings.customer_app_app_store || settings.patient_app_app_store || "";
  const playStoreUrl =
    rawPlayUrl && !/kivicare|com\.wellness/i.test(rawPlayUrl) ? rawPlayUrl : "#";
  const appStoreUrl =
    rawAppUrl && !/kivicare|com\.wellness/i.test(rawAppUrl) ? rawAppUrl : "#";

  return (
    <div>
      {/* Section 1: Main Banner + Sliders + Quick Booking (Exact banner.blade.php) */}
      {Number(s1.section_1 ?? 1) === 1 && (
          <div id="banner-section" className="banner-section">
          <HomeBannerClient
            sliders={sliders}
            section1={s1}
            services={localizedServices}
            clinics={localizedClinics}
            paymentMethods={paymentMethods}
          />
        </div>
      )}

      {/* Section 2: Categories (Exact category_section.blade.php) */}
      {Number(s2.section_2 ?? 1) === 1 && featuredCategories.length > 0 && (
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
              <CategoryCarouselClient categories={featuredCategories} />
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Popular Services (Exact service_section.blade.php — .section-background) */}
      {Number(s3.section_3 ?? 1) === 1 && featuredServices.length > 0 && (
        <div className="service-section">
          <div className="section-spacing section-background">
            <div className="container">
              <div className="section-title d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
                <div className="title-info">
                  <span className="sub-title">{String(s3.title || "Services")}</span>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <h5 className="m-0 title">{String(s3.subtitle || "Our Popular Service")}</h5>
                    {hasUserGeo && (
                      <span className="badge rounded-pill bg-primary-subtle text-primary font-size-12 d-inline-flex align-items-center gap-1">
                        <i className="ph ph-map-pin-line" />
                        {userGeo?.label
                          ? `Nearest to ${userGeo.label}`
                          : "Nearby hospitals first"}
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <Link href="/services" className="btn btn-secondary">
                    View All
                  </Link>
                </div>
              </div>
              <div className="row gy-4 row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4">
                {featuredServices.map((svc) => (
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
                  <h4 className="mb-3">
                    {String(s4.title || "Effortlessly Elevate Your Health Experience with Our App")}
                  </h4>
                  <p className="text-body">
                    {String(
                      s4.description ||
                        "From effortless booking to personalized recommendations, we are here to elevate every aspect of your healthcare journey."
                    )}
                  </p>
                  <div className="d-flex flex-wrap gap-3 mt-5 pt-3 app-section-btn">
                    <a
                      href={playStoreUrl}
                      target={playStoreUrl.startsWith("http") ? "_blank" : undefined}
                      rel="noreferrer"
                    >
                      <img
                        src={String(s4.google_play || "/img/frontend/android-btn.png")}
                        alt="Google Play"
                        className="img-fluid rounded"
                      />
                    </a>
                    <a
                      href={appStoreUrl}
                      target={appStoreUrl.startsWith("http") ? "_blank" : undefined}
                      rel="noreferrer"
                    >
                      <img
                        src={String(s4.app_store || "/img/frontend/ios-btn.png")}
                        alt="App Store"
                        className="img-fluid rounded"
                      />
                    </a>
                  </div>
                </div>
              </div>
              <div className="col-lg-1 d-lg-block d-none" />
              <div className="col-lg-4 col-md-6 position-relative app-box-image">
                <img
                  src={String(s4.main_image || "/img/frontend/app-images.png")}
                  alt="MedicsOnline App"
                  className="w-100 object-fit-contain app-images rounded"
                />
                <div className="try-now d-lg-block d-none">
                  <p className="vector-title m-0">Try Now</p>
                  <img src="/img/frontend/vector-1.png" alt="Try Now" className="w-75 h-75" />
                </div>
              </div>
              <div className="col-lg-1 d-lg-block mt-5 pt-5 d-none" />
            </div>
          </div>
        </div>
      )}

      {/* Section 5: Featured Clinics (Exact clinic_section.blade.php) */}
      {Number(s5.section_5 ?? 1) === 1 && featuredClinics.length > 0 && (
        <div className="client-section">
          <div className="section-spacing">
            <div className="container">
              <div className="section-title d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-4">
                <div className="title-info">
                  <span className="sub-title">{String(s5.title || "Clinics")}</span>
                  <h5 className="m-0 title">{String(s5.subtitle || "Find Your Perfect Clinic")}</h5>
                </div>
                <div>
                  <Link href="/clinics" className="btn btn-secondary">
                    View All
                  </Link>
                </div>
              </div>
              <div className="row gy-4 row-cols-1 row-cols-md-2 row-cols-lg-3">
                {featuredClinics.map((clinic) => (
                  <div key={clinic.id} className="col">
                    <ClinicCard clinic={clinic} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 6: Popular Doctors (Exact doctor_section.blade.php — .section-background) */}
      {Number(s6.section_6 ?? 1) === 1 && featuredDoctors.length > 0 && (
        <div className="doctor-section">
          <div className="section-spacing section-background">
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
              <div className="row gy-4 row-cols-1 row-cols-sm-2 row-cols-lg-4">
                {featuredDoctors.map((doc) => (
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
          <div className="section-spacing">
            <div className="container">
              <div className="row">
                <div className="col-lg-4">
                  <div className="d-flex justify-content-between flex-column h-100">
                    <div className="section-title">
                      <div className="title-info mb-5 pb-2">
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
                    <div className="d-none d-lg-block">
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

      {/* Section 8: Patient Testimonials (Exact testimonial_section.blade.php) */}
      {Number(s8.section_8 ?? 1) === 1 && ratings.length > 0 && (
        <div className="testimonial-section">
          <TestimonialCarouselClient ratings={ratings} />
        </div>
      )}

      {/* Section 9: Blogs (Exact blog_section.blade.php + blog_card.blade.php) */}
      {Number(s9.section_9 ?? 1) === 1 && featuredBlogs.length > 0 && (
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
                {featuredBlogs.map((blog) => (
                  <div key={blog.id} className="col">
                    <Link href={`/blog-details/${blog.id}`} className="card-link text-decoration-none d-block h-100">
                      <div className="blog-card rounded overflow-hidden h-100 d-flex flex-column">
                        <div className="blog-img d-flex justify-content-center align-items-center" style={{ height: 240, overflow: "hidden" }}>
                          <img
                            src={blog.image || "/img/frontend/blog-detail-img.jpeg"}
                            alt={blog.title}
                            className="w-100 h-100 object-fit-cover"
                          />
                        </div>
                        <div className="card-body blog-content p-4 d-flex flex-column flex-grow-1">
                          <div className="d-flex align-items-center gap-2 mb-3">
                            <span className="font-size-12 fw-medium text-muted">
                              {formatShortDate(blog.created_at) || `${blog.total_views} views`}
                            </span>
                          </div>
                          <h6 className="line-count-2 mb-0">{blog.title}</h6>
                          <div className="mt-auto pt-4">
                            <label className="text-muted d-block font-size-12">Words by</label>
                            <span className="m-0 font-size-14 text-uppercase text-primary text-decoration-underline fw-semibold blog-author">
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

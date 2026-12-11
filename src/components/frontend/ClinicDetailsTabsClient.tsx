"use client";

import React, { useState } from "react";
import Link from "next/link";
import { FallbackImg } from "@/components/common/FallbackImg";
import { DoctorCard, ServiceCard } from "@/components/frontend/Cards";
import type { EnrichedClinic, EnrichedDoctor, EnrichedService } from "@/lib/frontend-data";
import type { PrimaryCurrencyInfo } from "@/lib/settings";

type TabKey = "about" | "services" | "doctors";

export function ClinicDetailsTabsClient({
  clinic,
  services,
  doctors,
  currency,
}: {
  clinic: EnrichedClinic;
  services: EnrichedService[];
  doctors: EnrichedDoctor[];
  currency: PrimaryCurrencyInfo;
}) {
  const [activeTab, setActiveTab] = useState<TabKey>("about");

  const fullLocation = [clinic.address, clinic.city_name, clinic.state_name, clinic.country_name]
    .filter((v) => typeof v === "string" && v.trim())
    .join(", ");

  const totalAppointments = Number(clinic.total_appointments ?? 0);
  const satisfactionPct = Number(clinic.satisfaction_percentage ?? 0);
  const totalDoctors = Number(clinic.total_doctors || doctors.length || 0);
  const gallery = Array.isArray(clinic.gallery) ? clinic.gallery.filter(Boolean) : [];
  const visibleServices = services.slice(0, 6);
  const visibleDoctors = doctors.slice(0, 6);

  return (
    <div className="about-clinic">
      <ul className="nav nav-pills gap-2 gap-md-3 clinic-tab-content m-0" role="tablist">
        <li className="nav-item" role="presentation">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "about"}
            onClick={() => setActiveTab("about")}
            className={`nav-link d-flex align-items-center gap-2 ${activeTab === "about" ? "active" : ""}`}
          >
            <i className="ph ph-info" />
            <span>About Clinic</span>
          </button>
        </li>
        <li className="nav-item" role="presentation">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "services"}
            onClick={() => setActiveTab("services")}
            className={`nav-link d-flex align-items-center gap-2 ${activeTab === "services" ? "active" : ""}`}
          >
            <i className="ph ph-hand-heart" />
            <span>Services</span>
          </button>
        </li>
        <li className="nav-item" role="presentation">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "doctors"}
            onClick={() => setActiveTab("doctors")}
            className={`nav-link d-flex align-items-center gap-2 ${activeTab === "doctors" ? "active" : ""}`}
          >
            <i className="ph ph-stethoscope" />
            <span>Doctors</span>
          </button>
        </li>
      </ul>

      <div className="tab-content mt-3">
        {activeTab === "about" && (
          <div className="tab-pane active p-0 about-clinic" id="about-clinic">
            <div className="p-3 p-md-4 section-bg rounded">
              <p className="mb-0 text-body" style={{ lineHeight: 1.7 }}>
                {clinic.description ||
                  `${clinic.name} delivers trusted specialist consultations, diagnostics, and coordinated patient care${
                    clinic.city_name ? ` in ${clinic.city_name}` : ""
                  }.`}
              </p>

              {(clinic.email || clinic.contact_number || fullLocation) && (
                <div className="mt-4 mt-md-5 pt-2">
                  <h6 className="mb-3">Other Information</h6>
                  <div className="d-flex gap-3 gap-md-4 flex-wrap align-items-center">
                    {clinic.email && (
                      <div className="information-list d-flex align-items-center row-gap-1 column-gap-3 rounded-pill bg-body px-3 px-md-4 py-2">
                        <i className="ph ph-envelope align-middle flex-shrink-0" />
                        <a
                          className="information-item text-secondary text-decoration-underline font-size-14"
                          href={`mailto:${clinic.email}`}
                        >
                          {clinic.email}
                        </a>
                      </div>
                    )}
                    {clinic.contact_number && (
                      <div className="information-list d-flex align-items-center row-gap-1 column-gap-3 rounded-pill bg-body px-3 px-md-4 py-2">
                        <i className="ph ph-phone align-middle flex-shrink-0" />
                        <a
                          className="text-primary font-size-14 information-item"
                          href={`tel:${clinic.contact_number}`}
                        >
                          {clinic.contact_number}
                        </a>
                      </div>
                    )}
                    {fullLocation && (
                      <div className="information-list d-flex align-items-center row-gap-1 column-gap-3 rounded-pill bg-body px-3 px-md-4 py-2">
                        <i className="ph ph-map-pin-line align-middle flex-shrink-0" />
                        <span className="text-body font-size-14 information-item">
                          {fullLocation}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-4 mt-md-5 pt-2">
                <div className="row g-3">
                  <div className="col-md-4">
                    <div className="d-flex align-items-center gap-3 gap-xl-4 information-box rounded h-100">
                      <svg width="33" height="35" viewBox="0 0 33 35" fill="none" className="flex-shrink-0">
                        <path
                          d="M2.85205 4.48073C1.8284 4.59594 0.818103 5.41253 0.463222 7.07608C0.216757 8.2312 0.330558 9.42892 0.333146 10.5994C0.354462 20.2024 0.357746 19.2413 0.357746 21.7238C0.360864 23.1322 0.425309 24.6975 1.41706 25.6976C2.3179 26.6061 3.71023 26.7627 4.98698 26.8449C10.0534 27.1709 15.1381 27.1365 20.2092 26.8858C20.1599 27.7134 20.2629 28.5503 20.5423 29.3309C22.042 33.5204 27.3963 34.9569 30.5794 32.234C31.6329 31.3328 32.3027 29.9947 32.4231 28.6224C33.3191 24.9666 30.6697 21.5217 27.0602 21.2683C27.3367 16.5092 27.2837 11.5554 26.8975 6.56073C26.8975 5.36348 25.9235 4.38972 24.7265 4.38972C23.7882 4.35246 23.7345 4.34647 23.6487 4.34158C23.6532 4.3138 23.6619 4.28727 23.6599 4.25802C23.624 3.71926 23.5794 3.0488 23.3032 2.49407C22.6318 1.14789 20.7623 1.15071 20.7934 4.19716C19.8453 4.15875 18.8971 4.12763 17.9504 4.10416C17.9135 3.55389 17.8643 2.94161 17.5989 2.40927C17.2719 1.75197 16.5487 1.32689 15.9292 1.68144C15.2282 2.07991 15.0881 3.24814 15.0886 4.05527C14.3423 4.05019 13.6198 4.04863 12.9259 4.05206C12.9502 3.68802 12.8394 2.76815 12.5759 2.23866C12.3781 1.84207 12.0451 1.53977 11.6852 1.43052C10.4507 1.05415 10.0182 2.69963 10.0677 4.09268C9.3604 4.1079 8.63685 4.12879 7.89533 4.15713C7.82446 3.16842 7.61013 2.06019 6.66248 1.77123C5.8298 1.51421 5.29638 2.26159 5.12701 3.21093C5.06371 3.5653 5.03871 3.92912 5.04304 4.29272C3.17715 4.38876 3.10767 4.40841 2.85205 4.48073Z"
                          fill="#5670CC"
                        />
                        <path
                          d="M24.0593 26.4673C23.9096 26.3176 23.6672 26.3176 23.5175 26.4673C23.3679 26.617 23.3679 26.8594 23.5175 27.0091L25.8684 29.3602C26.018 29.5098 26.2606 29.5097 26.4101 29.3602L30.4234 25.3469C30.782 24.9883 30.24 24.4468 29.8816 24.8051L26.1392 28.5475L24.0593 26.4673Z"
                          fill="#5670CC"
                        />
                      </svg>
                      <div>
                        <h5 className="mb-1 fw-bold">{totalAppointments}</h5>
                        <span className="font-size-14 fw-semibold text-body">Appointments Done</span>
                      </div>
                    </div>
                  </div>
                  <div className="col-md-4">
                    <div className="d-flex align-items-center gap-3 gap-xl-4 information-box rounded h-100">
                      <svg width="39" height="35" viewBox="0 0 39 35" fill="none" className="flex-shrink-0">
                        <path
                          d="M30.6989 19.7298C31.9148 18.6229 33.2014 17.4305 34.2978 16.1951C35.1768 15.2047 35.5926 14.4715 34.8005 12.8699C34.7878 12.8083 34.7839 12.746 34.7623 12.6854C34.5896 12.2012 34.1645 11.8628 33.652 11.8025L31.7415 11.5795C33.4662 10.0946 33.4379 10.2696 33.4429 9.22864C33.5353 8.93917 33.4642 8.65304 33.2853 8.44754C31.7513 6.68608 31.7818 6.58716 31.3971 6.56413C31.2255 6.55069 31.0435 6.61504 30.912 6.73316C29.6005 7.91262 26.3165 10.6077 25.9624 10.9038L24.6479 10.7487C23.3043 7.69496 21.2657 2.38255 19.2355 1.18315C18.7681 0.906967 17.8222 0.404331 17.2657 0.575905C17.1975 0.568611 17.1318 0.552809 17.0608 0.55667C16.546 0.570971 16.093 0.871001 15.8785 1.33892L11.5814 10.673C11.5179 10.812 11.388 10.9133 11.2422 10.9419L1.11208 12.696C0.0171485 12.891 -0.384137 14.2574 0.434223 15.0107L7.98445 21.9726C8.09828 22.0802 8.15205 22.2329 8.13317 22.3856L6.67335 32.5575C6.52088 33.626 7.52204 34.2497 8.61586 34.2991C11.488 34.6908 17.3895 34.4708 17.3895 33.9787C17.3895 33.6905 15.1929 33.4568 12.4832 33.4568C11.9942 33.4568 11.5227 33.4646 11.077 33.4788C11.5435 33.2266 16.3825 30.392 18.4468 29.0716C27.6684 33.5285 27.27 33.5806 27.9471 33.5424C28.7281 33.7334 29.6666 33.1656 29.9988 32.3739C30.3954 31.4286 30.1908 30.3513 29.9783 29.3484C28.7509 23.3868 28.6037 23.4541 28.5531 22.0348C29.2487 21.2294 29.9622 20.4005 30.6989 19.7298Z"
                          fill="#5670CC"
                        />
                      </svg>
                      <div>
                        <h5 className="mb-1 fw-bold">
                          {satisfactionPct > 0 ? `${satisfactionPct.toFixed(2)}%` : "0%"}
                        </h5>
                        <span className="font-size-14 fw-semibold text-body">Customer Satisfaction</span>
                      </div>
                    </div>
                  </div>
                  <div className="col-md-4">
                    <div className="d-flex align-items-center gap-3 gap-xl-4 information-box rounded h-100">
                      <svg width="34" height="35" viewBox="0 0 34 35" fill="none" className="flex-shrink-0">
                        <path
                          d="M14.3981 21.6849C14.5584 21.8477 14.7862 21.9619 15.0121 21.9274C15.3638 21.8735 15.5647 21.508 15.7174 21.1865C17.389 17.6649 19.6357 14.417 22.3413 11.6105C22.5006 11.4452 22.4259 11.1196 22.2525 10.9691C22.0792 10.8187 21.8199 10.8022 21.6007 10.8707C20.0559 11.3545 16.1319 16.5594 15.3185 17.5117C14.445 16.9572 12.7733 16.7837 11.8909 16.2434C11.7292 16.1443 11.5644 16.044 11.3807 15.9965C11.1971 15.9491 10.9884 15.9617 10.836 16.0746C10.6836 16.1876 10.5802 16.4964 10.7143 16.6304C13.2509 19.1659 13.9783 21.2584 14.3981 21.6849Z"
                          fill="#5670CC"
                        />
                        <path
                          d="M16.1357 29.9161C16.2077 29.9406 16.2841 29.9421 16.3549 29.9216C19.0685 29.1411 21.6185 27.1712 23.3512 24.5171C26.5637 19.5968 26.7628 13.1927 26.145 7.34988C26.127 7.18292 25.9975 7.04939 25.831 7.0271C15.3353 5.63252 16.0037 5.70306 15.9061 5.71842C13.918 6.02063 6.70556 7.1262 6.52721 7.14307C6.3351 7.14307 6.1762 7.29201 6.16387 7.4834C5.97034 10.4136 5.77018 13.4436 6.09462 16.4338C6.7989 22.9158 9.89573 27.7701 16.1357 29.9161Z"
                          fill="#5670CC"
                        />
                      </svg>
                      <div>
                        <h5 className="mb-1 fw-bold">{totalDoctors}</h5>
                        <span className="font-size-14 fw-semibold text-body">Verified Doctors</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {gallery.length > 0 && (
                <div className="mt-4 mt-md-5 pt-2">
                  <h6 className="mb-3">Gallery</h6>
                  <div className="row row-cols-2 row-cols-sm-3 row-cols-md-4 row-cols-lg-6 g-3 image-gallery">
                    {gallery.map((imgUrl, idx) => (
                      <div key={`${clinic.id}-gal-${idx}`} className="col">
                        <div className="rounded overflow-hidden border bg-body">
                          <FallbackImg
                            src={imgUrl}
                            fallback="/img/default.webp"
                            alt={`${clinic.name} gallery ${idx + 1}`}
                            className="w-100 rounded"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "services" && (
          <div className="tab-pane active p-0" id="service-clinic">
            {services.length === 0 ? (
              <div className="p-4 section-bg rounded text-center">
                <p className="mb-0 text-body">No service available!</p>
              </div>
            ) : (
              <>
                <div className="row gy-4 row-cols-1 row-cols-sm-1 row-cols-md-2 row-cols-lg-3">
                  {visibleServices.map((s) => (
                    <div key={s.id} className="col">
                      <ServiceCard
                        service={s}
                        currency={currency}
                        hideClinicInfo
                        bookClinicId={clinic.id}
                      />
                    </div>
                  ))}
                </div>
                {services.length > 6 && (
                  <div className="d-flex justify-content-end mt-4 mt-md-5">
                    <Link href={`/services?clinic_id=${clinic.id}`} className="btn btn-secondary">
                      View All
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === "doctors" && (
          <div className="tab-pane active p-0" id="doctors-clinic">
            {doctors.length === 0 ? (
              <div className="p-4 section-bg rounded text-center">
                <p className="mb-0 text-body">No doctor available!</p>
              </div>
            ) : (
              <>
                <div className="row gy-4 row-cols-1 row-cols-sm-1 row-cols-md-2 row-cols-lg-3">
                  {visibleDoctors.map((d) => (
                    <div key={d.id} className="col">
                      <DoctorCard doctor={d} />
                    </div>
                  ))}
                </div>
                {doctors.length > 6 && (
                  <div className="d-flex justify-content-end mt-4 mt-md-5">
                    <Link href={`/doctors?clinic_id=${clinic.id}`} className="btn btn-secondary">
                      View All
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

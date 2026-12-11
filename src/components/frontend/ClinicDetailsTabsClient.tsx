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

  return (
    <div className="about-clinic">
      <ul className="nav nav-pills mb-4 gap-2" role="tablist">
        <li className="nav-item" role="presentation">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "about"}
            onClick={() => setActiveTab("about")}
            className={`nav-link px-4 py-2 fw-medium rounded ${
              activeTab === "about" ? "active" : "section-bg text-heading border"
            }`}
          >
            About Clinic
          </button>
        </li>
        <li className="nav-item" role="presentation">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "services"}
            onClick={() => setActiveTab("services")}
            className={`nav-link px-4 py-2 fw-medium rounded d-inline-flex align-items-center gap-2 ${
              activeTab === "services" ? "active" : "section-bg text-heading border"
            }`}
          >
            <span>Services</span>
            <span className="badge rounded-pill bg-secondary-subtle text-secondary-emphasis">
              {services.length}
            </span>
          </button>
        </li>
        <li className="nav-item" role="presentation">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "doctors"}
            onClick={() => setActiveTab("doctors")}
            className={`nav-link px-4 py-2 fw-medium rounded d-inline-flex align-items-center gap-2 ${
              activeTab === "doctors" ? "active" : "section-bg text-heading border"
            }`}
          >
            <span>Doctors</span>
            <span className="badge rounded-pill bg-secondary-subtle text-secondary-emphasis">
              {doctors.length}
            </span>
          </button>
        </li>
      </ul>

      {activeTab === "about" && (
        <div id="about-clinic" className="section-bg rounded p-4">
          <div className="row g-3 mb-4">
            <div className="col-md-4">
              <div className="information-box rounded d-flex align-items-center gap-3 h-100">
                <div
                  className="rounded-circle bg-primary-subtle text-primary d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 48, height: 48 }}
                >
                  <i className="ph ph-calendar-check fs-4" />
                </div>
                <div>
                  <h4 className="fw-bold mb-0">{totalAppointments}</h4>
                  <span className="small text-body">Total Appointments</span>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="information-box rounded d-flex align-items-center gap-3 h-100">
                <div
                  className="rounded-circle bg-success-subtle text-success d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 48, height: 48 }}
                >
                  <i className="ph ph-smiley fs-4" />
                </div>
                <div>
                  <h4 className="fw-bold mb-0">{satisfactionPct}%</h4>
                  <span className="small text-body">Satisfaction</span>
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="information-box rounded d-flex align-items-center gap-3 h-100">
                <div
                  className="rounded-circle bg-info-subtle text-info d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 48, height: 48 }}
                >
                  <i className="ph ph-stethoscope fs-4" />
                </div>
                <div>
                  <h4 className="fw-bold mb-0">{totalDoctors}</h4>
                  <span className="small text-body">Total Doctors</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mb-4">
            <h5 className="fw-bold mb-2">About Clinic</h5>
            <p className="text-body mb-0" style={{ lineHeight: 1.7 }}>
              {clinic.description ||
                `${clinic.name} delivers trusted specialist consultations, diagnostics, and coordinated patient care${
                  clinic.city_name ? ` in ${clinic.city_name}` : ""
                }.`}
            </p>
          </div>

          <div className="mb-4 pt-3 border-top">
            <h5 className="fw-bold mb-3">Clinic Information</h5>
            <div className="row g-3 information-list">
              {fullLocation && (
                <div className="col-md-6">
                  <div className="d-flex align-items-start gap-2">
                    <i className="ph ph-map-pin fs-5 mt-1 flex-shrink-0" />
                    <div>
                      <div className="small text-body">Address</div>
                      <div className="information-item fw-medium text-heading">{fullLocation}</div>
                    </div>
                  </div>
                </div>
              )}
              {clinic.contact_number && (
                <div className="col-md-6">
                  <div className="d-flex align-items-start gap-2">
                    <i className="ph ph-phone fs-5 mt-1 flex-shrink-0" />
                    <div>
                      <div className="small text-body">Contact Number</div>
                      <a href={`tel:${clinic.contact_number}`} className="information-item fw-medium">
                        {clinic.contact_number}
                      </a>
                    </div>
                  </div>
                </div>
              )}
              {clinic.email && (
                <div className="col-md-6">
                  <div className="d-flex align-items-start gap-2">
                    <i className="ph ph-envelope fs-5 mt-1 flex-shrink-0" />
                    <div>
                      <div className="small text-body">Email</div>
                      <a href={`mailto:${clinic.email}`} className="information-item fw-medium">
                        {clinic.email}
                      </a>
                    </div>
                  </div>
                </div>
              )}
              {clinic.system_service_category && (
                <div className="col-md-6">
                  <div className="d-flex align-items-start gap-2">
                    <i className="ph ph-first-aid-kit fs-5 mt-1 flex-shrink-0" />
                    <div>
                      <div className="small text-body">Specialization</div>
                      <div className="information-item fw-medium text-heading">
                        {clinic.system_service_category}
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {clinic.pincode && (
                <div className="col-md-6">
                  <div className="d-flex align-items-start gap-2">
                    <i className="ph ph-navigation-arrow fs-5 mt-1 flex-shrink-0" />
                    <div>
                      <div className="small text-body">Postal Code</div>
                      <div className="information-item fw-medium text-heading">{clinic.pincode}</div>
                    </div>
                  </div>
                </div>
              )}
              <div className="col-md-6">
                <div className="d-flex align-items-start gap-2">
                  <i className="ph ph-clock fs-5 mt-1 flex-shrink-0" />
                  <div>
                    <div className="small text-body">Slot Duration</div>
                    <div className="information-item fw-medium text-heading">
                      {clinic.time_slot || 15} Mins
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {gallery.length > 0 && (
            <div className="pt-3 border-top">
              <h5 className="fw-bold mb-3">Clinic Gallery</h5>
              <div className="row row-cols-2 row-cols-md-4 g-3 image-gallery">
                {gallery.map((imgUrl, idx) => (
                  <div key={`${clinic.id}-gal-${idx}`} className="col">
                    <div className="rounded overflow-hidden border bg-body">
                      <FallbackImg
                        src={imgUrl}
                        fallback="/img/default.webp"
                        alt={`${clinic.name} gallery ${idx + 1}`}
                        className="w-100 rounded"
                        style={{ height: 150, objectFit: "cover" }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "services" && (
        <div id="service-clinic" className="section-bg rounded p-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h5 className="fw-bold mb-0">Services ({services.length})</h5>
            <Link href={`/services?clinic_id=${clinic.id}`} className="btn btn-sm btn-link text-decoration-none">
              View All Services <i className="ph ph-arrow-right ms-1" />
            </Link>
          </div>
          {services.length === 0 ? (
            <div className="text-center py-5 text-body">No services available at this clinic yet.</div>
          ) : (
            <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-4">
              {services.map((s) => (
                <div key={s.id} className="col">
                  <ServiceCard service={s} currency={currency} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "doctors" && (
        <div id="doctors-clinic" className="section-bg rounded p-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h5 className="fw-bold mb-0">Doctors ({doctors.length})</h5>
            <Link href={`/doctors?clinic_id=${clinic.id}`} className="btn btn-sm btn-link text-decoration-none">
              View All Doctors <i className="ph ph-arrow-right ms-1" />
            </Link>
          </div>
          {doctors.length === 0 ? (
            <div className="text-center py-5 text-body">No doctors assigned to this clinic yet.</div>
          ) : (
            <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-4">
              {doctors.map((d) => (
                <div key={d.id} className="col">
                  <DoctorCard doctor={d} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

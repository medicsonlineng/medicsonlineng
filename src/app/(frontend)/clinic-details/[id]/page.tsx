import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEnrichedClinics, getEnrichedDoctors, getEnrichedServices } from "@/lib/frontend-data";
import { getPrimaryCurrency } from "@/lib/settings";
import { getRequestUserGeo } from "@/lib/server-geo";
import { Breadcrumb } from "@/components/frontend/Cards";
import { FallbackImg } from "@/components/common/FallbackImg";
import { ClinicDetailsTabsClient } from "@/components/frontend/ClinicDetailsTabsClient";
import { ClinicDetailsMapSection } from "@/components/frontend/ClinicDetailsMapSection";

export const dynamic = "force-dynamic";

function formatSessionTime(t?: unknown): string {
  const s = String(t || "").trim();
  if (!s) return "";
  return s.length >= 5 ? s.slice(0, 5) : s;
}

function parseSessionBreaks(raw: unknown): Array<{ start: string; end: string }> {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string" && raw.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  return list
    .map((item) => {
      const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      const start = formatSessionTime(rec.start_break || rec.start_time || rec.start);
      const end = formatSessionTime(rec.end_break || rec.end_time || rec.end);
      return start && end ? { start, end } : null;
    })
    .filter((b): b is { start: string; end: string } => Boolean(b));
}

export default async function ClinicDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lat?: string; lng?: string; loc?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const clinicId = Number(id);
  if (!Number.isFinite(clinicId) || clinicId <= 0) notFound();

  const userGeo = await getRequestUserGeo(sp);
  const [clinics, services, doctors, currency] = await Promise.all([
    getEnrichedClinics({ ids: [clinicId], includeDetails: true }),
    getEnrichedServices({ clinicId }),
    getEnrichedDoctors({ clinicId }),
    getPrimaryCurrency(),
  ]);

  const clinic = clinics[0];
  if (!clinic) notFound();

  const locationLine = [clinic.city_name, clinic.state_name, clinic.country_name]
    .filter((v) => typeof v === "string" && v.trim())
    .join(", ");

  return (
    <div>
      <Breadcrumb
        title={clinic.name}
        items={[
          { label: "Home", href: "/" },
          { label: "Clinics", href: "/clinics" },
          { label: clinic.name },
        ]}
      />
      <section className="section-spacing">
        <div className="container">
          <div className="row gy-4 align-items-start">
            {/* Left Sticky Clinic Profile + Clinic Sessions (matches PHP clinic_detail.blade.php col-lg-3) */}
            <div className="col-lg-4 col-xl-3">
              <div style={{ position: "sticky", top: 96 }}>
                <div className="clinic-details-box section-bg rounded overflow-hidden mb-4">
                  <div className="position-relative">
                    <FallbackImg
                      src={clinic.file_url}
                      fallback="/img/default.webp"
                      alt={clinic.name}
                      className="w-100 object-cover"
                      style={{ height: 220, objectFit: "cover" }}
                    />
                    {clinic.system_service_category && (
                      <span className="badge bg-primary position-absolute top-0 start-0 m-3">
                        {clinic.system_service_category}
                      </span>
                    )}
                  </div>
                  <div className="clinic-details-content">
                    {clinic.pincode && (
                      <div className="small text-primary fw-semibold mb-1">
                        PIN: {clinic.pincode}
                      </div>
                    )}
                    <h4 className="fw-bold mb-2">{clinic.name}</h4>
                    <p className="small text-body mb-3 d-flex align-items-start gap-2">
                      <i className="ph ph-map-pin text-primary mt-1 flex-shrink-0" />
                      <span>
                        {[clinic.address, locationLine].filter(Boolean).join(", ") || "Nigeria"}
                      </span>
                    </p>
                    <div className="d-flex flex-column gap-2 small mb-4">
                      {clinic.email && (
                        <div className="d-flex align-items-center gap-2">
                          <i className="ph ph-envelope text-primary flex-shrink-0" />
                          <a href={`mailto:${clinic.email}`} className="text-decoration-none text-break">
                            {clinic.email}
                          </a>
                        </div>
                      )}
                      {clinic.contact_number && (
                        <div className="d-flex align-items-center gap-2">
                          <i className="ph ph-phone text-primary flex-shrink-0" />
                          <a href={`tel:${clinic.contact_number}`} className="text-decoration-none">
                            {clinic.contact_number}
                          </a>
                        </div>
                      )}
                    </div>
                    <Link
                      href={`/book?clinic_id=${clinic.id}`}
                      className="btn btn-secondary w-100 fw-semibold"
                    >
                      Book Appointment
                    </Link>
                  </div>
                </div>

                <div className="clinic-details-box section-bg rounded p-4">
                  <h5 className="fw-bold mb-3 d-flex align-items-center gap-2">
                    <i className="ph ph-clock text-primary" />
                    <span>Clinic Session</span>
                  </h5>
                  {(clinic.sessions || []).length === 0 ? (
                    <div className="small text-body">Clinic schedule not specified.</div>
                  ) : (
                    <div>
                      {(clinic.sessions || []).map((s, idx) => {
                        const isClosed = Number(s.is_holiday) === 1;
                        const breaks = parseSessionBreaks(s.breaks);
                        return (
                          <div key={`${clinic.id}-sess-${idx}`} className="clinic-sessions-box">
                            <div className="d-flex justify-content-between align-items-center gap-2">
                              <span className="clinic-sessions-day text-capitalize text-heading">
                                {String(s.day || "")}
                              </span>
                              <span
                                className={
                                  isClosed
                                    ? "clinic-sessions-time text-danger fw-semibold"
                                    : "clinic-sessions-time fw-semibold"
                                }
                              >
                                {isClosed
                                  ? "Closed"
                                  : `${formatSessionTime(s.start_time)} - ${formatSessionTime(s.end_time)}`}
                              </span>
                            </div>
                            {!isClosed &&
                              breaks.map((b, bIdx) => (
                                <div key={bIdx} className="clinic-sessions-time break mt-1">
                                  Break: {b.start} - {b.end}
                                </div>
                              ))}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right 3-Tab Clinic Detail Panel (About Clinic / Services / Doctors) */}
            <div className="col-lg-8 col-xl-9">
              <ClinicDetailsTabsClient
                clinic={clinic}
                services={services}
                doctors={doctors}
                currency={currency}
              />
            </div>
          </div>

          {/* Interactive Clinic Location & Directions Map */}
          <div className="mt-4">
            <ClinicDetailsMapSection
              clinic={clinic}
              initialUserLat={userGeo?.lat}
              initialUserLng={userGeo?.lng}
              initialUserAddress={sp.loc || userGeo?.label || ""}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

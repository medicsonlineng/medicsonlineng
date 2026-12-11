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

function formatSessionTime12h(t?: unknown): string {
  const s = String(t || "").trim();
  if (!s) return "";
  const [hStr = "0", mStr = "00"] = s.split(":");
  const hNum = Number(hStr);
  if (!Number.isFinite(hNum)) return s.slice(0, 5);
  const period = hNum >= 12 ? "PM" : "AM";
  const h12 = hNum % 12 === 0 ? 12 : hNum % 12;
  return `${String(h12).padStart(2, "0")}:${mStr.slice(0, 2).padStart(2, "0")} ${period}`;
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
      const start = formatSessionTime12h(rec.start_break || rec.start_time || rec.start);
      const end = formatSessionTime12h(rec.end_break || rec.end_time || rec.end);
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

  const specialtyLabel =
    clinic.system_service_category && !/^\d+$/.test(clinic.system_service_category.trim())
      ? clinic.system_service_category
      : "";

  const bookAppointmentHref = services[0]
    ? `/booking/${services[0].id}?clinic_id=${clinic.id}`
    : `/quick-booking?clinic_id=${clinic.id}`;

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
      <div className="list-page section-spacing px-0">
        <div className="container">
          <div className="row">
            {/* Left Sidebar (matches PHP clinic_detail.blade.php col-lg-3 sticky on desktop, stacks cleanly on mobile) */}
            <div className="col-lg-3 kivi-clinic-sticky">
              <div className="clinic-details-box rounded section-bg overflow-hidden">
                <FallbackImg
                  src={clinic.file_url}
                  fallback="/img/default.webp"
                  alt={clinic.name}
                  className="w-100 doctor-details-img rounded-top"
                  style={{ objectFit: "cover" }}
                />
                <div className="clinic-details-content">
                  {specialtyLabel && (
                    <span className="fw-bold text-uppercase bg-primary-subtle text-primary badge rounded-pill">
                      {specialtyLabel}
                    </span>
                  )}
                  <h5 className="mb-0 mt-2 pt-1 line-count-2">{clinic.name}</h5>
                  <div className="mt-3">
                    <Link
                      href={bookAppointmentHref}
                      className="btn btn-secondary w-100 fw-semibold d-inline-flex align-items-center justify-content-center gap-2"
                    >
                      <i className="ph ph-calendar-plus" />
                      <span>Book Appointment</span>
                    </Link>
                  </div>
                </div>
              </div>

              <div className="mt-4 mt-lg-5 pt-2">
                <h6 className="pb-1">Clinic Session</h6>
                <div className="p-3 section-bg rounded">
                  {(clinic.sessions || []).length === 0 ? (
                    <div className="small text-body">Clinic schedule not specified.</div>
                  ) : (
                    <div>
                      {(clinic.sessions || []).map((s, idx) => {
                        const isHoliday = Number(s.is_holiday) === 1;
                        const breaks = parseSessionBreaks(s.breaks);
                        return (
                          <div key={`${clinic.id}-sess-${idx}`} className="clinic-sessions-box">
                            <div className="d-flex justify-content-between align-items-center gap-2">
                              <p className="m-0 clinic-sessions-day text-capitalize">
                                {String(s.day || "")}:
                              </p>
                              <span
                                className={
                                  isHoliday
                                    ? "clinic-sessions-time fw-medium text-heading"
                                    : "clinic-sessions-time fw-semibold"
                                }
                              >
                                {isHoliday
                                  ? "Unavailable"
                                  : `${formatSessionTime12h(s.start_time)} - ${formatSessionTime12h(s.end_time)}`}
                              </span>
                            </div>
                            {!isHoliday &&
                              breaks.map((b, bIdx) => (
                                <div key={bIdx} className="clinic-sessions-box mt-2">
                                  <div className="d-flex justify-content-between align-items-center gap-2">
                                    <p className="m-0 clinic-sessions-day">Break:</p>
                                    <span className="clinic-sessions-time break fw-medium">
                                      {b.start} - {b.end}
                                    </span>
                                  </div>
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

            {/* Right Tabbed Detail Area (matches PHP col-lg-9 mt-lg-0 mt-5) */}
            <div className="col-lg-9 mt-lg-0 mt-5">
              <ClinicDetailsTabsClient
                clinic={clinic}
                services={services}
                doctors={doctors}
                currency={currency}
              />
            </div>
          </div>

          {/* Clinic Location & Directions Map */}
          <div className="mt-5">
            <ClinicDetailsMapSection
              clinic={clinic}
              initialUserLat={userGeo?.lat}
              initialUserLng={userGeo?.lng}
              initialUserAddress={sp.loc || userGeo?.label || ""}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

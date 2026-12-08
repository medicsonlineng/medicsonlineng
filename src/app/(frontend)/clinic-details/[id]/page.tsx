import React from "react";
import { notFound } from "next/navigation";
import { getEnrichedClinics, getEnrichedDoctors, getEnrichedServices } from "@/lib/frontend-data";
import { getPrimaryCurrency } from "@/lib/settings";
import { Breadcrumb, DoctorCard, ServiceCard } from "@/components/frontend/Cards";
import { ClinicDetailsMapSection } from "@/components/frontend/ClinicDetailsMapSection";

export const dynamic = "force-dynamic";

export default async function ClinicDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lat?: string; lng?: string; loc?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const clinicId = Number(id);
  const userLat = sp.lat !== undefined && sp.lat !== "" ? Number(sp.lat) : undefined;
  const userLng = sp.lng !== undefined && sp.lng !== "" ? Number(sp.lng) : undefined;
  const [clinics, services, doctors, currency] = await Promise.all([
    getEnrichedClinics({ ids: [clinicId], includeDetails: true }),
    getEnrichedServices({ clinicId }),
    getEnrichedDoctors({ clinicId }),
    getPrimaryCurrency(),
  ]);

  const clinic = clinics[0];
  if (!clinic) notFound();

  return (
    <div>
      <Breadcrumb
        title={clinic.name}
        items={[{ label: "Clinics", href: "/clinics" }, { label: clinic.name }]}
      />
      <section className="section-spacing">
        <div className="container">
          <div className="row g-4">
            <div className="col-lg-5">
              <img
                src={clinic.file_url}
                alt={clinic.name}
                className="w-100 rounded shadow-sm"
                style={{ maxHeight: 340, objectFit: "cover" }}
              />
            </div>
            <div className="col-lg-7">
              <div className="section-bg rounded p-4 h-100">
                <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                  <span className="badge bg-success px-3 py-2">OPEN</span>
                  {clinic.system_service_category && !/^\d+$/.test(clinic.system_service_category.trim()) && (
                    <span className="badge bg-primary-subtle text-primary px-3 py-2">
                      {clinic.system_service_category}
                    </span>
                  )}
                </div>
                <h3 className="fw-bold mb-3">{clinic.name}</h3>
                <p className="text-body mb-4">{clinic.description}</p>

                <div className="d-flex flex-column gap-2 mb-4 font-size-14">
                  <div>
                    <i className="ph ph-map-pin-line text-primary me-2" />
                    {[clinic.address, clinic.city_name, clinic.state_name, clinic.country_name, clinic.pincode]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                  {clinic.contact_number && (
                    <div>
                      <i className="ph ph-phone-call text-primary me-2" />
                      <a href={`tel:${clinic.contact_number}`}>{clinic.contact_number}</a>
                    </div>
                  )}
                  {clinic.email && (
                    <div>
                      <i className="ph ph-envelope-simple text-primary me-2" />
                      <a href={`mailto:${clinic.email}`}>{clinic.email}</a>
                    </div>
                  )}
                </div>

                {clinic.sessions && clinic.sessions.length > 0 && (
                  <div>
                    <h6 className="fw-semibold mb-2">Clinic Hours</h6>
                    <div className="row row-cols-2 row-cols-sm-3 g-2 font-size-13">
                      {clinic.sessions.map((s, idx) => (
                        <div key={idx} className="col">
                          <div className="bg-body rounded p-2">
                            <div className="clinic-sessions-day text-capitalize">{String(s.day || "")}</div>
                            <div className={Number(s.is_holiday) === 1 ? "text-danger clinic-sessions-time fw-medium" : "clinic-sessions-time fw-semibold"}>
                              {Number(s.is_holiday) === 1
                                ? "Closed"
                                : `${String(s.start_time || "").slice(0, 5)} - ${String(s.end_time || "").slice(0, 5)}`}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {services.length > 0 && (
            <div className="mt-5">
              <h4 className="fw-semibold mb-4">Services at {clinic.name}</h4>
              <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
                {services.map((s) => (
                  <div key={s.id} className="col">
                    <ServiceCard service={s} currency={currency} hideClinicInfo />
                  </div>
                ))}
              </div>
            </div>
          )}

          {doctors.length > 0 && (
            <div className="mt-5">
              <h4 className="fw-semibold mb-4">Doctors at {clinic.name}</h4>
              <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
                {doctors.map((d) => (
                  <div key={d.id} className="col">
                    <DoctorCard doctor={d} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Exact Map Section at Bottom Just Above Footer */}
          <ClinicDetailsMapSection
            clinic={clinic}
            initialUserLat={userLat}
            initialUserLng={userLng}
            initialUserAddress={sp.loc || ""}
          />
        </div>
      </section>
    </div>
  );
}

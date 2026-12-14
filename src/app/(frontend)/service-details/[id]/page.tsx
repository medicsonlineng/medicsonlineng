import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEnrichedClinics, getEnrichedDoctors, getEnrichedServices } from "@/lib/frontend-data";
import { formatCurrencyAmount, getPrimaryCurrency } from "@/lib/settings";
import { getRequestUserGeo } from "@/lib/server-geo";
import { sortClinicsByDistance } from "@/lib/location";
import { Breadcrumb, ClinicCard, DoctorCard } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function ServiceDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const serviceId = Number(id);
  const [services, clinicsRaw, doctors, currency, userGeo] = await Promise.all([
    getEnrichedServices({ ids: [serviceId] }),
    getEnrichedClinics({ serviceId }),
    getEnrichedDoctors({ serviceId }),
    getPrimaryCurrency(),
    getRequestUserGeo(),
  ]);

  const service = services[0];
  if (!service) notFound();

  const clinics = userGeo ? sortClinicsByDistance(clinicsRaw, userGeo.lat, userGeo.lng) : clinicsRaw;

  const fmt = (n: number) => formatCurrencyAmount(n, currency);

  return (
    <div>
      <Breadcrumb
        title={service.name}
        items={[{ label: "Services", href: "/services" }, { label: service.name }]}
      />
      <section className="section-spacing">
        <div className="container">
          <div className="row g-4">
            <div className="col-lg-5">
              <img
                src={service.file_url}
                alt={service.name}
                className="w-100 rounded shadow-sm"
                style={{ maxHeight: 360, objectFit: "cover" }}
              />
            </div>
            <div className="col-lg-7">
              <div className="section-bg rounded p-4 h-100">
                <div className="d-flex flex-wrap gap-2 mb-3">
                  {service.category_name && (
                    <span className="badge bg-primary-subtle text-primary px-3 py-2">{service.category_name}</span>
                  )}
                  <span className="badge bg-info-subtle text-info px-3 py-2 text-capitalize">
                    {service.is_video_consultancy === 1 ? "Video Consultancy (Telemed)" : "In-Clinic Visit"}
                  </span>
                  {service.is_enable_advance_payment === 1 && (
                    <span className="badge bg-warning-subtle text-warning px-3 py-2">
                      Advance Payment: {service.advance_payment_amount}%
                    </span>
                  )}
                </div>

                <h3 className="fw-bold mb-3">{service.name}</h3>
                <p className="text-body mb-4">{service.description || "Comprehensive specialist consultation and evaluation."}</p>

                <div className="d-flex flex-wrap align-items-center gap-4 mb-4">
                  <div>
                    <small className="text-muted d-block">Price</small>
                    <h4 className="text-secondary fw-bold mb-0">{fmt(service.payable_amount)}</h4>
                  </div>
                  <div>
                    <small className="text-muted d-block">Duration</small>
                    <h5 className="mb-0">{service.duration_min} Minutes</h5>
                  </div>
                  <div>
                    <small className="text-muted d-block">Available Clinics</small>
                    <h5 className="mb-0">{clinics.length}</h5>
                  </div>
                </div>

                <Link href={`/booking/${service.id}`} className="btn btn-secondary btn-lg px-5">
                  <i className="ph ph-calendar-plus me-2" /> Book Appointment Now
                </Link>
              </div>
            </div>
          </div>

          {clinics.length > 0 && (
            <div id="available-clinics" className="mt-5">
              <h4 className="fw-semibold mb-4">Available At Clinics</h4>
              <div className="row row-cols-1 row-cols-md-3 g-4">
                {clinics.map((c) => (
                  <div key={c.id} className="col">
                    <ClinicCard clinic={c} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {doctors.length > 0 && (
            <div className="mt-5">
              <h4 className="fw-semibold mb-4">Specialists Offering This Service</h4>
              <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
                {doctors.map((d) => (
                  <div key={d.id} className="col">
                    <DoctorCard doctor={d} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

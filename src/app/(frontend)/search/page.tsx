import React from "react";
import { getEnrichedClinics, getEnrichedDoctors, getEnrichedServices } from "@/lib/frontend-data";
import { getPrimaryCurrency } from "@/lib/settings";
import { Breadcrumb, ClinicCard, DoctorCard, ServiceCard } from "@/components/frontend/Cards";
import { getServerUserLocation } from "@/lib/server-location";
import { sortClinicsByDistance, sortServicesByDistance } from "@/lib/location";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ query?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.query || "").trim();

  const [rawServices, rawClinics, doctors, currency, userLoc] = await Promise.all([
    getEnrichedServices({ search: q, limit: 40 }),
    getEnrichedClinics({ search: q, limit: 30 }),
    getEnrichedDoctors({ search: q, limit: 8 }),
    getPrimaryCurrency(),
    getServerUserLocation(),
  ]);

  const services = userLoc
    ? sortServicesByDistance(rawServices, userLoc.lat, userLoc.lng).slice(0, 12)
    : rawServices.slice(0, 12);
  const clinics = userLoc
    ? sortClinicsByDistance(rawClinics, userLoc.lat, userLoc.lng).slice(0, 9)
    : rawClinics.slice(0, 9);

  const total = services.length + clinics.length + doctors.length;

  return (
    <div>
      <Breadcrumb title={q ? `Search Results for "${q}"` : "Search"} />
      <section className="section-spacing">
        <div className="container">
          <form method="GET" action="/search" className="section-bg rounded p-3 mb-5">
            <div className="input-group">
              <input
                type="text"
                name="query"
                defaultValue={q}
                className="form-control bg-body border-0"
                placeholder="Search doctors, clinics, or services..."
              />
              <button type="submit" className="btn btn-primary px-4">Search</button>
            </div>
          </form>

          {total === 0 && (
            <div className="text-center py-5 text-muted">
              No matching clinics, doctors, or services found.
            </div>
          )}

          {services.length > 0 && (
            <div className="mb-5">
              <h4 className="fw-semibold mb-3">Services ({services.length})</h4>
              <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
                {services.map((s) => (
                  <div key={s.id} className="col"><ServiceCard service={s} currency={currency} /></div>
                ))}
              </div>
            </div>
          )}

          {clinics.length > 0 && (
            <div className="mb-5">
              <h4 className="fw-semibold mb-3">Clinics ({clinics.length})</h4>
              <div className="row row-cols-1 row-cols-md-3 g-4">
                {clinics.map((c) => (
                  <div key={c.id} className="col"><ClinicCard clinic={c} /></div>
                ))}
              </div>
            </div>
          )}

          {doctors.length > 0 && (
            <div>
              <h4 className="fw-semibold mb-3">Doctors ({doctors.length})</h4>
              <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
                {doctors.map((d) => (
                  <div key={d.id} className="col"><DoctorCard doctor={d} /></div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

import React from "react";
import Link from "next/link";
import { getEnrichedClinics, getEnrichedDoctors } from "@/lib/frontend-data";
import { Breadcrumb, DoctorCard } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function DoctorsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; clinic_id?: string }>;
}) {
  const sp = await searchParams;
  const clinicId = sp.clinic_id ? Number(sp.clinic_id) : undefined;
  const [doctors, clinics] = await Promise.all([
    getEnrichedDoctors({ search: sp.search, clinicId }),
    getEnrichedClinics(),
  ]);

  return (
    <div>
      <Breadcrumb title="Doctors" />
      <section className="section-spacing">
        <div className="container">
          <form method="GET" action="/doctors" className="section-bg rounded p-3 mb-4">
            <div className="row g-3">
              <div className="col-md-5">
                <input
                  type="text"
                  name="search"
                  defaultValue={sp.search || ""}
                  className="form-control bg-body border-0"
                  placeholder="Search doctor name or specialty..."
                />
              </div>
              <div className="col-md-4">
                <select name="clinic_id" defaultValue={sp.clinic_id || ""} className="form-select bg-body border-0">
                  <option value="">All Clinics</option>
                  {clinics.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-3 d-flex gap-2">
                <button type="submit" className="btn btn-primary flex-grow-1">Filter</button>
                <Link href="/doctors" className="btn btn-light">Reset</Link>
              </div>
            </div>
          </form>

          <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
            {doctors.map((d) => (
              <div key={d.id} className="col">
                <DoctorCard doctor={d} />
              </div>
            ))}
          </div>
          {doctors.length === 0 && (
            <div className="text-center py-5 text-muted">No doctors found.</div>
          )}
        </div>
      </section>
    </div>
  );
}

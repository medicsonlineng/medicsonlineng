import React from "react";
import Link from "next/link";
import { getEnrichedClinics } from "@/lib/frontend-data";
import { Breadcrumb, ClinicCard } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function ClinicsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const sp = await searchParams;
  const clinics = await getEnrichedClinics({ search: sp.search });

  return (
    <div>
      <Breadcrumb title="Clinics" />
      <section className="section-spacing">
        <div className="container">
          <form method="GET" action="/clinics" className="section-bg rounded p-3 mb-4">
            <div className="row g-3">
              <div className="col-md-9">
                <input
                  type="text"
                  name="search"
                  defaultValue={sp.search || ""}
                  className="form-control bg-body border-0"
                  placeholder="Search clinics by name, address, or specialty..."
                />
              </div>
              <div className="col-md-3 d-flex gap-2">
                <button type="submit" className="btn btn-primary flex-grow-1">Search</button>
                <Link href="/clinics" className="btn btn-light">Reset</Link>
              </div>
            </div>
          </form>

          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
            {clinics.map((c) => (
              <div key={c.id} className="col">
                <ClinicCard clinic={c} />
              </div>
            ))}
          </div>
          {clinics.length === 0 && (
            <div className="text-center py-5 text-muted">No clinics found.</div>
          )}
        </div>
      </section>
    </div>
  );
}

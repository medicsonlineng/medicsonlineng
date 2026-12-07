import React from "react";
import Link from "next/link";
import { getEnrichedCategories, getEnrichedClinics, getEnrichedServices } from "@/lib/frontend-data";
import { getPrimaryCurrency } from "@/lib/settings";
import { Breadcrumb, ServiceCard } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ category_id?: string; clinic_id?: string; type?: string; search?: string }>;
}) {
  const sp = await searchParams;
  const categoryId = sp.category_id ? Number(sp.category_id) : undefined;
  const clinicId = sp.clinic_id ? Number(sp.clinic_id) : undefined;

  const [services, categories, clinics, currency] = await Promise.all([
    getEnrichedServices({ categoryId, clinicId, type: sp.type, search: sp.search }),
    getEnrichedCategories(),
    getEnrichedClinics(),
    getPrimaryCurrency(),
  ]);

  return (
    <div>
      <Breadcrumb title="Services" />
      <section className="section-spacing">
        <div className="container">
          <form method="GET" action="/services" className="section-bg rounded p-3 mb-4">
            <div className="row g-3 align-items-center">
              <div className="col-md-3">
                <input
                  type="text"
                  name="search"
                  defaultValue={sp.search || ""}
                  className="form-control bg-body border-0"
                  placeholder="Search services..."
                />
              </div>
              <div className="col-md-3">
                <select name="category_id" defaultValue={sp.category_id || ""} className="form-select bg-body border-0">
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <select name="clinic_id" defaultValue={sp.clinic_id || ""} className="form-select bg-body border-0">
                  <option value="">All Clinics</option>
                  {clinics.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-3 d-flex gap-2">
                <button type="submit" className="btn btn-primary flex-grow-1">Filter</button>
                <Link href="/services" className="btn btn-light">Reset</Link>
              </div>
            </div>
          </form>

          <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
            {services.map((svc) => (
              <div key={svc.id} className="col">
                <ServiceCard service={svc} currency={currency} />
              </div>
            ))}
          </div>
          {services.length === 0 && (
            <div className="text-center py-5 text-muted">No matching services found.</div>
          )}
        </div>
      </section>
    </div>
  );
}

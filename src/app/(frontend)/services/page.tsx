import React from "react";
import { getEnrichedCategories, getEnrichedClinics, getEnrichedServices } from "@/lib/frontend-data";
import { getPrimaryCurrency } from "@/lib/settings";
import { Breadcrumb, ServiceCard } from "@/components/frontend/Cards";
import { ServicesFilterBar } from "@/components/frontend/ServicesFilterBar";
import { getServerUserLocation } from "@/lib/server-location";
import { sortClinicsByDistance, sortServicesByDistance } from "@/lib/location";

export const dynamic = "force-dynamic";

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{
    category_id?: string;
    clinic_id?: string;
    type?: string;
    search?: string;
    lat?: string;
    lng?: string;
    loc?: string;
  }>;
}) {
  const sp = await searchParams;
  const categoryId = sp.category_id ? Number(sp.category_id) : undefined;
  const clinicId = sp.clinic_id ? Number(sp.clinic_id) : undefined;

  const [rawServices, categories, rawClinics, currency, userLoc] = await Promise.all([
    getEnrichedServices({ categoryId, clinicId, type: sp.type, search: sp.search }),
    getEnrichedCategories(),
    getEnrichedClinics(),
    getPrimaryCurrency(),
    getServerUserLocation(sp),
  ]);

  const services = userLoc
    ? sortServicesByDistance(rawServices, userLoc.lat, userLoc.lng)
    : rawServices;
  const clinics = userLoc
    ? sortClinicsByDistance(rawClinics, userLoc.lat, userLoc.lng)
    : rawClinics;

  return (
    <div>
      <Breadcrumb title="Services" />
      <section className="section-spacing">
        <div className="container">
          <ServicesFilterBar
            categories={categories}
            clinics={clinics}
            initialCategoryId={sp.category_id || ""}
            initialClinicId={sp.clinic_id || ""}
            initialType={sp.type || ""}
            initialSearch={sp.search || ""}
            initialLat={userLoc ? String(userLoc.lat) : ""}
            initialLng={userLoc ? String(userLoc.lng) : ""}
            initialLoc={userLoc?.label || ""}
          />

          {userLoc && services.length > 0 && (
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 px-3 py-2 rounded section-bg font-size-13">
              <span className="d-inline-flex align-items-center gap-2 text-body">
                <i className="ph ph-navigation-arrow text-primary" />
                Showing services from hospitals nearest to <strong>{userLoc.label}</strong> first
              </span>
            </div>
          )}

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

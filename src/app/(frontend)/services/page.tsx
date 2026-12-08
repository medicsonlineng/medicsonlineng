import React from "react";
import { getEnrichedCategories, getEnrichedClinics, getEnrichedServices } from "@/lib/frontend-data";
import { getPrimaryCurrency } from "@/lib/settings";
import { getRequestUserGeo } from "@/lib/server-geo";
import { Breadcrumb, ServiceCard } from "@/components/frontend/Cards";
import { ServicesFilterBar } from "@/components/frontend/ServicesFilterBar";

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
  const userGeo = await getRequestUserGeo(sp);

  const [services, categories, clinics, currency] = await Promise.all([
    getEnrichedServices({
      categoryId,
      clinicId,
      type: sp.type,
      search: sp.search,
      userLat: userGeo?.lat,
      userLng: userGeo?.lng,
    }),
    getEnrichedCategories(),
    getEnrichedClinics({
      lat: userGeo?.lat,
      lng: userGeo?.lng,
    }),
    getPrimaryCurrency(),
  ]);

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
            hasUserGeo={Boolean(userGeo)}
            userLocationLabel={userGeo?.label || ""}
            userGeoSource={userGeo?.source || ""}
          />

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

import React from "react";
import { getEnrichedClinics, getLocationFilterOptions } from "@/lib/frontend-data";
import { Breadcrumb, ClinicCard } from "@/components/frontend/Cards";
import { ClinicsFilterBar } from "@/components/frontend/ClinicsFilterBar";

export const dynamic = "force-dynamic";

export default async function ClinicsPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    lat?: string;
    lng?: string;
    radius?: string;
    city_id?: string;
    state_id?: string;
  }>;
}) {
  const sp = await searchParams;
  const lat = sp.lat !== undefined && sp.lat !== "" ? Number(sp.lat) : undefined;
  const lng = sp.lng !== undefined && sp.lng !== "" ? Number(sp.lng) : undefined;
  const radiusKm = sp.radius !== undefined && sp.radius !== "" ? Number(sp.radius) : undefined;
  const cityId = sp.city_id ? Number(sp.city_id) : undefined;
  const stateId = sp.state_id ? Number(sp.state_id) : undefined;

  const [clinics, locOpts] = await Promise.all([
    getEnrichedClinics({
      search: sp.search,
      cityId,
      stateId,
      lat: Number.isFinite(lat) ? lat : undefined,
      lng: Number.isFinite(lng) ? lng : undefined,
      radiusKm: Number.isFinite(radiusKm) && radiusKm ? radiusKm : undefined,
    }),
    getLocationFilterOptions(),
  ]);

  return (
    <div>
      <Breadcrumb title="Clinics & Hospitals" />
      <section className="section-spacing">
        <div className="container">
          <ClinicsFilterBar
            initialSearch={sp.search || ""}
            initialLat={sp.lat || ""}
            initialLng={sp.lng || ""}
            initialRadius={sp.radius || ""}
            initialCityId={sp.city_id || ""}
            initialStateId={sp.state_id || ""}
            states={locOpts.states}
            cities={locOpts.cities}
          />

          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
            {clinics.map((c) => (
              <div key={c.id} className="col">
                <ClinicCard clinic={c} />
              </div>
            ))}
          </div>
          {clinics.length === 0 && (
            <div className="text-center py-5 text-muted">
              No clinics found matching your filter criteria.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

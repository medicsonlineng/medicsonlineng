import React from "react";
import { getEnrichedClinics, getLocationFilterOptions } from "@/lib/frontend-data";
import { Breadcrumb } from "@/components/frontend/Cards";
import { ClinicsFilterBar, ClinicsExplorerClient } from "@/components/frontend/ClinicsFilterBar";

export const dynamic = "force-dynamic";

export default async function ClinicsPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    loc?: string;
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
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng);

  const [clinics, locOpts] = await Promise.all([
    getEnrichedClinics({
      search: sp.search,
      cityId,
      stateId,
      lat: hasGeo ? lat : undefined,
      lng: hasGeo ? lng : undefined,
      radiusKm: Number.isFinite(radiusKm) && radiusKm && radiusKm > 0 ? radiusKm : undefined,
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
            initialLocAddress={sp.loc || ""}
            initialLat={sp.lat || ""}
            initialLng={sp.lng || ""}
            initialRadius={sp.radius || ""}
            initialCityId={sp.city_id || ""}
            initialStateId={sp.state_id || ""}
            states={locOpts.states}
            cities={locOpts.cities}
          />

          <ClinicsExplorerClient
            clinics={clinics}
            userLat={hasGeo ? lat : undefined}
            userLng={hasGeo ? lng : undefined}
            userAddress={sp.loc || ""}
            radiusKm={Number.isFinite(radiusKm) && radiusKm ? radiusKm : undefined}
            hasGeo={hasGeo}
          />
        </div>
      </section>
    </div>
  );
}

import React from "react";
import { getEnrichedClinics, getLocationFilterOptions } from "@/lib/frontend-data";
import { getRequestUserGeo } from "@/lib/server-geo";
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
  const explicitLat = sp.lat !== undefined && sp.lat !== "" ? Number(sp.lat) : undefined;
  const explicitLng = sp.lng !== undefined && sp.lng !== "" ? Number(sp.lng) : undefined;
  const hasExplicitGeo = Number.isFinite(explicitLat) && Number.isFinite(explicitLng);
  const silentGeo = !hasExplicitGeo ? await getRequestUserGeo(sp) : null;
  const effectiveLat = hasExplicitGeo ? explicitLat : silentGeo?.lat;
  const effectiveLng = hasExplicitGeo ? explicitLng : silentGeo?.lng;
  const radiusKm =
    hasExplicitGeo && sp.radius !== undefined && sp.radius !== "" ? Number(sp.radius) : undefined;
  const cityId = sp.city_id ? Number(sp.city_id) : undefined;
  const stateId = sp.state_id ? Number(sp.state_id) : undefined;

  const [clinics, locOpts] = await Promise.all([
    getEnrichedClinics({
      search: sp.search,
      cityId,
      stateId,
      lat: effectiveLat,
      lng: effectiveLng,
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
            userLat={effectiveLat}
            userLng={effectiveLng}
            userAddress={sp.loc || silentGeo?.label || ""}
            radiusKm={Number.isFinite(radiusKm) && radiusKm ? radiusKm : undefined}
            hasGeo={hasExplicitGeo}
          />
        </div>
      </section>
    </div>
  );
}

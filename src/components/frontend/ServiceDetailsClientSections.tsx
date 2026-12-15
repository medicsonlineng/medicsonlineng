"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { EnrichedClinic } from "@/lib/frontend-data";
import { readUserGeoClient } from "@/lib/geo-cookie";
import { sortClinicsByDistance } from "@/lib/location";
import { ClinicCard } from "@/components/frontend/Cards";

function useGeoSortedClinics(clinics: EnrichedClinic[]): EnrichedClinic[] {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    const saved = readUserGeoClient();
    if (saved) {
      setCoords({ lat: saved.lat, lng: saved.lng });
    }
  }, []);

  return useMemo(() => {
    if (!coords) return clinics;
    return sortClinicsByDistance(clinics, coords.lat, coords.lng);
  }, [clinics, coords]);
}

export function ServiceDetailsBookButton({
  serviceId,
  clinics,
}: {
  serviceId: number;
  clinics: EnrichedClinic[];
}) {
  const sortedClinics = useGeoSortedClinics(clinics);
  const nearestClinicId = sortedClinics[0]?.id;
  const href = nearestClinicId ? `/booking/${serviceId}?clinic_id=${nearestClinicId}` : `/booking/${serviceId}`;

  return (
    <Link href={href} prefetch={false} className="btn btn-secondary btn-lg px-5">
      <i className="ph ph-calendar-plus me-2" /> Book Appointment Now
    </Link>
  );
}

export function ServiceDetailsClinicsGrid({ clinics }: { clinics: EnrichedClinic[] }) {
  const sortedClinics = useGeoSortedClinics(clinics);
  if (sortedClinics.length === 0) return null;

  return (
    <div id="available-clinics" className="mt-5">
      <h4 className="fw-semibold mb-4">Available At Clinics</h4>
      <div className="row row-cols-1 row-cols-md-3 g-4">
        {sortedClinics.map((c) => (
          <div key={c.id} className="col">
            <ClinicCard clinic={c} />
          </div>
        ))}
      </div>
    </div>
  );
}

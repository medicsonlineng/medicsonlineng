"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { EnrichedClinic, EnrichedService } from "@/lib/frontend-data";
import type { PrimaryCurrencyInfo } from "@/lib/currency";
import { readUserGeoClient } from "@/lib/geo-cookie";
import { sortClinicsByDistance, sortServicesByDistance } from "@/lib/location";
import { ClinicCard, ServiceCard } from "@/components/frontend/Cards";

function useSavedGeoCoords(): { lat: number; lng: number } | null {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    const saved = readUserGeoClient();
    if (saved) setCoords({ lat: saved.lat, lng: saved.lng });
  }, []);
  return coords;
}

export function DoctorDetailsBookButton({
  doctorId,
  services,
}: {
  doctorId: number;
  services: EnrichedService[];
}) {
  const coords = useSavedGeoCoords();
  const sortedServices = useMemo(
    () => (coords ? sortServicesByDistance(services, coords.lat, coords.lng) : services),
    [services, coords]
  );
  const firstService = sortedServices[0];
  if (!firstService) return null;

  return (
    <Link href={`/booking/${firstService.id}?doctor_id=${doctorId}`} className="btn btn-secondary px-4">
      <i className="ph ph-calendar-plus me-2" /> Book Consultation
    </Link>
  );
}

export function DoctorDetailsServicesGrid({
  services,
  currency,
}: {
  services: EnrichedService[];
  currency: PrimaryCurrencyInfo;
}) {
  const coords = useSavedGeoCoords();
  const sortedServices = useMemo(
    () => (coords ? sortServicesByDistance(services, coords.lat, coords.lng) : services),
    [services, coords]
  );
  if (sortedServices.length === 0) return null;

  return (
    <div className="mb-5">
      <h4 className="fw-semibold mb-4">Services Provided</h4>
      <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
        {sortedServices.map((s) => (
          <div key={s.id} className="col">
            <ServiceCard service={s} currency={currency} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DoctorDetailsClinicsGrid({ clinics }: { clinics: EnrichedClinic[] }) {
  const coords = useSavedGeoCoords();
  const sortedClinics = useMemo(
    () => (coords ? sortClinicsByDistance(clinics, coords.lat, coords.lng) : clinics),
    [clinics, coords]
  );
  if (sortedClinics.length === 0) return null;

  return (
    <div className="mb-5">
      <h4 className="fw-semibold mb-4">Practicing Clinics</h4>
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

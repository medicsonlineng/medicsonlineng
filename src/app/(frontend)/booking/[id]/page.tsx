import React from "react";
import { notFound } from "next/navigation";
import { getEnrichedClinics, getEnrichedDoctors, getEnrichedServices } from "@/lib/frontend-data";
import { getRequestUserGeo } from "@/lib/server-geo";
import { sortClinicsByDistance } from "@/lib/location";
import { Breadcrumb } from "@/components/frontend/Cards";
import { BookingWizardClient } from "@/components/frontend/BookingWizardClient";
import { getBookingSlotBundlesForService } from "@/lib/pricing";

export const dynamic = "force-dynamic";

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    clinic_id?: string;
    doctor_id?: string;
    date?: string;
    slot?: string;
    step?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const serviceId = Number(id);

  const [services, clinics, doctors, userGeo] = await Promise.all([
    getEnrichedServices({ ids: [serviceId] }),
    getEnrichedClinics({ serviceId }),
    getEnrichedDoctors({ serviceId }),
    getRequestUserGeo(),
  ]);

  const service = services[0];
  if (!service) notFound();

  // Fallback to all active clinics/doctors if service mapping table is sparse
  const rawClinics = clinics.length > 0 ? clinics : await getEnrichedClinics({ limit: 20 });
  const finalClinics = userGeo ? sortClinicsByDistance(rawClinics, userGeo.lat, userGeo.lng) : rawClinics;
  const finalDoctors = doctors.length > 0 ? doctors : await getEnrichedDoctors({ limit: 20 });

  const slotBundleData = await getBookingSlotBundlesForService({
    serviceId: service.id,
    clinicIds: finalClinics.map((c) => c.id),
    doctorIds: finalDoctors.map((d) => d.doctor_id),
  });

  return (
    <div>
      <Breadcrumb
        title="Book Appointment"
        items={[
          { label: "Services", href: "/services" },
          { label: service.name, href: `/service-details/${service.id}` },
          { label: "Booking" },
        ]}
      />
      <BookingWizardClient
        service={service}
        clinics={finalClinics}
        doctors={finalDoctors}
        initialClinicId={sp.clinic_id ? Number(sp.clinic_id) : undefined}
        initialDoctorId={sp.doctor_id ? Number(sp.doctor_id) : undefined}
        initialDate={sp.date}
        initialSlot={sp.slot}
        initialStep={sp.step !== undefined ? Number(sp.step) : undefined}
        initialTodayStr={slotBundleData.todayStr}
        initialSlotBundles={slotBundleData.bundles}
      />
    </div>
  );
}

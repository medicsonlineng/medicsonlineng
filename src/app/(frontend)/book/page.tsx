import { redirect } from "next/navigation";
import { getEnrichedServices } from "@/lib/frontend-data";

export const dynamic = "force-dynamic";

/**
 * Compatibility redirect for `/book?clinic_id=...` -> `/booking/[serviceId]?clinic_id=...`
 * (or `/quick-booking` when no clinic/service ID is matched).
 */
export default async function LegacyBookRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ clinic_id?: string; service_id?: string; doctor_id?: string }>;
}) {
  const sp = await searchParams;
  const clinicId = Number(sp.clinic_id || 0);
  const serviceId = Number(sp.service_id || 0);
  const doctorId = Number(sp.doctor_id || 0);

  const buildQuery = () => {
    const qs = new URLSearchParams();
    if (clinicId > 0) qs.set("clinic_id", String(clinicId));
    if (doctorId > 0) qs.set("doctor_id", String(doctorId));
    const s = qs.toString();
    return s ? `?${s}` : "";
  };

  if (serviceId > 0) {
    redirect(`/booking/${serviceId}${buildQuery()}`);
  }

  if (clinicId > 0) {
    const clinicServices = await getEnrichedServices({ clinicId, limit: 1 });
    if (clinicServices[0]) {
      redirect(`/booking/${clinicServices[0].id}${buildQuery()}`);
    }
    redirect(`/quick-booking?clinic_id=${clinicId}`);
  }

  redirect("/quick-booking");
}

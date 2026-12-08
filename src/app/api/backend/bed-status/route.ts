import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { hasResourcePermission, resolveTenantScope } from "@/lib/rbac";
import { getPrimaryCurrency } from "@/lib/settings";
import { BedMaster, BedType, BedAllocation, Clinic, User } from "@/models";

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(session, "bed-master", "view")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const scope = await resolveTenantScope(session);
  const sp = request.nextUrl.searchParams;
  const clinicId = Number(sp.get("clinic_id") || 0);
  const bedTypeId = Number(sp.get("bed_type_id") || 0);
  const filterState = sp.get("state") || ""; // available | occupied | maintenance

  const bedQuery: Record<string, unknown> = { deleted_at: null };
  const clinicFilter: Record<string, unknown> = { deleted_at: null };
  if (!scope.isSuperAdmin || !scope.multiVendorEnabled) {
    const allowedClinics = scope.clinicIds.length ? scope.clinicIds : [-1];
    clinicFilter.id = { $in: allowedClinics };
    bedQuery.clinic_id = clinicId
      ? allowedClinics.includes(clinicId)
        ? clinicId
        : -1
      : { $in: allowedClinics };
  } else if (clinicId) {
    bedQuery.clinic_id = clinicId;
  }
  if (bedTypeId) bedQuery.bed_type_id = bedTypeId;

  const today = new Date().toISOString().slice(0, 10);

  const [beds, bedTypes, clinics, activeAllocations, currency] = await Promise.all([
    BedMaster.find(bedQuery).sort({ id: 1 }).lean<Array<Record<string, unknown>>>(),
    BedType.find({ deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    Clinic.find(clinicFilter).lean<Array<Record<string, unknown>>>(),
    BedAllocation.find({
      deleted_at: null,
      status: 1,
      ...(!scope.isSuperAdmin || !scope.multiVendorEnabled
        ? { clinic_id: { $in: scope.clinicIds.length ? scope.clinicIds : [-1] } }
        : {}),
      $or: [{ discharge_date: null }, { discharge_date: "" }, { discharge_date: { $gte: today } }],
    }).lean<Array<Record<string, unknown>>>(),
    getPrimaryCurrency(),
  ]);

  const patientIds = Array.from(new Set(activeAllocations.map((a) => Number(a.patient_id || 0)).filter(Boolean)));
  const patients = patientIds.length
    ? await User.find({ id: { $in: patientIds } }).lean<Array<Record<string, unknown>>>()
    : [];

  const typeMap = new Map(bedTypes.map((t) => [Number(t.id), String(t.type || "General")]));
  const clinicMap = new Map(clinics.map((c) => [Number(c.id), String(c.name || "Clinic")]));
  const patientMap = new Map(
    patients.map((p) => [Number(p.id), `${p.first_name || ""} ${p.last_name || ""}`.trim()])
  );
  const allocByBed = new Map<number, Record<string, unknown>>();
  for (const a of activeAllocations) {
    allocByBed.set(Number(a.bed_master_id), a);
  }

  let cards = beds.map((b) => {
    const id = Number(b.id);
    const alloc = allocByBed.get(id);
    const isMaint = Number(b.is_under_maintenance) === 1;
    const state = isMaint ? "maintenance" : alloc ? "occupied" : "available";
    return {
      id,
      bed: String(b.bed || `Bed #${id}`),
      bed_type_id: Number(b.bed_type_id || 0),
      bed_type_name: typeMap.get(Number(b.bed_type_id)) || "Standard",
      clinic_id: Number(b.clinic_id || 0),
      clinic_name: clinicMap.get(Number(b.clinic_id)) || "Main Clinic",
      charges: Number(b.charges || 0),
      capacity: Number(b.capacity || 1),
      description: String(b.description || ""),
      is_under_maintenance: isMaint ? 1 : 0,
      state,
      allocation: alloc
        ? {
            id: Number(alloc.id),
            encounter_id: alloc.encounter_id ? Number(alloc.encounter_id) : null,
            patient_id: Number(alloc.patient_id),
            patient_name: patientMap.get(Number(alloc.patient_id)) || `Patient #${alloc.patient_id}`,
            assign_date: alloc.assign_date,
            discharge_date: alloc.discharge_date,
            charge: Number(alloc.charge || 0),
            symptoms: alloc.symptoms || "",
          }
        : null,
    };
  });

  const stats = {
    total: cards.length,
    available: cards.filter((c) => c.state === "available").length,
    occupied: cards.filter((c) => c.state === "occupied").length,
    maintenance: cards.filter((c) => c.state === "maintenance").length,
  };

  if (filterState) {
    cards = cards.filter((c) => c.state === filterState);
  }

  return NextResponse.json({
    status: true,
    currency,
    stats,
    beds: cards,
    bedTypes: bedTypes.map((t) => ({ id: Number(t.id), type: String(t.type) })),
    clinics: clinics.map((c) => ({ id: Number(c.id), name: String(c.name) })),
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await request.json();

  if (body.action === "toggle_maintenance") {
    await BedMaster.updateOne(
      { id: Number(body.bed_id) },
      { $set: { is_under_maintenance: Number(body.value), updated_at: new Date() } }
    );
    return NextResponse.json({ status: true, message: "Bed maintenance status updated." });
  }

  if (body.action === "discharge") {
    await BedAllocation.updateOne(
      { id: Number(body.allocation_id) },
      {
        $set: {
          status: 0,
          discharge_date: new Date().toISOString().slice(0, 10),
          updated_at: new Date(),
        },
      }
    );
    return NextResponse.json({ status: true, message: "Patient discharged & bed released." });
  }

  return NextResponse.json({ status: false, message: "Unknown action" }, { status: 400 });
}

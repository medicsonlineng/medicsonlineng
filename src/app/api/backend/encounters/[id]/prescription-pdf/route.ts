import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  assertRecordTenantAccess,
  hasResourcePermission,
  resolveTenantScope,
} from "@/lib/rbac";
import { generatePrescriptionPdfBuffer } from "@/lib/pdf";
import { BRAND_NAME } from "@/lib/settings";
import {
  PatientEncounter,
  EncounterMedicalHistory,
  EncounterPrescription,
  Clinic,
  User,
} from "@/models";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const { id } = await context.params;
  const encounterId = Number(id);
  const encounter = await PatientEncounter.findOne({ id: encounterId, deleted_at: null }).lean<Record<string, unknown>>();
  if (!encounter) return NextResponse.json({ status: false, message: "Not found" }, { status: 404 });

  const isPatientOwner =
    session.user_type === "user" && Number(encounter.user_id) === session.id;
  if (!isPatientOwner) {
    if (
      !hasResourcePermission(session, "encounters", "view") &&
      !hasResourcePermission(session, "prescriptions", "view")
    ) {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }
    const scope = await resolveTenantScope(session);
    if (!(await assertRecordTenantAccess("encounters", encounter, scope, session))) {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }
  }

  const [patient, doctor, clinic, hist, rxList] = await Promise.all([
    User.findOne({ id: Number(encounter.user_id) }).lean<Record<string, unknown>>(),
    User.findOne({ id: Number(encounter.doctor_id) }).lean<Record<string, unknown>>(),
    Clinic.findOne({ id: Number(encounter.clinic_id) }).lean<Record<string, unknown>>(),
    EncounterMedicalHistory.find({ encounter_id: encounterId, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    EncounterPrescription.find({ encounter_id: encounterId, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
  ]);

  const pdfBuffer = generatePrescriptionPdfBuffer({
    encounterId,
    date: String(encounter.encounter_date || new Date().toISOString().slice(0, 10)),
    clinicName: String(clinic?.name || BRAND_NAME),
    doctorName: doctor ? `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() : "",
    patientName: patient ? `${patient.first_name || ""} ${patient.last_name || ""}`.trim() : "",
    patientEmail: patient?.email ? String(patient.email) : undefined,
    problems: hist.filter((h) => h.type === "encounter_problem").map((h) => String(h.title)),
    observations: hist.filter((h) => h.type === "encounter_observations").map((h) => String(h.title)),
    notes: hist.filter((h) => h.type === "encounter_notes").map((h) => String(h.title)),
    prescriptions: rxList.map((r) => ({
      name: String(r.name || ""),
      frequency: String(r.frequency || ""),
      duration: String(r.duration || ""),
      instruction: String(r.instruction || ""),
    })),
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="MedicsOnline-Prescription-${encounterId}.pdf"`,
    },
  });
}

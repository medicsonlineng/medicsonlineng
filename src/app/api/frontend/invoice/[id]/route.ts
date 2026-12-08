import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { resolveTenantScope } from "@/lib/rbac";
import { getPrimaryCurrency, getSetting } from "@/lib/settings";
import { generateInvoicePdfBuffer } from "@/lib/pdf";
import {
  Appointment,
  AppointmentTransaction,
  BillingRecord,
  BillingItem,
  Clinic,
  ClinicsService,
  PatientEncounter,
  User,
} from "@/models";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const lookupId = Number(id);
  const typeParam = request.nextUrl.searchParams.get("type") || "";
  if (!lookupId || Number.isNaN(lookupId)) {
    return NextResponse.json({ status: false, message: "Invalid invoice id" }, { status: 400 });
  }
  await connectDB();

  let billing: Record<string, unknown> | null = null;
  let appt: Record<string, unknown> | null = null;

  if (typeParam === "billing") {
    billing = await BillingRecord.findOne({ id: lookupId, deleted_at: null }).lean<Record<string, unknown>>();
    if (billing?.appointment_id) {
      appt = await Appointment.findOne({ id: billing.appointment_id }).lean<Record<string, unknown>>();
    } else if (billing?.encounter_id) {
      const enc = await PatientEncounter.findOne({ id: billing.encounter_id }).lean<{ appointment_id?: number }>();
      if (enc?.appointment_id) {
        appt = await Appointment.findOne({ id: enc.appointment_id }).lean<Record<string, unknown>>();
      }
    }
  } else {
    appt = await Appointment.findOne({ id: lookupId }).lean<Record<string, unknown>>();
    if (appt) {
      billing = await BillingRecord.findOne({ appointment_id: lookupId, deleted_at: null }).lean<Record<string, unknown>>();
    } else {
      billing = await BillingRecord.findOne({
        $or: [{ id: lookupId }, { encounter_id: lookupId }],
        deleted_at: null,
      }).lean<Record<string, unknown>>();
      if (billing?.appointment_id) {
        appt = await Appointment.findOne({ id: billing.appointment_id }).lean<Record<string, unknown>>();
      }
    }
  }

  if (!appt && !billing) {
    return NextResponse.json({ status: false, message: "Invoice / Appointment not found" }, { status: 404 });
  }

  const scope = await resolveTenantScope(user);
  if (!scope.isSuperAdmin) {
    const patientId = Number(appt?.user_id || billing?.user_id || 0);
    const clinicId = Number(appt?.clinic_id || billing?.clinic_id || 0);
    const doctorId = Number(appt?.doctor_id || billing?.doctor_id || 0);
    const isOwner = patientId === user.id;
    const inClinic = clinicId > 0 && scope.clinicIds.includes(clinicId);
    const isDoctor = scope.isDoctor && doctorId === user.id;
    if (!isOwner && !inClinic && !isDoctor) {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }
  }

  const resolvedAppointmentId = Number(appt?.id || billing?.appointment_id || 0);
  const resolvedClinicId = Number(appt?.clinic_id || billing?.clinic_id || 0);
  const resolvedServiceId = Number(appt?.service_id || billing?.service_id || 0);
  const resolvedPatientId = Number(appt?.user_id || billing?.user_id || 0);
  const resolvedDoctorId = Number(appt?.doctor_id || billing?.doctor_id || 0);

  const [tx, clinic, service, patient, doctor, currency, invPrefix, specialNote] = await Promise.all([
    resolvedAppointmentId
      ? AppointmentTransaction.findOne({ appointment_id: resolvedAppointmentId }).lean<Record<string, unknown>>()
      : null,
    resolvedClinicId ? Clinic.findOne({ id: resolvedClinicId }).lean<Record<string, unknown>>() : null,
    resolvedServiceId ? ClinicsService.findOne({ id: resolvedServiceId }).lean<Record<string, unknown>>() : null,
    resolvedPatientId ? User.findOne({ id: resolvedPatientId }).lean<Record<string, unknown>>() : null,
    resolvedDoctorId ? User.findOne({ id: resolvedDoctorId }).lean<Record<string, unknown>>() : null,
    getPrimaryCurrency(),
    getSetting("inv_prefix", "INV-"),
    getSetting("special_note", ""),
  ]);

  const billingItems = billing
    ? await BillingItem.find({ billing_id: billing.id }).lean<Array<Record<string, unknown>>>()
    : [];

  const serviceName = String(service?.name || billing?.service_name || "Medical Service");
  const items =
    billingItems.length > 0
      ? billingItems.map((bi) => ({
          name: String(bi.item_name || serviceName),
          quantity: Number(bi.quantity || 1),
          unitPrice: Number(bi.service_amount || 0),
          discount: Number(bi.discount_value || 0),
          total: Number(bi.total_amount || 0),
        }))
      : [
          {
            name: serviceName,
            quantity: 1,
            unitPrice: Number(appt?.service_price || billing?.service_amount || billing?.total_amount || 0),
            discount: Number(tx?.discount_amount || billing?.discount_amount || 0),
            total: Number(appt?.service_amount || billing?.total_amount || 0),
          },
        ];

  const isPaid = Number(billing?.payment_status) === 1 || Number(tx?.payment_status) === 1;
  const isAdvancePaid = Number(tx?.advance_payment_status) === 1;
  const docNumber = resolvedAppointmentId || Number(billing?.encounter_id || billing?.id || lookupId);

  const pdfBuffer = generateInvoicePdfBuffer({
    invoiceNumber: `${invPrefix}${docNumber}`,
    date: String(billing?.date || appt?.appointment_date || new Date().toISOString().slice(0, 10)),
    clinicName: String(clinic?.name || "MedicsOnline Clinic"),
    clinicAddress: String(clinic?.address || ""),
    clinicPhone: String(clinic?.contact_number || ""),
    clinicEmail: String(clinic?.email || ""),
    patientName: patient ? `${patient.first_name || ""} ${patient.last_name || ""}`.trim() : user.full_name,
    patientEmail: String(patient?.email || ""),
    patientPhone: String(patient?.mobile || ""),
    doctorName: doctor ? `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() : "",
    paymentMethod: String(tx?.transaction_type || billing?.payment_method || "cash"),
    paymentStatus: isPaid ? "PAID" : isAdvancePaid ? "ADVANCE PAID" : "PENDING",
    currencySymbol: currency.currency_symbol,
    items,
    subtotal: Number(billing?.service_amount ?? appt?.service_amount ?? billing?.total_amount ?? 0),
    inclusiveTax: Number(tx?.inclusive_tax_price || 0),
    discount: Number(tx?.discount_amount || billing?.final_discount_value || billing?.discount_amount || 0),
    exclusiveTax:
      billing?.final_tax_amount !== undefined && billing?.final_tax_amount !== null
        ? Number(billing.final_tax_amount)
        : Math.max(0, Number(appt?.total_amount || 0) - Number(appt?.service_amount || 0)),
    bedCharges: Number(billing?.bed_charges || 0),
    advancePaid: Number(appt?.advance_paid_amount || 0),
    grandTotal: Number(billing?.final_total_amount || billing?.total_amount || appt?.total_amount || 0),
    specialNote,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="MedicsOnline-Invoice-${docNumber}.pdf"`,
    },
  });
}

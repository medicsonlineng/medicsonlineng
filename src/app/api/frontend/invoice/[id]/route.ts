import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { getPrimaryCurrency, getSetting } from "@/lib/settings";
import { generateInvoicePdfBuffer } from "@/lib/pdf";
import {
  Appointment,
  AppointmentTransaction,
  BillingRecord,
  BillingItem,
  Clinic,
  ClinicsService,
  User,
} from "@/models";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const appointmentId = Number(id);
  await connectDB();

  const appt = await Appointment.findOne({ id: appointmentId }).lean<Record<string, unknown>>();
  if (!appt) return NextResponse.json({ status: false, message: "Appointment not found" }, { status: 404 });

  const [tx, billing, clinic, service, patient, doctor, currency, invPrefix, specialNote] = await Promise.all([
    AppointmentTransaction.findOne({ appointment_id: appointmentId }).lean<Record<string, unknown>>(),
    BillingRecord.findOne({ appointment_id: appointmentId }).lean<Record<string, unknown>>(),
    Clinic.findOne({ id: appt.clinic_id }).lean<Record<string, unknown>>(),
    ClinicsService.findOne({ id: appt.service_id }).lean<Record<string, unknown>>(),
    User.findOne({ id: appt.user_id }).lean<Record<string, unknown>>(),
    User.findOne({ id: appt.doctor_id }).lean<Record<string, unknown>>(),
    getPrimaryCurrency(),
    getSetting("inv_prefix", "INV-"),
    getSetting("special_note", ""),
  ]);

  const billingItems = billing
    ? await BillingItem.find({ billing_id: billing.id }).lean<Array<Record<string, unknown>>>()
    : [];

  const items =
    billingItems.length > 0
      ? billingItems.map((bi) => ({
          name: String(bi.item_name || service?.name || "Consultation"),
          quantity: Number(bi.quantity || 1),
          unitPrice: Number(bi.service_amount || 0),
          discount: Number(bi.discount_value || 0),
          total: Number(bi.total_amount || 0),
        }))
      : [
          {
            name: String(service?.name || "Medical Service"),
            quantity: 1,
            unitPrice: Number(appt.service_price || 0),
            discount: Number(tx?.discount_amount || 0),
            total: Number(appt.service_amount || appt.total_amount || 0),
          },
        ];

  const pdfBuffer = generateInvoicePdfBuffer({
    invoiceNumber: `${invPrefix}${appointmentId}`,
    date: String(appt.appointment_date || new Date().toISOString().slice(0, 10)),
    clinicName: String(clinic?.name || "MedicsOnline Clinic"),
    clinicAddress: String(clinic?.address || ""),
    clinicPhone: String(clinic?.contact_number || ""),
    clinicEmail: String(clinic?.email || ""),
    patientName: patient ? `${patient.first_name || ""} ${patient.last_name || ""}`.trim() : user.full_name,
    patientEmail: String(patient?.email || ""),
    patientPhone: String(patient?.mobile || ""),
    doctorName: doctor ? `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() : "",
    paymentMethod: String(tx?.transaction_type || "cash"),
    paymentStatus: Number(tx?.payment_status) === 1 ? "PAID" : Number(tx?.advance_payment_status) === 1 ? "ADVANCE PAID" : "PENDING",
    currencySymbol: currency.currency_symbol,
    items,
    subtotal: Number(appt.service_amount || 0),
    inclusiveTax: Number(tx?.inclusive_tax_price || 0),
    discount: Number(tx?.discount_amount || billing?.final_discount_value || 0),
    exclusiveTax: Math.max(0, Number(appt.total_amount || 0) - Number(appt.service_amount || 0)),
    bedCharges: Number(billing?.bed_charges || 0),
    advancePaid: Number(appt.advance_paid_amount || 0),
    grandTotal: Number(billing?.final_total_amount || appt.total_amount || 0),
    specialNote,
  });

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="MedicsOnline-Invoice-${appointmentId}.pdf"`,
    },
  });
}

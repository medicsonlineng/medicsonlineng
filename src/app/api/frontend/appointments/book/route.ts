import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { calculateServicePricing } from "@/lib/pricing";
import { initiatePaymentGateway } from "@/lib/payments";
import { provisionTelemedLink } from "@/lib/telemed";
import { resolveActiveBookingPaymentGateway, resolveRequestOrigin } from "@/lib/settings";
import { clearUserExtrasCache } from "@/lib/bootstrap";
import { clearBackendCaches } from "@/lib/backend-cache";
import {
  Appointment,
  AppointmentTransaction,
  Clinic,
  ClinicsService,
  Doctor,
  DoctorClinicMapping,
  DoctorServiceMapping,
  User,
  createWithAutoId,
} from "@/models";

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ status: false, message: "Please sign in to book an appointment." }, { status: 401 });
    }

    await connectDB();
    const body = await request.json();
    const serviceId = Number(body.service_id || 0);
    const clinicId = Number(body.clinic_id || 0);
    let doctorUserId = Number(body.doctor_id || 0);
    const appointmentDate = String(body.appointment_date || "");
    const appointmentTime = String(body.appointment_time || "");
    const requestedMethod = body.payment_method ? String(body.payment_method).trim() : null;
    const resolvedGateway = await resolveActiveBookingPaymentGateway(requestedMethod, {
      includeCash: true,
      includeWallet: true,
    });
    if (!resolvedGateway.ok) {
      return NextResponse.json({ status: false, message: resolvedGateway.message }, { status: 422 });
    }
    const paymentMethod = resolvedGateway.gateway.id;
    const otherPatientId = body.otherpatient_id ? Number(body.otherpatient_id) : null;
    const description = String(body.description || body.appointment_extra_info || "");

    if (!serviceId || !clinicId || !appointmentDate || !appointmentTime) {
      return NextResponse.json(
        { status: false, message: "Service, clinic, date, and time slot are required." },
        { status: 422 }
      );
    }

    // Resolve doctor_id (User ID of doctor)
    if (doctorUserId) {
      const doc = await Doctor.findOne({
        $or: [{ id: doctorUserId }, { doctor_id: doctorUserId }],
      }).lean<{ doctor_id?: number }>();
      if (doc?.doctor_id) doctorUserId = Number(doc.doctor_id);
    } else {
      const dsm = await DoctorServiceMapping.findOne({ clinic_id: clinicId, service_id: serviceId }).lean<{ doctor_id?: number }>();
      if (dsm?.doctor_id) doctorUserId = Number(dsm.doctor_id);
      else {
        const dcm = await DoctorClinicMapping.findOne({ clinic_id: clinicId }).lean<{ doctor_id?: number }>();
        if (dcm?.doctor_id) doctorUserId = Number(dcm.doctor_id);
      }
    }

    const pricing = await calculateServicePricing(serviceId, doctorUserId, clinicId);
    const [service, doctorDoc, clinicDoc] = await Promise.all([
      ClinicsService.findOne({ id: serviceId }).lean<Record<string, unknown>>(),
      doctorUserId ? User.findOne({ id: doctorUserId }).lean<Record<string, unknown>>() : null,
      Clinic.findOne({ id: clinicId }).lean<Record<string, unknown>>(),
    ]);
    const startDateTime = `${appointmentDate} ${appointmentTime}:00`;

    const isAdvance = pricing.is_enable_advance_payment === 1 && pricing.advance_payable_amount > 0;
    const amountDueNow = isAdvance ? pricing.advance_payable_amount : pricing.total_amount;

    const appt = await createWithAutoId(Appointment, "appointments", {
      status: paymentMethod.toLowerCase() === "cash" ? "confirmed" : "pending",
      start_date_time: startDateTime,
      user_id: user.id,
      clinic_id: clinicId,
      doctor_id: doctorUserId,
      service_id: serviceId,
      otherpatient_id: otherPatientId,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      duration: pricing.duration,
      service_price: pricing.service_price,
      service_amount: pricing.service_amount,
      total_amount: pricing.total_amount,
      advance_payment_amount: pricing.advance_payment_percentage,
      advance_paid_amount: 0,
      appointment_extra_info: description || null,
      start_video_link: null,
      join_video_link: null,
    });

    const apptId = Number(appt.id);

    // Telemedicine link provisioning if video service (for Cash immediately; online gateways/Wallet settle & provision via finalizeAppointmentPayment)
    const isCashMethod = paymentMethod.toLowerCase() === "cash";
    if (isCashMethod && Number(service?.is_video_consultancy ?? service?.is_video_consult ?? 0) === 1) {
      const meeting = await provisionTelemedLink({
        appointmentId: apptId,
        serviceName: pricing.service_name,
        startTimeIso: new Date(`${appointmentDate}T${appointmentTime.slice(0, 5)}:00Z`).toISOString(),
        durationMinutes: pricing.duration,
        doctorId: doctorUserId,
        clinicId,
        patientName: user.full_name,
        patientEmail: user.email,
        doctorName: doctorDoc ? `${doctorDoc.first_name || ""} ${doctorDoc.last_name || ""}`.trim() : undefined,
        doctorEmail: doctorDoc?.email ? String(doctorDoc.email) : undefined,
        clinicName: clinicDoc?.name ? String(clinicDoc.name) : undefined,
        appointmentDate,
        appointmentTime: appointmentTime.slice(0, 5),
        description,
        sendEmail: true,
      });
      if (meeting) {
        await Appointment.updateOne(
          { id: apptId },
          {
            $set: {
              start_video_link: meeting.start_video_link,
              join_video_link: meeting.join_video_link,
              meet_link: meeting.provider === "google_meet" ? (meeting.meet_link || meeting.join_video_link) : null,
              meeting_type: meeting.provider,
              google_event_id: meeting.google_event_id || null,
              google_organizer_user_id: meeting.google_organizer_user_id || null,
            },
          }
        );
      }
    }

    await createWithAutoId(AppointmentTransaction, "appointment_transactions", {
      appointment_id: apptId,
      transaction_type: paymentMethod.toLowerCase(),
      total_amount: pricing.total_amount,
      discount_type: pricing.discount_type,
      discount_value: pricing.discount_value,
      discount_amount: pricing.discount_amount,
      tax_percentage: JSON.stringify(pricing.exclusive_tax_data),
      inclusive_tax: JSON.stringify(pricing.inclusive_tax_data),
      inclusive_tax_price: pricing.total_inclusive_tax,
      payment_status: 0,
      advance_payment_status: 0,
    });

    const payment = await initiatePaymentGateway({
      appointmentId: apptId,
      userId: user.id,
      amount: amountDueNow,
      method: paymentMethod,
      isAdvance,
      customerEmail: user.email,
      customerName: user.full_name,
      customerPhone: user.mobile || "",
      origin: resolveRequestOrigin(request),
    });

    if (!payment.status) {
      return NextResponse.json(
        { status: false, appointment_id: apptId, message: payment.message || "Payment failed." },
        { status: 400 }
      );
    }

    clearBackendCaches();
    clearUserExtrasCache(user.id);
    return NextResponse.json({
      status: true,
      appointment_id: apptId,
      payment,
      message: payment.message || "Appointment booked successfully.",
    });
  } catch (err) {
    console.error("[Frontend Book Appointment]", err);
    return NextResponse.json({ status: false, message: "Booking failed." }, { status: 500 });
  }
}

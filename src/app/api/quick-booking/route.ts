import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getEnrichedClinics, getEnrichedDoctors, getEnrichedServices } from "@/lib/frontend-data";
import { calculateServicePricing, generateAvailableTimeSlots } from "@/lib/pricing";
import { finalizeAppointmentPayment } from "@/lib/payments";
import { provisionAppointmentTelemed } from "@/lib/telemed";
import { hashPassword } from "@/lib/auth";
import {
  User,
  Role,
  ModelHasRole,
  Wallet,
  Appointment,
  AppointmentTransaction,
  createWithAutoId,
} from "@/models";

export async function GET(request: NextRequest) {
  await connectDB();
  const step = request.nextUrl.searchParams.get("step") || "services";
  const serviceId = request.nextUrl.searchParams.get("service_id") ? Number(request.nextUrl.searchParams.get("service_id")) : undefined;
  const clinicId = request.nextUrl.searchParams.get("clinic_id") ? Number(request.nextUrl.searchParams.get("clinic_id")) : undefined;
  const doctorId = request.nextUrl.searchParams.get("doctor_id") ? Number(request.nextUrl.searchParams.get("doctor_id")) : undefined;
  const date = request.nextUrl.searchParams.get("date") || new Date().toISOString().slice(0, 10);
  const categoryId = request.nextUrl.searchParams.get("category_id") ? Number(request.nextUrl.searchParams.get("category_id")) : undefined;
  const latParam = request.nextUrl.searchParams.get("lat");
  const lngParam = request.nextUrl.searchParams.get("lng");
  const radiusParam = request.nextUrl.searchParams.get("radius");
  const lat = latParam !== null && latParam !== "" ? Number(latParam) : undefined;
  const lng = lngParam !== null && lngParam !== "" ? Number(lngParam) : undefined;
  const radiusKm = radiusParam !== null && radiusParam !== "" ? Number(radiusParam) : undefined;

  if (step === "services") {
    const services = await getEnrichedServices({ clinicId, categoryId, limit: 100 });
    return NextResponse.json({ status: true, data: services });
  }
  if (step === "clinics") {
    let clinics = await getEnrichedClinics({ serviceId, categoryId, lat, lng, radiusKm });
    if (clinics.length === 0 && !serviceId && !categoryId) clinics = await getEnrichedClinics({ limit: 50, lat, lng, radiusKm });
    return NextResponse.json({ status: true, data: clinics });
  }
  if (step === "doctors") {
    let doctors = await getEnrichedDoctors({ clinicId, serviceId });
    if (doctors.length === 0 && clinicId) doctors = await getEnrichedDoctors({ clinicId });
    if (doctors.length === 0) doctors = await getEnrichedDoctors({ limit: 20 });
    return NextResponse.json({ status: true, data: doctors });
  }
  if (step === "slots" && clinicId && doctorId) {
    const slots = await generateAvailableTimeSlots({ appointmentDate: date, clinicId, doctorId, serviceId });
    return NextResponse.json({ status: true, data: slots });
  }
  return NextResponse.json({ status: true, data: [] });
}

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const firstName = String(body.first_name || "Guest").trim();
    const lastName = String(body.last_name || "Patient").trim();
    const mobile = String(body.mobile || "").trim();

    let patient = await User.findOne({ email }).lean<Record<string, unknown>>();
    if (!patient) {
      patient = await createWithAutoId(User, "users", {
        first_name: firstName,
        last_name: lastName,
        email,
        mobile,
        gender: String(body.gender || "male"),
        password: await hashPassword("12345678"),
        user_type: "user",
        status: 1,
        is_banned: 0,
      });
      const role = await Role.findOne({ name: "user" }).lean<{ id: number }>();
      if (role) {
        await ModelHasRole.create({
          role_id: Number(role.id),
          model_type: "App\\Models\\User",
          model_id: Number(patient.id),
        });
      }
      await createWithAutoId(Wallet, "wallets", {
        title: `${firstName} ${lastName}`,
        user_id: Number(patient.id),
        amount: 0,
        status: 1,
      });
    }

    const serviceId = Number(body.service_id);
    const clinicId = Number(body.clinic_id);
    const doctorId = Number(body.doctor_id);
    const appointmentDate = String(body.appointment_date);
    const appointmentTime = String(body.appointment_time);

    const pricing = await calculateServicePricing(serviceId, doctorId, clinicId);
    const appt = await createWithAutoId(Appointment, "appointments", {
      status: "confirmed",
      start_date_time: `${appointmentDate} ${appointmentTime}:00`,
      user_id: Number(patient.id),
      clinic_id: clinicId,
      doctor_id: doctorId,
      service_id: serviceId,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      duration: pricing.duration,
      service_price: pricing.service_price,
      service_amount: pricing.service_amount,
      total_amount: pricing.total_amount,
      appointment_extra_info: String(body.note || "Quick Booking"),
    });

    await createWithAutoId(AppointmentTransaction, "appointment_transactions", {
      appointment_id: Number(appt.id),
      transaction_type: "cash",
      total_amount: pricing.total_amount,
      tax_percentage: JSON.stringify(pricing.exclusive_tax_data),
      inclusive_tax: JSON.stringify(pricing.inclusive_tax_data),
      inclusive_tax_price: pricing.total_inclusive_tax,
      payment_status: 0,
    });

    await finalizeAppointmentPayment({
      appointmentId: Number(appt.id),
      transactionType: "cash",
      externalTransactionId: `QB-${appt.id}`,
      paidAmount: pricing.total_amount,
      isCash: true,
    });

    await provisionAppointmentTelemed(Number(appt.id), { sendEmail: true }).catch(() => undefined);

    return NextResponse.json({
      status: true,
      appointment_id: appt.id,
      total_amount: pricing.total_amount,
      message: "Quick booking confirmed!",
    });
  } catch (err) {
    console.error("[Quick Booking POST]", err);
    return NextResponse.json({ status: false, message: "Quick booking failed." }, { status: 500 });
  }
}

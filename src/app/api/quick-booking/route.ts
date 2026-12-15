import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getEnrichedClinics, getEnrichedDoctors, getEnrichedServices } from "@/lib/frontend-data";
import {
  calculateServicePricing,
  computeSlotsFromBundle,
  generateAvailableTimeSlots,
  getBookingSlotBundlesForService,
} from "@/lib/pricing";
import { getTodayInTimeZone } from "@/lib/slots-engine";
import { initiatePaymentGateway } from "@/lib/payments";
import { getApprovedPaymentGateways, resolveActiveBookingPaymentGateway, resolveRequestOrigin } from "@/lib/settings";
import { getSessionUser, hashPassword } from "@/lib/auth";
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
  const date =
    request.nextUrl.searchParams.get("date") ||
    getTodayInTimeZone(process.env.APP_TIMEZONE || "Africa/Lagos");
  const includeBundle = request.nextUrl.searchParams.get("include_bundle") === "1";
  const categoryId = request.nextUrl.searchParams.get("category_id") ? Number(request.nextUrl.searchParams.get("category_id")) : undefined;
  const latParam = request.nextUrl.searchParams.get("lat");
  const lngParam = request.nextUrl.searchParams.get("lng");
  const radiusParam = request.nextUrl.searchParams.get("radius");
  const lat = latParam !== null && latParam !== "" ? Number(latParam) : undefined;
  const lng = lngParam !== null && lngParam !== "" ? Number(lngParam) : undefined;
  const radiusKm = radiusParam !== null && radiusParam !== "" ? Number(radiusParam) : undefined;

  if (step === "payment_methods") {
    const sessionUser = await getSessionUser();
    const methods = await getApprovedPaymentGateways({
      includeCash: true,
      includeWallet: Boolean(sessionUser),
    });
    return NextResponse.json({ status: true, data: methods });
  }
  if (step === "services") {
    const [scopedServices, sessionUser] = await Promise.all([
      getEnrichedServices({ clinicId, categoryId, limit: 100 }),
      getSessionUser(),
    ]);
    const services =
      clinicId && scopedServices.length === 0
        ? await getEnrichedServices({ categoryId, limit: 100 })
        : scopedServices;
    const paymentMethods = await getApprovedPaymentGateways({
      includeCash: true,
      includeWallet: Boolean(sessionUser),
    });
    return NextResponse.json({ status: true, data: services, payment_methods: paymentMethods });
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
    if (includeBundle) {
      const bundleRes = await getBookingSlotBundlesForService({
        serviceId,
        clinicIds: [clinicId],
        doctorIds: [doctorId],
      });
      const bundle = bundleRes.bundles[`${clinicId}:${doctorId}`];
      const computed = bundle ? computeSlotsFromBundle(bundle, date) : { rawSlots: [], formattedSlots: [] };
      return NextResponse.json({
        status: true,
        data: { ...computed, todayStr: bundleRes.todayStr, bundle },
      });
    }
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

    const sessionUser = await getSessionUser();
    const allowWallet = Boolean(sessionUser && Number(sessionUser.id) === Number(patient.id));
    const requestedMethod = body.payment_method ? String(body.payment_method).trim() : null;
    const resolvedGateway = await resolveActiveBookingPaymentGateway(requestedMethod, {
      includeCash: true,
      includeWallet: allowWallet,
    });
    if (!resolvedGateway.ok) {
      return NextResponse.json({ status: false, message: resolvedGateway.message }, { status: 422 });
    }
    const paymentMethod = resolvedGateway.gateway.id;
    const isCashMethod = paymentMethod.toLowerCase() === "cash";

    const pricing = await calculateServicePricing(serviceId, doctorId, clinicId);
    const appt = await createWithAutoId(Appointment, "appointments", {
      status: isCashMethod ? "confirmed" : "pending",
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

    const apptId = Number(appt.id);
    await createWithAutoId(AppointmentTransaction, "appointment_transactions", {
      appointment_id: apptId,
      transaction_type: paymentMethod.toLowerCase(),
      total_amount: pricing.total_amount,
      tax_percentage: JSON.stringify(pricing.exclusive_tax_data),
      inclusive_tax: JSON.stringify(pricing.inclusive_tax_data),
      inclusive_tax_price: pricing.total_inclusive_tax,
      payment_status: 0,
    });

    const payment = await initiatePaymentGateway({
      appointmentId: apptId,
      userId: Number(patient.id),
      amount: pricing.total_amount,
      method: paymentMethod,
      isAdvance: false,
      customerEmail: email,
      customerName: `${firstName} ${lastName}`.trim() || "Patient",
      customerPhone: mobile,
      origin: resolveRequestOrigin(request),
      returnTo: "quick_booking",
    });

    if (!payment.status) {
      return NextResponse.json(
        { status: false, appointment_id: apptId, message: payment.message || "Payment initiation failed." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      status: true,
      appointment_id: apptId,
      total_amount: pricing.total_amount,
      payment_method: paymentMethod,
      payment,
      message: payment.redirectUrl
        ? `Redirecting to ${resolvedGateway.gateway.label} checkout...`
        : payment.message || "Quick booking confirmed!",
    });
  } catch (err) {
    console.error("[Quick Booking POST]", err);
    return NextResponse.json({ status: false, message: "Quick booking failed." }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  getSessionUser,
  verifyPassword,
  hashPassword,
  createSanctumApiToken,
  hydrateAuthUser,
} from "@/lib/auth";
import {
  calculateServicePricing,
  generateAvailableTimeSlots,
  recordAppointmentCommissions,
} from "@/lib/pricing";
import { getApprovedPaymentGateways, getSettingsMap, getPrimaryCurrency, isPluginActive, resolveActiveBookingPaymentGateway, BRAND_NAME } from "@/lib/settings";
import { provisionAppointmentTelemed } from "@/lib/telemed";
import { getMediaMap } from "@/lib/media";
import { dispatchNotification } from "@/lib/notifications";
import { formatStoredNotification } from "@/lib/notification-format";
import {
  User,
  Role,
  ModelHasRole,
  Clinic,
  ClinicsCategory,
  ClinicsService,
  Doctor,
  DoctorRating,
  Appointment,
  AppointmentTransaction,
  PatientEncounter,
  EncounterPrescription,
  EncounterMedicalHistory,
  EncounterMedicalReport,
  AppointmentPatientRecord,
  AppointmentPatientBodychart,
  BillingRecord,
  Wallet,
  WalletHistory,
  OtherPatient,
  Incidence,
  Country,
  State,
  City,
  Page,
  Faq,
  Blog,
  Slider,
  Notification,
  BedType,
  BedMaster,
  BedAllocation,
  Medicine,
  MedicineCategory,
  MedicineForm,
  Supplier,
  Tax,
  createWithAutoId,
} from "@/models";

function normalizeEndpoint(segments: string[]): string {
  const cleaned = segments[0] === "v1" ? segments.slice(1) : segments;
  return cleaned.join("/").toLowerCase();
}

async function handleRequest(
  request: NextRequest,
  context: { params: Promise<{ kivicare: string[] }> },
  method: "GET" | "POST" | "PUT" | "DELETE"
) {
  await connectDB();
  const { kivicare } = await context.params;
  const endpoint = normalizeEndpoint(kivicare);
  const sp = request.nextUrl.searchParams;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body: Record<string, any> =
    method === "POST" || method === "PUT" ? await request.json().catch(() => ({})) : {};

  // ============ 1. AUTH & PUBLIC CONFIGURATION ============
  if (endpoint === "login" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const userDoc = await User.findOne({ email, deleted_at: null }).lean<Record<string, unknown>>();
    if (!userDoc || !(await verifyPassword(password, String(userDoc.password || "")))) {
      return NextResponse.json({ status: false, message: "Invalid email or password." }, { status: 401 });
    }
    const uid = Number(userDoc.id);
    const token = await createSanctumApiToken(uid, "MobileApp");
    const hydrated = await hydrateAuthUser(uid);
    return NextResponse.json({
      status: true,
      message: "Login successful.",
      data: { ...hydrated, api_token: token },
    });
  }

  if (endpoint === "register" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "12345678");
    const first_name = String(body.first_name || "Patient");
    const last_name = String(body.last_name || "");
    if (!email) return NextResponse.json({ status: false, message: "Email is required." }, { status: 422 });
    const exists = await User.findOne({ email, deleted_at: null }).lean();
    if (exists) return NextResponse.json({ status: false, message: "Email already registered." }, { status: 422 });

    const created = await createWithAutoId(User, "users", {
      first_name,
      last_name,
      email,
      mobile: String(body.mobile || ""),
      password: await hashPassword(password),
      user_type: String(body.user_type || "user"),
      status: 1,
      email_verified_at: new Date(),
    });
    const uid = Number(created.id);
    const roleDoc = await Role.findOne({ name: String(body.user_type || "user") }).lean<{ id: number }>();
    if (roleDoc) {
      await ModelHasRole.create({ role_id: Number(roleDoc.id), model_type: "App\\Models\\User", model_id: uid });
    }
    await createWithAutoId(Wallet, "wallets", { title: `${first_name} ${last_name}`.trim(), user_id: uid, amount: 0, status: 1 });
    const token = await createSanctumApiToken(uid, "MobileApp");
    const hydrated = await hydrateAuthUser(uid);
    return NextResponse.json({ status: true, message: "Registered successfully.", data: { ...hydrated, api_token: token } }, { status: 201 });
  }

  if (endpoint === "app-configuration") {
    const [settings, currency, pharmaActive, taxes] = await Promise.all([
      getSettingsMap(),
      getPrimaryCurrency(),
      isPluginActive("pharma"),
      Tax.find({ status: 1, deleted_at: null }).lean(),
    ]);
    return NextResponse.json({
      status: true,
      app_name: settings.app_name || BRAND_NAME,
      currency,
      is_multi_vendor: settings.is_multi_vendor === "1",
      is_telemed_setting: settings.is_telemed_setting === "1",
      google_meet_method: settings.google_meet_method === "1",
      is_zoom: settings.is_zoom === "1",
      is_pharma_active: pharmaActive,
      is_cancellation_charge: settings.is_cancellation_charge === "1",
      cancellation_charge: Number(settings.cancellation_charge || 0),
      cancellation_type: settings.cancellation_type || "percentage",
      google_login_status: settings.is_google_login === "1",
      tax: taxes,
      payment_methods: {
        cash: settings.cash !== "0",
        wallet: settings.wallet !== "0",
        stripe: settings.str_payment_method === "1",
        razorpay: settings.razor_payment_method === "1",
        paystack: settings.paystack_payment_method === "1",
        paypal: settings.paypal_payment_method === "1",
        flutterwave: settings.flutterwave_payment_method === "1",
        airtel: settings.airtel_payment_method === "1",
        phonepay: settings.phonepay_payment_method === "1",
        midtrans: settings.midtrans_payment_method === "1",
        cinet: settings.cinet_payment_method === "1",
        sadad: settings.sadad_payment_method === "1",
      },
    });
  }

  if (endpoint === "google-key") {
    const settings = await getSettingsMap();
    const enabled = settings.google_meet_method === "1" || settings.is_zoom === "1" ? 1 : 0;
    return NextResponse.json(enabled);
  }

  // ============ 2. PUBLIC CATALOGS (CLINICS, DOCTORS, SERVICES, CATEGORIES, SLOTS, WORLD, CMS) ============
  if (endpoint === "get-category-list") {
    const cats = await ClinicsCategory.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>();
    const media = await getMediaMap("ClinicsCategory", cats.map((c) => Number(c.id)));
    return NextResponse.json({
      status: true,
      data: cats.map((c) => ({ ...c, category_image: media.get(Number(c.id)) || "/img/default.webp" })),
    });
  }

  if (endpoint === "get-clinic-list" || endpoint === "get-clinic-details") {
    const cid = Number(sp.get("clinic_id") || sp.get("id") || 0);
    if (endpoint === "get-clinic-details" && cid) {
      const clinic = await Clinic.findOne({ id: cid, deleted_at: null }).lean<Record<string, unknown>>();
      const media = await getMediaMap("Clinic", [cid]);
      return NextResponse.json({ status: Boolean(clinic), data: clinic ? { ...clinic, clinic_image: media.get(cid) || "/img/clinic.png" } : null });
    }
    const clinics = await Clinic.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>();
    const media = await getMediaMap("Clinic", clinics.map((c) => Number(c.id)));
    return NextResponse.json({
      status: true,
      data: clinics.map((c) => ({ ...c, clinic_image: media.get(Number(c.id)) || "/img/clinic.png" })),
    });
  }

  if (endpoint === "get-service-list" || endpoint === "get-service-details") {
    const sid = Number(sp.get("service_id") || sp.get("id") || 0);
    if (endpoint === "get-service-details" && sid) {
      const svc = await ClinicsService.findOne({ id: sid, deleted_at: null }).lean<Record<string, unknown>>();
      const media = await getMediaMap("ClinicsService", [sid]);
      return NextResponse.json({ status: Boolean(svc), data: svc ? { ...svc, service_image: media.get(sid) || "/img/default.webp" } : null });
    }
    const q: Record<string, unknown> = { status: 1, deleted_at: null };
    if (sp.get("category_id")) q.category_id = Number(sp.get("category_id"));
    const services = await ClinicsService.find(q).sort({ id: 1 }).lean<Array<Record<string, unknown>>>();
    const media = await getMediaMap("ClinicsService", services.map((s) => Number(s.id)));
    return NextResponse.json({
      status: true,
      data: services.map((s) => ({ ...s, service_image: media.get(Number(s.id)) || "/img/default.webp" })),
    });
  }

  if (endpoint === "get-doctor-list" || endpoint === "get-doctor-details") {
    const did = Number(sp.get("doctor_id") || sp.get("id") || 0);
    const docs = await Doctor.find(did ? { $or: [{ id: did }, { doctor_id: did }], deleted_at: null } : { status: 1, deleted_at: null })
      .lean<Array<Record<string, unknown>>>();
    const uids = docs.map((d) => Number(d.doctor_id));
    const [users, media] = await Promise.all([
      User.find({ id: { $in: uids } }).lean<Array<Record<string, unknown>>>(),
      getMediaMap("User", uids),
    ]);
    const uMap = new Map(users.map((u) => [Number(u.id), u]));
    const formatted = docs.map((d) => {
      const u = uMap.get(Number(d.doctor_id));
      return {
        ...d,
        doctor_id: Number(d.doctor_id),
        first_name: u?.first_name || "",
        last_name: u?.last_name || "",
        full_name: u ? `${u.first_name || ""} ${u.last_name || ""}`.trim() : "",
        email: u?.email || "",
        mobile: u?.mobile || "",
        profile_image: media.get(Number(d.doctor_id)) || "/img/avatar/avatar.webp",
      };
    });
    return NextResponse.json({ status: true, data: did ? formatted[0] || null : formatted });
  }

  if (endpoint === "get-time-slots") {
    const slots = await generateAvailableTimeSlots({
      appointmentDate: String(sp.get("appointment_date") || body.appointment_date || new Date().toISOString().slice(0, 10)),
      clinicId: Number(sp.get("clinic_id") || body.clinic_id || 1),
      doctorId: Number(sp.get("doctor_id") || body.doctor_id || 0),
      serviceId: Number(sp.get("service_id") || body.service_id || 0) || null,
    });
    return NextResponse.json({ status: true, data: slots.rawSlots, formatted: slots.formattedSlots });
  }

  if (endpoint === "dashboard-detail") {
    const [categories, services, clinics, sliders, blogs] = await Promise.all([
      ClinicsCategory.find({ status: 1, deleted_at: null }).limit(8).lean(),
      ClinicsService.find({ status: 1, deleted_at: null }).limit(8).lean(),
      Clinic.find({ status: 1, deleted_at: null }).limit(6).lean(),
      Slider.find({ status: 1, deleted_at: null }).lean(),
      Blog.find({ status: 1, deleted_at: null }).sort({ id: -1 }).limit(4).lean(),
    ]);
    return NextResponse.json({ status: true, data: { categories, services, clinics, sliders, blogs } });
  }

  if (endpoint === "country-list") {
    return NextResponse.json({ status: true, data: await Country.find({ deleted_at: null }).sort({ name: 1 }).lean() });
  }
  if (endpoint === "state-list") {
    const cid = Number(sp.get("country_id") || 0);
    return NextResponse.json({ status: true, data: await State.find(cid ? { country_id: cid, deleted_at: null } : { deleted_at: null }).limit(500).lean() });
  }
  if (endpoint === "city-list") {
    const sid = Number(sp.get("state_id") || 0);
    return NextResponse.json({ status: true, data: await City.find(sid ? { state_id: sid, deleted_at: null } : { deleted_at: null }).limit(500).lean() });
  }
  if (endpoint === "page-list") {
    return NextResponse.json({ status: true, data: await Page.find({ status: 1, deleted_at: null }).lean() });
  }
  if (endpoint === "faq-list") {
    return NextResponse.json({ status: true, data: await Faq.find({ status: 1, deleted_at: null }).lean() });
  }
  if (endpoint === "blog-list") {
    return NextResponse.json({ status: true, data: await Blog.find({ status: 1, deleted_at: null }).sort({ id: -1 }).lean() });
  }
  if (endpoint === "get-rating") {
    const did = Number(sp.get("doctor_id") || 0);
    return NextResponse.json({ status: true, data: await DoctorRating.find(did ? { doctor_id: did } : {}).sort({ id: -1 }).lean() });
  }

  // ============ 3. AUTHENTICATED MOBILE ENDPOINTS ============
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ status: false, message: "Unauthenticated. Provide Bearer token or session cookie." }, { status: 401 });
  }

  if (endpoint === "user-detail") {
    return NextResponse.json({ status: true, data: user });
  }

  if (endpoint === "update-profile" && method === "POST") {
    await User.updateOne(
      { id: user.id },
      {
        $set: {
          first_name: body.first_name ?? user.first_name,
          last_name: body.last_name ?? user.last_name,
          mobile: body.mobile ?? user.mobile,
          gender: body.gender ?? user.gender,
          date_of_birth: body.date_of_birth ?? user.date_of_birth,
          address: body.address ?? user.address,
          updated_at: new Date(),
        },
      }
    );
    return NextResponse.json({ status: true, data: await hydrateAuthUser(user.id), message: "Profile updated." });
  }

  if (endpoint === "change-password" && method === "POST") {
    const dbUser = await User.findOne({ id: user.id }).lean<{ password?: string }>();
    if (!(await verifyPassword(String(body.old_password || ""), dbUser?.password))) {
      return NextResponse.json({ status: false, message: "Current password is incorrect." }, { status: 422 });
    }
    await User.updateOne({ id: user.id }, { $set: { password: await hashPassword(String(body.new_password || "")) } });
    return NextResponse.json({ status: true, message: "Password updated." });
  }

  if (endpoint === "appointment-list") {
    const q: Record<string, unknown> = { deleted_at: null };
    if (user.roles.includes("user")) q.user_id = user.id;
    else if (user.roles.includes("doctor")) q.doctor_id = user.id;
    const appts = await Appointment.find(q).sort({ id: -1 }).limit(100).lean<Array<Record<string, unknown>>>();
    return NextResponse.json({
      status: true,
      data: appts.map((a) => ({
        ...a,
        google_link: a.meet_link || null,
        zoom_link: a.start_video_link || null,
      })),
    });
  }

  if (endpoint === "appointment-detail") {
    const aid = Number(sp.get("appointment_id") || sp.get("id") || 0);
    const appt = await Appointment.findOne({ id: aid, deleted_at: null }).lean<Record<string, unknown>>();
    const tx = await AppointmentTransaction.findOne({ appointment_id: aid }).lean();
    const enc = await PatientEncounter.findOne({ appointment_id: aid, deleted_at: null }).lean();
    return NextResponse.json({
      status: Boolean(appt),
      data: appt
        ? {
            ...appt,
            google_link: appt.meet_link || null,
            zoom_link: appt.start_video_link || null,
            transaction: tx,
            encounter: enc,
          }
        : null,
    });
  }

  // PHP-parity Google Meet / Telemed mobile & controller endpoints
  if (endpoint === "google_connect" || endpoint === "google-connect") {
    const aid = Number(sp.get("id") || sp.get("appointment_id") || 0);
    const appt = await Appointment.findOne({ id: aid, deleted_at: null }).lean<Record<string, unknown>>();
    const url = appt?.meet_link || appt?.join_video_link || appt?.start_video_link;
    if (!url) {
      return NextResponse.json({ status: false, message: "No Google Meet link available." }, { status: 404 });
    }
    return NextResponse.redirect(String(url));
  }

  if (endpoint === "store-access-token" && method === "POST") {
    const payload = {
      ...body,
      scope: body.scope || "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email",
      calendar_scope_missing: false,
      created_at: body.created_at || Math.floor(Date.now() / 1000),
    };
    await User.updateOne(
      { id: user.id },
      {
        $set: {
          google_access_token: JSON.stringify(payload),
          is_telmet: Number(body.is_telmet ?? 1),
          updated_at: new Date(),
        },
      }
    );
    return NextResponse.json({ status: true, message: "Token stored successfully" });
  }

  if ((endpoint === "token-revoke" || endpoint === "revoke-token") && method === "POST") {
    await User.updateOne(
      { id: user.id },
      { $set: { google_access_token: null, is_telmet: 0, updated_at: new Date() } }
    );
    return NextResponse.json({ status: true, message: "Logged out successfully" });
  }

  if (endpoint === "generate-meet-link" && method === "POST") {
    const aid = Number(body.appointment_id || body.id || 0);
    const res = await provisionAppointmentTelemed(aid, { force: true, cancelPrevious: true, sendEmail: true });
    return NextResponse.json(
      { status: res.ok, data: res.meeting || null, message: res.reason || "Google Meet link generated." },
      { status: res.ok ? 200 : 422 }
    );
  }

  if (endpoint === "save-booking" && method === "POST") {
    const clinicId = Number(body.clinic_id || 1);
    const doctorId = Number(body.doctor_id || 0);
    const serviceId = Number(body.service_id || 0);
    const appointmentDate = String(body.appointment_date || new Date().toISOString().slice(0, 10));
    const appointmentTime = String(body.appointment_time || "09:00");
    const pricing = await calculateServicePricing(serviceId, doctorId, clinicId);
    const appt = await createWithAutoId(Appointment, "appointments", {
      status: "pending",
      start_date_time: `${appointmentDate} ${appointmentTime}:00`,
      user_id: Number(body.user_id || user.id),
      clinic_id: clinicId,
      doctor_id: doctorId,
      service_id: serviceId,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      duration: pricing.duration,
      service_price: pricing.service_price,
      service_amount: pricing.service_amount,
      total_amount: pricing.total_amount,
      appointment_extra_info: String(body.appointment_extra_info || body.description || ""),
      created_by: user.id,
    });
    const requestedTxType = body.transaction_type ? String(body.transaction_type) : body.payment_method ? String(body.payment_method) : null;
    const resolvedGateway = await resolveActiveBookingPaymentGateway(requestedTxType, {
      includeCash: true,
      includeWallet: true,
    });
    if (!resolvedGateway.ok) {
      return NextResponse.json({ status: false, message: resolvedGateway.message }, { status: 422 });
    }
    await createWithAutoId(AppointmentTransaction, "appointment_transactions", {
      appointment_id: Number(appt.id),
      transaction_type: resolvedGateway.gateway.id.toLowerCase(),
      total_amount: pricing.total_amount,
      payment_status: Number(body.payment_status || 0),
    });
    await dispatchNotification({
      type: "new_appointment",
      includeTemplateRoles: true,
      variables: {
        id: Number(appt.id),
        appointment_id: Number(appt.id),
        user_id: user.id,
        doctor_id: doctorId,
        clinic_id: Number(appt.clinic_id || 0),
        service_id: Number(appt.service_id || 0),
        appointment_date: String(appt.appointment_date || ""),
        appointment_time: String(appt.appointment_time || ""),
      },
      recipientUserIds: [user.id, doctorId].filter(Boolean),
    });
    const telemedRes = await provisionAppointmentTelemed(Number(appt.id), { sendEmail: true }).catch(() => ({ ok: false }));
    const freshAppt = telemedRes?.ok ? await Appointment.findOne({ id: Number(appt.id) }).lean() : appt;
    return NextResponse.json({ status: true, data: freshAppt, message: "Booking saved." }, { status: 201 });
  }

  if (endpoint === "update-status" && method === "POST") {
    const aid = Number(body.id || body.appointment_id || 0);
    const status = String(body.status || "confirmed");
    await Appointment.updateOne({ id: aid }, { $set: { status, updated_at: new Date() } });
    const a = await Appointment.findOne({ id: aid }).lean<Record<string, unknown>>();
    if (status === "checkout" && a) {
      await recordAppointmentCommissions({
        appointmentId: aid,
        doctorId: Number(a.doctor_id || 0),
        clinicId: Number(a.clinic_id || 0),
        finalTotalAmount: Number(a.total_amount || 0),
        paymentStatus: 1,
      });
    }
    if (a) {
      const notifType =
        status === "checkout"
          ? "checkout_appointment"
          : status === "cancelled"
          ? "cancel_appointment"
          : ["rejected", "decline", "declined"].includes(status)
          ? "reject_appointment"
          : status === "confirmed"
          ? "accept_appointment"
          : "change_appointment_status";
      await dispatchNotification({
        type: notifType,
        includeTemplateRoles: true,
        variables: {
          id: aid,
          appointment_id: aid,
          user_id: Number(a.user_id || 0),
          doctor_id: Number(a.doctor_id || 0),
          clinic_id: Number(a.clinic_id || 0),
          service_id: Number(a.service_id || 0),
          status,
          appointment_date: String(a.appointment_date || ""),
          appointment_time: String(a.appointment_time || ""),
        },
        recipientUserIds: [Number(a.user_id || 0), Number(a.doctor_id || 0)].filter(Boolean),
      });
    }
    return NextResponse.json({ status: true, message: "Status updated." });
  }

  if (endpoint === "encounter-list") {
    const q: Record<string, unknown> = { deleted_at: null };
    if (user.roles.includes("user")) q.user_id = user.id;
    else if (user.roles.includes("doctor")) q.doctor_id = user.id;
    return NextResponse.json({ status: true, data: await PatientEncounter.find(q).sort({ id: -1 }).limit(100).lean() });
  }

  if (endpoint === "encounter-detail") {
    const eid = Number(sp.get("encounter_id") || sp.get("id") || 0);
    const [enc, soap, history, prescriptions, reports, bodycharts, billing] = await Promise.all([
      PatientEncounter.findOne({ id: eid, deleted_at: null }).lean(),
      AppointmentPatientRecord.findOne({ encounter_id: eid }).lean(),
      EncounterMedicalHistory.find({ encounter_id: eid, deleted_at: null }).lean(),
      EncounterPrescription.find({ encounter_id: eid, deleted_at: null }).lean(),
      EncounterMedicalReport.find({ encounter_id: eid, deleted_at: null }).lean(),
      AppointmentPatientBodychart.find({ encounter_id: eid }).lean(),
      BillingRecord.findOne({ encounter_id: eid, deleted_at: null }).lean(),
    ]);
    return NextResponse.json({
      status: Boolean(enc),
      data: enc ? { ...enc, soap, history, prescriptions, reports, bodycharts, billing } : null,
    });
  }

  if (endpoint === "get-patient-wallet") {
    const w = await Wallet.findOne({ user_id: user.id }).lean<{ amount?: number }>();
    return NextResponse.json({ status: true, data: { wallet_amount: Number(w?.amount || 0) } });
  }

  if (endpoint === "get-wallet-history") {
    const list = await WalletHistory.find({ user_id: user.id }).sort({ id: -1 }).limit(100).lean();
    return NextResponse.json({ status: true, data: list });
  }

  if (endpoint === "other-members-list") {
    return NextResponse.json({ status: true, data: await OtherPatient.find({ user_id: user.id, deleted_at: null }).lean() });
  }

  if (endpoint === "save-other-patient" && method === "POST") {
    const created = await createWithAutoId(OtherPatient, "other_patients", { ...body, user_id: user.id });
    return NextResponse.json({ status: true, data: created, message: "Family member saved." });
  }

  if (endpoint === "save-rating" && method === "POST") {
    const created = await createWithAutoId(DoctorRating, "doctor_ratings", {
      doctor_id: Number(body.doctor_id),
      user_id: user.id,
      service_id: Number(body.service_id || 0) || null,
      rating: Number(body.rating || 5),
      title: String(body.title || ""),
      review_msg: String(body.review_msg || ""),
    });
    return NextResponse.json({ status: true, data: created, message: "Review submitted." });
  }

  if (endpoint === "incidence-list") {
    return NextResponse.json({ status: true, data: await Incidence.find({ user_id: user.id, deleted_at: null }).sort({ id: -1 }).lean() });
  }

  if (endpoint === "save-incidence" && method === "POST") {
    const created = await createWithAutoId(Incidence, "incidences", {
      user_id: user.id,
      title: String(body.title || ""),
      description: String(body.description || ""),
      email: String(body.email || user.email),
      phone: String(body.phone || user.mobile || ""),
      incident_type: 1,
    });
    await dispatchNotification({
      type: "new_incidence",
      includeTemplateRoles: true,
      variables: {
        id: Number(created.id),
        title: String(body.title || ""),
        description: String(body.description || ""),
        email: String(body.email || user.email),
        phone: String(body.phone || user.mobile || ""),
        user_id: user.id,
        user_name: user.full_name,
      },
    });
    return NextResponse.json({ status: true, data: created, message: "Incident reported." });
  }

  if (endpoint === "notification-list") {
    const list = await Notification.find({ notifiable_id: user.id }).sort({ created_at: -1 }).limit(50).lean<Array<Record<string, unknown>>>();
    return NextResponse.json({
      status: true,
      data: list.map((n) => formatStoredNotification(n, { portal: "frontend" })),
    });
  }

  // Bed Management Mobile APIs
  if (endpoint === "bed-type-list") {
    return NextResponse.json({ status: true, data: await BedType.find({ deleted_at: null }).lean() });
  }
  if (endpoint === "bed-list" || endpoint === "bed-status") {
    return NextResponse.json({ status: true, data: await BedMaster.find({ deleted_at: null }).lean() });
  }
  if (endpoint === "bed-allocation-list") {
    return NextResponse.json({ status: true, data: await BedAllocation.find({ deleted_at: null }).sort({ id: -1 }).lean() });
  }

  // Pharma Mobile APIs
  if (endpoint === "medicine/list" || endpoint === "medicine-list") {
    return NextResponse.json({ status: true, data: await Medicine.find({ deleted_at: null }).lean() });
  }
  if (endpoint === "medicine/categories") {
    return NextResponse.json({ status: true, data: await MedicineCategory.find({}).lean() });
  }
  if (endpoint === "medicine/forms") {
    return NextResponse.json({ status: true, data: await MedicineForm.find({}).lean() });
  }
  if (endpoint === "supplier/list") {
    return NextResponse.json({ status: true, data: await Supplier.find({ deleted_at: null }).lean() });
  }
  if (endpoint === "prescription/list") {
    return NextResponse.json({ status: true, data: await EncounterPrescription.find({ deleted_at: null }).sort({ id: -1 }).lean() });
  }

  return NextResponse.json({ status: false, message: `Endpoint /api/${endpoint} not found.` }, { status: 404 });
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ kivicare: string[] }> }) {
  return handleRequest(req, ctx, "GET");
}
export async function POST(req: NextRequest, ctx: { params: Promise<{ kivicare: string[] }> }) {
  return handleRequest(req, ctx, "POST");
}
export async function PUT(req: NextRequest, ctx: { params: Promise<{ kivicare: string[] }> }) {
  return handleRequest(req, ctx, "PUT");
}
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ kivicare: string[] }> }) {
  return handleRequest(req, ctx, "DELETE");
}

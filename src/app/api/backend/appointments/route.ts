import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  assertRecordTenantAccess,
  buildResourceTenantFilter,
  hasResourcePermission,
  resolveTenantScope,
} from "@/lib/rbac";
import {
  calculateServicePricing,
  recordAppointmentCommissions,
} from "@/lib/pricing";
import { processAppointmentCancellation } from "@/lib/payments";
import {
  getOrganizerFallbackSummary,
  isGoogleCalendarTokenConnected,
  provisionTelemedLink,
  provisionAppointmentTelemed,
  syncAppointmentTelemedReschedule,
  cancelAppointmentTelemedEvent,
} from "@/lib/telemed";
import { dispatchNotification, logActivity } from "@/lib/notifications";
import { getMediaMap } from "@/lib/media";
import { getPrimaryCurrency } from "@/lib/settings";
import { sortRecords, type SortDirection } from "@/lib/table-sort";
import {
  Appointment,
  AppointmentTransaction,
  BillingRecord,
  BillingItem,
  Clinic,
  ClinicsService,
  Doctor,
  PatientEncounter,
  Receptionist,
  User,
  Wallet,
  WalletHistory,
  BedAllocation,
  AppointmentPatientRecord,
  EncounterMedicalHistory,
  EncounterPrescription,
  EncounterMedicalReport,
  AppointmentPatientBodychart,
  createWithAutoId,
} from "@/models";

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(session, "appointments", "view")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const scope = await resolveTenantScope(session);
  const sp = request.nextUrl.searchParams;
  const singleId = Number(sp.get("id") || 0);
  const currency = await getPrimaryCurrency();

  // Single detailed appointment view
  if (singleId > 0) {
    const appt = await Appointment.findOne({ id: singleId, deleted_at: null }).lean<Record<string, unknown>>();
    if (!appt) {
      return NextResponse.json({ status: false, message: "Appointment not found" }, { status: 404 });
    }
    if (!(await assertRecordTenantAccess("appointments", appt, scope, session))) {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }

    const [patient, doctor, clinic, service, tx, encounter] = await Promise.all([
      User.findOne({ id: appt.user_id }).lean<Record<string, unknown>>(),
      User.findOne({ id: appt.doctor_id }).lean<Record<string, unknown>>(),
      Clinic.findOne({ id: appt.clinic_id }).lean<Record<string, unknown>>(),
      ClinicsService.findOne({ id: appt.service_id }).lean<Record<string, unknown>>(),
      AppointmentTransaction.findOne({ appointment_id: singleId }).sort({ id: -1 }).lean<Record<string, unknown>>(),
      PatientEncounter.findOne({ appointment_id: singleId, deleted_at: null }).lean<Record<string, unknown>>(),
    ]);

    const encId = encounter ? Number(encounter.id) : 0;
    const [soap, history, prescriptions, reports, bodycharts, billing, beds, userMedia, clinicMedia] =
      await Promise.all([
        AppointmentPatientRecord.findOne({
          $or: [{ appointment_id: singleId }, ...(encId ? [{ encounter_id: encId }] : [])],
        }).lean<Record<string, unknown>>(),
        encId
          ? EncounterMedicalHistory.find({ encounter_id: encId, deleted_at: null }).lean<Array<Record<string, unknown>>>()
          : [],
        encId
          ? EncounterPrescription.find({ encounter_id: encId, deleted_at: null }).lean<Array<Record<string, unknown>>>()
          : [],
        encId
          ? EncounterMedicalReport.find({ encounter_id: encId, deleted_at: null }).lean<Array<Record<string, unknown>>>()
          : [],
        AppointmentPatientBodychart.find({
          $or: [{ appointment_id: singleId }, ...(encId ? [{ encounter_id: encId }] : [])],
        }).lean<Array<Record<string, unknown>>>(),
        encId
          ? BillingRecord.findOne({ encounter_id: encId, deleted_at: null }).lean<Record<string, unknown>>()
          : null,
        encId
          ? BedAllocation.find({ encounter_id: encId, deleted_at: null }).lean<Array<Record<string, unknown>>>()
          : [],
        getMediaMap("User", [Number(appt.user_id || 0), Number(appt.doctor_id || 0)].filter(Boolean)),
        getMediaMap("Clinic", [Number(appt.clinic_id || 0)].filter(Boolean)),
      ]);

    const [bcMedia, organizerSummary] = await Promise.all([
      bodycharts.length
        ? getMediaMap("AppointmentPatientBodychart", bodycharts.map((b) => Number(b.id)))
        : Promise.resolve(new Map<number, string>()),
      getOrganizerFallbackSummary(Number(appt.clinic_id || 0)),
    ]);

    const billingItems = billing
      ? await BillingItem.find({ billing_id: Number(billing.id), deleted_at: null }).lean<Array<Record<string, unknown>>>()
      : [];

    return NextResponse.json({
      status: true,
      currency,
      data: {
        ...appt,
        meet_link: appt.meet_link || null,
        meeting_type:
          appt.meeting_type ||
          (String(appt.meet_link || appt.join_video_link || "").includes("meet.google.com")
            ? "google_meet"
            : appt.join_video_link
            ? "zoom"
            : null),
        doctor_google_connected: isGoogleCalendarTokenConnected(doctor),
        organizer_fallback_ready: organizerSummary.fallback_enabled && organizerSummary.scope_ok,
        organizer_scope_missing: organizerSummary.connected && organizerSummary.scope_missing,
        organizer_email: organizerSummary.email,
        patient: patient
          ? {
              id: Number(patient.id),
              full_name: `${patient.first_name || ""} ${patient.last_name || ""}`.trim(),
              email: patient.email,
              mobile: patient.mobile,
              gender: patient.gender,
              date_of_birth: patient.date_of_birth,
              profile_image: userMedia.get(Number(patient.id)) || "/img/avatar/avatar.webp",
            }
          : null,
        doctor: doctor
          ? {
              id: Number(doctor.id),
              full_name: `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim(),
              email: doctor.email,
              mobile: doctor.mobile,
              profile_image: userMedia.get(Number(doctor.id)) || "/img/avatar/avatar.webp",
            }
          : null,
        clinic: clinic
          ? {
              id: Number(clinic.id),
              name: clinic.name,
              address: clinic.address,
              contact_number: clinic.contact_number,
              email: clinic.email,
              image: clinicMedia.get(Number(clinic.id)) || "/img/clinic.png",
            }
          : null,
        service: service
          ? {
              id: Number(service.id),
              name: service.name,
              charges: Number(service.charges || 0),
              duration_min: Number(service.duration_min || 30),
              is_video_consult: Number(service.is_video_consultancy ?? service.is_video_consult ?? 0),
            }
          : null,
        transaction: tx,
        encounter,
        soap,
        history,
        prescriptions,
        reports,
        bodycharts: bodycharts.map((b, idx) => {
          const rawName = String(b.name || "");
          const rawDesc = String(b.description || "");
          const rawImg = bcMedia.get(Number(b.id)) || String(b.file_url || "");
          return {
            ...b,
            name: rawName.startsWith("eyJ") ? `Anatomical Body Chart #${b.id || idx + 1}` : rawName || "Body Chart",
            description: rawDesc.startsWith("eyJ") ? "Clinical anatomical annotation" : rawDesc,
            image_url: rawImg && !rawImg.includes("127.0.0.1") ? rawImg : "/dummy-images/body-chart/body_chart_4.png",
          };
        }),
        billing: billing ? { ...billing, items: billingItems } : null,
        bedAllocations: beds,
      },
    });
  }

  // List appointments with filters & role scoping
  const page = Math.max(1, Number(sp.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit") || 15)));
  const search = (sp.get("search") || "").trim();
  const status = sp.get("status") || "";
  const paymentStatus = sp.get("payment_status") || "";
  const clinicId = Number(sp.get("clinic_id") || 0);
  const doctorId = Number(sp.get("doctor_id") || 0);
  const userIdFilter = Number(sp.get("user_id") || 0);
  const serviceIdFilter = Number(sp.get("service_id") || 0);
  const consultationType = (sp.get("consultation_type") || "").trim();
  const dateFrom = sp.get("date_from") || "";
  const dateTo = sp.get("date_to") || "";
  const sortBy = (sp.get("sortBy") || "").trim();
  const sortDir = (sp.get("sortDir") || "") as SortDirection;

  const query: Record<string, unknown> = { deleted_at: null };
  if (status) query.status = status;
  if (clinicId) query.clinic_id = clinicId;
  if (doctorId) query.doctor_id = doctorId;
  if (userIdFilter) query.user_id = userIdFilter;
  if (serviceIdFilter) query.service_id = serviceIdFilter;
  if (consultationType === "online" || consultationType === "video") {
    const teleSvcIds = (
      await ClinicsService.find({ is_video_consultancy: 1, deleted_at: null })
        .select({ id: 1 })
        .lean<Array<{ id: number }>>()
    ).map((s) => Number(s.id));
    query.service_id = serviceIdFilter ? serviceIdFilter : { $in: teleSvcIds.length ? teleSvcIds : [-1] };
  } else if (consultationType === "in_clinic") {
    const inclSvcIds = (
      await ClinicsService.find({ is_video_consultancy: { $ne: 1 }, deleted_at: null })
        .select({ id: 1 })
        .lean<Array<{ id: number }>>()
    ).map((s) => Number(s.id));
    query.service_id = serviceIdFilter ? serviceIdFilter : { $in: inclSvcIds.length ? inclSvcIds : [-1] };
  }
  if (dateFrom || dateTo) {
    const rng: Record<string, string> = {};
    if (dateFrom) rng.$gte = dateFrom;
    if (dateTo) rng.$lte = dateTo;
    query.appointment_date = rng;
  }

  // Role scoping via unified tenant filter
  const tenantFilter = await buildResourceTenantFilter("appointments", scope, session);
  const andFilters: Record<string, unknown>[] = [];
  if (tenantFilter) andFilters.push(tenantFilter);

  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const matchedUsers = await User.find({
      $or: [{ first_name: rx }, { last_name: rx }, { email: rx }, { mobile: rx }],
    }).lean<Array<{ id: number }>>();
    const uids = matchedUsers.map((u) => Number(u.id));
    const numSearch = Number(search);
    andFilters.push({
      $or: [
        { status: rx },
        { appointment_date: rx },
        ...(uids.length ? [{ user_id: { $in: uids } }, { doctor_id: { $in: uids } }] : []),
        ...(Number.isFinite(numSearch) && numSearch > 0 ? [{ id: numSearch }] : []),
      ],
    });
  }
  if (andFilters.length === 1) Object.assign(query, andFilters[0]);
  else if (andFilters.length > 1) query.$and = andFilters;

  const isComputedSort = Boolean(sortBy && !["id", "appointment_date", "total_amount", "status"].includes(sortBy));
  const nativeSortField =
    sortBy && sortDir && !isComputedSort ? { [sortBy]: sortDir === "asc" ? 1 : -1, id: -1 } : { id: -1 };
  const [totalRaw, appts] = await Promise.all([
    Appointment.countDocuments(query),
    isComputedSort
      ? Appointment.find(query).sort({ id: -1 }).limit(1500).lean<Array<Record<string, unknown>>>()
      : paymentStatus !== ""
      ? Appointment.find(query).sort(nativeSortField as Record<string, 1 | -1>).limit(1500).lean<Array<Record<string, unknown>>>()
      : Appointment.find(query)
          .sort(nativeSortField as Record<string, 1 | -1>)
          .skip((page - 1) * limit)
          .limit(limit)
          .lean<Array<Record<string, unknown>>>(),
  ]);

  const apptIds = appts.map((a) => Number(a.id));
  const userIds = Array.from(
    new Set(appts.flatMap((a) => [Number(a.user_id || 0), Number(a.doctor_id || 0)]).filter(Boolean))
  );
  const clinicIds = Array.from(new Set(appts.map((a) => Number(a.clinic_id || 0)).filter(Boolean)));
  const serviceIds = Array.from(new Set(appts.map((a) => Number(a.service_id || 0)).filter(Boolean)));

  const [users, clinics, services, txs, encounters, userMedia, globalOrganizerSummary] = await Promise.all([
    User.find({ id: { $in: userIds } }).lean<Array<Record<string, unknown>>>(),
    Clinic.find({ id: { $in: clinicIds } }).lean<Array<Record<string, unknown>>>(),
    ClinicsService.find({ id: { $in: serviceIds } }).lean<Array<Record<string, unknown>>>(),
    AppointmentTransaction.find({ appointment_id: { $in: apptIds } }).lean<Array<Record<string, unknown>>>(),
    PatientEncounter.find({ appointment_id: { $in: apptIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    getMediaMap("User", userIds),
    getOrganizerFallbackSummary(),
  ]);

  const userMap = new Map(users.map((u) => [Number(u.id), u]));
  const clinicMap = new Map(clinics.map((c) => [Number(c.id), c]));
  const serviceMap = new Map(services.map((s) => [Number(s.id), s]));
  const txMap = new Map(txs.map((t) => [Number(t.appointment_id), t]));
  const encMap = new Map(encounters.map((e) => [Number(e.appointment_id), e]));

  let enriched = appts.map((a) => {
    const id = Number(a.id);
    const pat = userMap.get(Number(a.user_id));
    const doc = userMap.get(Number(a.doctor_id));
    const cl = clinicMap.get(Number(a.clinic_id));
    const svc = serviceMap.get(Number(a.service_id));
    const tx = txMap.get(id);
    const enc = encMap.get(id);
    return {
      id,
      appointment_date: a.appointment_date,
      appointment_time: a.appointment_time,
      status: a.status,
      total_amount: Number(a.total_amount || 0),
      service_amount: Number(a.service_amount || 0),
      advance_paid_amount: Number(a.advance_paid_amount || 0),
      cancellation_charge_amount: Number(a.cancellation_charge_amount || 0),
      user_id: Number(a.user_id || 0),
      patient_name: pat ? `${pat.first_name || ""} ${pat.last_name || ""}`.trim() : `Patient #${a.user_id}`,
      patient_email: pat?.email || "",
      patient_image: userMedia.get(Number(a.user_id)) || "/img/avatar/avatar.webp",
      doctor_id: Number(a.doctor_id || 0),
      doctor_name: doc ? `${doc.first_name || ""} ${doc.last_name || ""}`.trim() : `Doctor #${a.doctor_id}`,
      doctor_image: userMedia.get(Number(a.doctor_id)) || "/img/avatar/avatar.webp",
      clinic_id: Number(a.clinic_id || 0),
      clinic_name: cl?.name || `Clinic #${a.clinic_id}`,
      service_id: Number(a.service_id || 0),
      service_name: svc?.name || `Service #${a.service_id}`,
      is_video_consult: Number(svc?.is_video_consultancy ?? svc?.is_video_consult ?? 0),
      payment_status: Number(tx?.payment_status ?? 0),
      transaction_type: String(tx?.transaction_type || "cash"),
      encounter_id: enc ? Number(enc.id) : null,
      encounter_status: enc ? Number(enc.status) : null,
      start_video_link: a.start_video_link || null,
      join_video_link: a.join_video_link || null,
      meet_link: a.meet_link || null,
      meeting_type:
        a.meeting_type ||
        (String(a.meet_link || a.join_video_link || "").includes("meet.google.com")
          ? "google_meet"
          : a.join_video_link
          ? "zoom"
          : null),
      doctor_google_connected: isGoogleCalendarTokenConnected(doc),
      organizer_fallback_ready: globalOrganizerSummary.fallback_enabled && globalOrganizerSummary.scope_ok,
      organizer_scope_missing: globalOrganizerSummary.connected && globalOrganizerSummary.scope_missing,
    };
  });

  if (paymentStatus !== "") {
    enriched = enriched.filter((r) => String(r.payment_status) === paymentStatus);
  }
  if (isComputedSort && sortBy && sortDir) {
    enriched = sortRecords(enriched, sortBy, sortDir);
  }
  const finalTotal = paymentStatus !== "" ? enriched.length : isComputedSort ? enriched.length : totalRaw;
  const pagedData =
    isComputedSort || paymentStatus !== ""
      ? enriched.slice((page - 1) * limit, page * limit)
      : enriched;

  return NextResponse.json({
    status: true,
    currency,
    data: pagedData,
    pagination: { total: finalTotal, page, limit, pages: Math.max(1, Math.ceil(finalTotal / limit)) },
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(session, "appointments", "add")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const scope = await resolveTenantScope(session);
  const body = await request.json();

  const userId = Number(body.user_id || 0);
  const clinicId = Number(body.clinic_id || 0);
  const doctorId = Number(body.doctor_id || 0);
  const serviceId = Number(body.service_id || 0);
  const appointmentDate = String(body.appointment_date || new Date().toISOString().slice(0, 10));
  const appointmentTime = String(body.appointment_time || "09:00");
  const status = String(body.status || "confirmed");
  const paymentStatus = Number(body.payment_status ?? 0);
  const transactionType = String(body.transaction_type || "cash");

  if (!userId || !clinicId || !doctorId || !serviceId) {
    return NextResponse.json(
      { status: false, message: "Patient, Clinic, Doctor and Service are required." },
      { status: 422 }
    );
  }
  if (!scope.isSuperAdmin && scope.clinicIds.length > 0 && !scope.clinicIds.includes(clinicId)) {
    return NextResponse.json({ status: false, message: "Forbidden: clinic outside your scope." }, { status: 403 });
  }

  // Resolve doctor user_id if Doctor.id was supplied
  let doctorUserId = doctorId;
  const docByRow = await Doctor.findOne({ $or: [{ doctor_id: doctorId }, { id: doctorId }] }).lean<{
    doctor_id?: number;
  }>();
  if (docByRow?.doctor_id) doctorUserId = Number(docByRow.doctor_id);

  const pricing = await calculateServicePricing(serviceId, doctorUserId, clinicId);
  const serviceDoc = await ClinicsService.findOne({ id: serviceId }).lean<Record<string, unknown>>();
  const [patientDoc, doctorDoc, clinicDoc] = await Promise.all([
    User.findOne({ id: userId }).lean<Record<string, unknown>>(),
    User.findOne({ id: doctorUserId }).lean<Record<string, unknown>>(),
    Clinic.findOne({ id: clinicId }).lean<Record<string, unknown>>(),
  ]);
  const startDateTime = `${appointmentDate} ${appointmentTime}:00`;

  const appt = await createWithAutoId(Appointment, "appointments", {
    status,
    start_date_time: startDateTime,
    user_id: userId,
    clinic_id: clinicId,
    doctor_id: doctorUserId,
    service_id: serviceId,
    appointment_date: appointmentDate,
    appointment_time: appointmentTime,
    duration: pricing.duration,
    service_price: pricing.service_price,
    service_amount: pricing.service_amount,
    total_amount: pricing.total_amount,
    advance_payment_amount: pricing.advance_payment_percentage,
    advance_paid_amount: paymentStatus === 1 ? pricing.total_amount : 0,
    appointment_extra_info: String(body.description || ""),
    created_by: session.id,
  });

  const apptId = Number(appt.id);

  // Auto-provision telemed link if video consult
  if (Number(serviceDoc?.is_video_consultancy ?? serviceDoc?.is_video_consult ?? 0) === 1) {
    const meeting = await provisionTelemedLink({
      appointmentId: apptId,
      serviceName: pricing.service_name,
      startTimeIso: new Date(`${appointmentDate}T${appointmentTime.slice(0, 5)}:00Z`).toISOString(),
      durationMinutes: pricing.duration,
      doctorId: doctorUserId,
      clinicId,
      patientName: patientDoc ? `${patientDoc.first_name || ""} ${patientDoc.last_name || ""}`.trim() : undefined,
      patientEmail: patientDoc?.email ? String(patientDoc.email) : undefined,
      doctorName: doctorDoc ? `${doctorDoc.first_name || ""} ${doctorDoc.last_name || ""}`.trim() : undefined,
      doctorEmail: doctorDoc?.email ? String(doctorDoc.email) : undefined,
      clinicName: clinicDoc?.name ? String(clinicDoc.name) : undefined,
      appointmentDate,
      appointmentTime: appointmentTime.slice(0, 5),
      description: String(body.description || ""),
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
    transaction_type: transactionType,
    total_amount: pricing.total_amount,
    tax_percentage: JSON.stringify(pricing.exclusive_tax_data),
    inclusive_tax: JSON.stringify(pricing.inclusive_tax_data),
    inclusive_tax_price: pricing.total_inclusive_tax,
    discount_type: pricing.discount_type,
    discount_value: pricing.discount_value,
    discount_amount: pricing.discount_amount,
    payment_status: paymentStatus,
    created_by: session.id,
  });

  // Auto-create Encounter if directly created as check_in or checkout
  if (status === "check_in" || status === "checkout") {
    const enc = await createWithAutoId(PatientEncounter, "patient_encounters", {
      encounter_date: appointmentDate,
      user_id: userId,
      clinic_id: clinicId,
      doctor_id: doctorUserId,
      appointment_id: apptId,
      description: String(body.description || ""),
      status: status === "checkout" ? 0 : 1,
      created_by: session.id,
    });
    const br = await createWithAutoId(BillingRecord, "billing_record", {
      encounter_id: Number(enc.id),
      user_id: userId,
      clinic_id: clinicId,
      doctor_id: doctorUserId,
      service_id: serviceId,
      service_name: pricing.service_name,
      total_amount: pricing.service_amount,
      service_amount: pricing.service_amount,
      discount_amount: pricing.discount_amount,
      discount_type: pricing.discount_type,
      discount_value: pricing.discount_value,
      tax_data: JSON.stringify(pricing.exclusive_tax_data),
      final_tax_amount: pricing.total_exclusive_tax,
      date: appointmentDate,
      payment_status: paymentStatus,
      final_total_amount: pricing.total_amount,
      status: 1,
      created_by: session.id,
    });
    await createWithAutoId(BillingItem, "billing_item", {
      billing_id: Number(br.id),
      item_id: serviceId,
      item_name: pricing.service_name,
      quantity: 1,
      service_amount: pricing.service_price,
      discount_value: pricing.discount_value,
      discount_type: pricing.discount_type,
      total_amount: pricing.service_amount,
      inclusive_tax_amount: pricing.total_inclusive_tax,
      inclusive_tax: JSON.stringify(pricing.inclusive_tax_data),
    });
  }

  if (status === "checkout" || paymentStatus === 1) {
    await recordAppointmentCommissions({
      appointmentId: apptId,
      doctorId: doctorUserId,
      clinicId,
      finalTotalAmount: pricing.total_amount,
      exclusiveTaxAmount: pricing.total_exclusive_tax,
      paymentStatus,
    });
  }

  await dispatchNotification({
    type: "new_appointment",
    variables: {
      id: apptId,
      user_id: userId,
      doctor_id: doctorUserId,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      service_name: pricing.service_name,
    },
    recipientUserIds: [userId, doctorUserId],
  });

  await logActivity({
    logName: "appointments",
    event: "created",
    description: `Created appointment #${apptId}`,
    subjectType: "appointments",
    subjectId: apptId,
    causerId: session.id,
  });

  return NextResponse.json({ status: true, data: appt, message: "Appointment created." }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(session, "appointments", "edit")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const scope = await resolveTenantScope(session);
  const body = await request.json();
  const id = Number(body.id || 0);
  if (!id) return NextResponse.json({ status: false, message: "Missing appointment id" }, { status: 422 });

  const appt = await Appointment.findOne({ id, deleted_at: null }).lean<Record<string, unknown>>();
  if (!appt) return NextResponse.json({ status: false, message: "Appointment not found" }, { status: 404 });
  if (!(await assertRecordTenantAccess("appointments", appt, scope, session))) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  const nextStatus = body.status !== undefined ? String(body.status) : String(appt.status);
  const nextPayStatus = body.payment_status !== undefined ? Number(body.payment_status) : undefined;
  const reason = body.reason ? String(body.reason) : undefined;

  const updates: Record<string, unknown> = { status: nextStatus, updated_at: new Date(), updated_by: session.id };
  if (reason) updates.reason = reason;
  const nextDate = body.appointment_date !== undefined ? String(body.appointment_date) : undefined;
  const nextTime = body.appointment_time !== undefined ? String(body.appointment_time) : undefined;
  const scheduleChanged = Boolean(
    (nextDate && nextDate !== String(appt.appointment_date || "")) ||
    (nextTime && nextTime !== String(appt.appointment_time || ""))
  );
  if (nextDate) {
    updates.appointment_date = nextDate;
    const tStr = (nextTime || String(appt.appointment_time || "09:00")).slice(0, 5);
    updates.start_date_time = `${nextDate} ${tStr}:00`;
  }
  if (nextTime) {
    updates.appointment_time = nextTime;
    const dStr = nextDate || String(appt.appointment_date || new Date().toISOString().slice(0, 10));
    updates.start_date_time = `${dStr} ${nextTime.slice(0, 5)}:00`;
  }

  // Handle cancellation charge & wallet refund/deduction matching PHP AppointmentsController
  if (nextStatus === "cancelled") {
    const resCancel = await processAppointmentCancellation({
      appointmentId: id,
      reason: reason || "Cancelled by staff",
      actorId: session.id,
      actorName: session.full_name,
    });
    if (!resCancel.ok) {
      return NextResponse.json({ status: false, message: resCancel.message }, { status: resCancel.statusCode || 422 });
    }
    return NextResponse.json({
      status: true,
      refund_amount: resCancel.refundAmount,
      wallet_deduct: resCancel.walletDeduct,
      cancellation_charge_amount: resCancel.cancellationChargeAmount,
      message: resCancel.message,
    });
  }

  await Appointment.updateOne({ id }, { $set: updates });

  // Reschedule Google Calendar event or auto-provision Telemed on confirmation/check-in
  if (scheduleChanged && appt.google_event_id) {
    await syncAppointmentTelemedReschedule(id).catch(() => undefined);
  }
  if (
    ["confirmed", "check_in"].includes(nextStatus) &&
    !appt.meet_link &&
    !appt.join_video_link
  ) {
    await provisionAppointmentTelemed(id).catch(() => undefined);
  }

  if (nextPayStatus !== undefined) {
    await AppointmentTransaction.updateOne(
      { appointment_id: id },
      { $set: { payment_status: nextPayStatus, updated_at: new Date() } }
    );
    await BillingRecord.updateMany(
      { encounter_id: { $exists: true }, user_id: appt.user_id, doctor_id: appt.doctor_id, date: appt.appointment_date },
      { $set: { payment_status: nextPayStatus } }
    );
  }

  // Auto-create PatientEncounter + BillingRecord on check_in
  let encounterId: number | null = null;
  if (nextStatus === "check_in" || nextStatus === "checkout") {
    let enc = await PatientEncounter.findOne({ appointment_id: id, deleted_at: null }).lean<Record<string, unknown>>();
    if (!enc) {
      const createdEnc = await createWithAutoId(PatientEncounter, "patient_encounters", {
        encounter_date: String(appt.appointment_date || new Date().toISOString().slice(0, 10)),
        user_id: Number(appt.user_id),
        clinic_id: Number(appt.clinic_id),
        doctor_id: Number(appt.doctor_id),
        appointment_id: id,
        description: String(appt.appointment_extra_info || ""),
        status: nextStatus === "checkout" ? 0 : 1,
        created_by: session.id,
      });
      enc = createdEnc as Record<string, unknown>;
      const svc = await ClinicsService.findOne({ id: Number(appt.service_id) }).lean<Record<string, unknown>>();
      const tx = await AppointmentTransaction.findOne({ appointment_id: id }).lean<Record<string, unknown>>();
      const br = await createWithAutoId(BillingRecord, "billing_record", {
        encounter_id: Number(enc.id),
        user_id: Number(appt.user_id),
        clinic_id: Number(appt.clinic_id),
        doctor_id: Number(appt.doctor_id),
        service_id: Number(appt.service_id),
        service_name: String(svc?.name || "Consultation"),
        total_amount: Number(appt.service_amount || appt.total_amount || 0),
        service_amount: Number(appt.service_amount || appt.service_price || 0),
        discount_amount: Number(tx?.discount_amount || 0),
        discount_type: tx?.discount_type || null,
        discount_value: Number(tx?.discount_value || 0),
        tax_data: tx?.tax_percentage || "[]",
        final_tax_amount: Math.max(0, Math.round((Number(appt.total_amount || 0) - Number(appt.service_amount || 0)) * 100) / 100),
        date: String(appt.appointment_date || new Date().toISOString().slice(0, 10)),
        payment_status: Number(nextPayStatus ?? tx?.payment_status ?? 0),
        final_total_amount: Number(appt.total_amount || 0),
        status: 1,
        created_by: session.id,
      });
      await createWithAutoId(BillingItem, "billing_item", {
        billing_id: Number(br.id),
        item_id: Number(appt.service_id),
        item_name: String(svc?.name || "Consultation"),
        quantity: 1,
        service_amount: Number(appt.service_price || appt.service_amount || 0),
        discount_value: Number(tx?.discount_value || 0),
        discount_type: tx?.discount_type || null,
        total_amount: Number(appt.service_amount || appt.total_amount || 0),
        inclusive_tax_amount: Number(tx?.inclusive_tax_price || 0),
        inclusive_tax: tx?.inclusive_tax || "[]",
      });
    } else if (nextStatus === "checkout" && Number(enc.status) !== 0) {
      await PatientEncounter.updateOne({ id: Number(enc.id) }, { $set: { status: 0, updated_at: new Date() } });
    }
    encounterId = Number(enc.id);
  }

  // Trigger commissions on checkout or payment paid
  const latestTx = await AppointmentTransaction.findOne({ appointment_id: id }).lean<Record<string, unknown>>();
  const effectivePayStatus = Number(nextPayStatus ?? latestTx?.payment_status ?? 0);
  if (nextStatus === "checkout" || effectivePayStatus === 1) {
    await recordAppointmentCommissions({
      appointmentId: id,
      doctorId: Number(appt.doctor_id || 0),
      clinicId: Number(appt.clinic_id || 0),
      finalTotalAmount: Number(appt.total_amount || 0),
      paymentStatus: effectivePayStatus,
    });
  }

  const notifType =
    nextStatus === "checkout"
      ? "checkout_appointment"
      : nextStatus === "cancelled"
      ? "cancel_appointment"
      : nextStatus === "confirmed"
      ? "accept_appointment"
      : "change_appointment_status";

  await dispatchNotification({
    type: notifType,
    variables: {
      id,
      user_id: Number(appt.user_id),
      doctor_id: Number(appt.doctor_id),
      status: nextStatus,
      appointment_date: appt.appointment_date,
      appointment_time: appt.appointment_time,
    },
    recipientUserIds: [Number(appt.user_id), Number(appt.doctor_id)].filter(Boolean),
  });

  await logActivity({
    logName: "appointments",
    event: "updated",
    description: `Updated appointment #${id} status=${nextStatus}`,
    subjectType: "appointments",
    subjectId: id,
    causerId: session.id,
  });

  return NextResponse.json({
    status: true,
    encounter_id: encounterId,
    message: "Appointment updated.",
  });
}

export async function DELETE(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!hasResourcePermission(session, "appointments", "delete")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  const id = Number(request.nextUrl.searchParams.get("id") || 0);
  if (!id) return NextResponse.json({ status: false, message: "Missing id" }, { status: 422 });

  await connectDB();
  const scope = await resolveTenantScope(session);
  const appt = await Appointment.findOne({ id, deleted_at: null }).lean<Record<string, unknown>>();
  if (!appt) return NextResponse.json({ status: false, message: "Appointment not found" }, { status: 404 });
  if (!(await assertRecordTenantAccess("appointments", appt, scope, session))) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }
  await cancelAppointmentTelemedEvent(id).catch(() => undefined);
  await Appointment.updateOne({ id }, { $set: { deleted_at: new Date(), deleted_by: session.id } });
  return NextResponse.json({ status: true, message: "Appointment deleted." });
}

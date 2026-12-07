import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { calculateCancellationCharge } from "@/lib/pricing";
import { creditWallet, initiatePaymentGateway } from "@/lib/payments";
import { dispatchNotification } from "@/lib/notifications";
import {
  Appointment,
  AppointmentTransaction,
  Clinic,
  ClinicsService,
  User,
  PatientEncounter,
  EncounterMedicalHistory,
  EncounterMedicalReport,
  EncounterPrescription,
  EncounterPrescriptionBillingDetail,
  AppointmentPatientBodychart,
  AppointmentPatientRecord,
  BedAllocation,
  BedMaster,
  BedType,
  DoctorRating,
  BillingRecord,
  createWithAutoId,
} from "@/models";
import { getMediaMap, getModelMediaList } from "@/lib/media";
import { resolvePublicAssetUrl } from "@/lib/r2";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const idParam = request.nextUrl.searchParams.get("id");

  // Single appointment detail with full encounter, SOAP, bodychart, prescriptions, bed allocations, review
  if (idParam) {
    const id = Number(idParam);
    const appt = await Appointment.findOne({ id, user_id: user.id, deleted_at: null }).lean<Record<string, unknown>>();
    if (!appt) return NextResponse.json({ status: false, message: "Appointment not found" }, { status: 404 });

    const [tx, clinic, service, doctor, encounter, review, uploadedReports] = await Promise.all([
      AppointmentTransaction.findOne({ appointment_id: id }).lean<Record<string, unknown>>(),
      Clinic.findOne({ id: appt.clinic_id }).lean<Record<string, unknown>>(),
      ClinicsService.findOne({ id: appt.service_id }).lean<Record<string, unknown>>(),
      User.findOne({ id: appt.doctor_id }).lean<Record<string, unknown>>(),
      PatientEncounter.findOne({ appointment_id: id, deleted_at: null }).lean<Record<string, unknown>>(),
      DoctorRating.findOne({ doctor_id: appt.doctor_id, user_id: user.id }).lean<Record<string, unknown>>(),
      getModelMediaList("Appointment", id, "file_url"),
    ]);

    let encounterDetails = null;
    let bedAllocations: Array<Record<string, unknown>> = [];
    if (encounter) {
      const eid = Number(encounter.id);
      const [history, reports, prescriptions, rxBill, bodycharts, soap, billing, beds] = await Promise.all([
        EncounterMedicalHistory.find({ encounter_id: eid }).lean<Array<Record<string, unknown>>>(),
        EncounterMedicalReport.find({ encounter_id: eid }).lean<Array<Record<string, unknown>>>(),
        EncounterPrescription.find({ encounter_id: eid, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
        EncounterPrescriptionBillingDetail.findOne({ encounter_id: eid }).lean<Record<string, unknown>>(),
        AppointmentPatientBodychart.find({ $or: [{ encounter_id: eid }, { appointment_id: id }] }).lean<Array<Record<string, unknown>>>(),
        AppointmentPatientRecord.findOne({ $or: [{ encounter_id: eid }, { appointment_id: id }] }).lean<Record<string, unknown>>(),
        BillingRecord.findOne({ encounter_id: eid }).lean<Record<string, unknown>>(),
        BedAllocation.find({ encounter_id: eid, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      ]);

      const [bedMasterIds, bedTypeIds, bcMedia] = [
        beds.map((b) => Number(b.bed_master_id)).filter(Boolean),
        beds.map((b) => Number(b.bed_type_id)).filter(Boolean),
        bodycharts.length
          ? await getMediaMap("AppointmentPatientBodychart", bodycharts.map((b) => Number(b.id)))
          : new Map<number, string>(),
      ];
      const [masters, types] = await Promise.all([
        BedMaster.find({ id: { $in: bedMasterIds } }).lean<Array<Record<string, unknown>>>(),
        BedType.find({ id: { $in: bedTypeIds } }).lean<Array<Record<string, unknown>>>(),
      ]);
      const mMap = new Map(masters.map((m) => [Number(m.id), m]));
      const tMap = new Map(types.map((t) => [Number(t.id), t]));
      bedAllocations = beds.map((b) => ({
        ...b,
        bed_name: mMap.get(Number(b.bed_master_id))?.bed || "",
        bed_type_name: tMap.get(Number(b.bed_type_id))?.type || "",
      }));

      encounterDetails = {
        ...encounter,
        problems: history.filter((h) => h.type === "encounter_problem"),
        observations: history.filter((h) => h.type === "encounter_observations"),
        notes: history.filter((h) => h.type === "encounter_note" || h.type === "encounter_notes"),
        reports,
        prescriptions,
        prescription_billing: rxBill,
        bodycharts: bodycharts.map((b, idx) => {
          const rawName = String(b.name || "");
          const rawDesc = String(b.description || "");
          const rawImg = bcMedia.get(Number(b.id)) || resolvePublicAssetUrl(String(b.file_url || ""), "");
          return {
            ...b,
            name: rawName.startsWith("eyJ") ? `Anatomical Body Chart #${b.id || idx + 1}` : rawName || "Body Chart",
            description: rawDesc.startsWith("eyJ") ? "Clinical anatomical diagram" : rawDesc,
            image_url: rawImg && !rawImg.includes("127.0.0.1") ? rawImg : "/dummy-images/body-chart/body_chart_4.png",
          };
        }),
        soap,
        billing,
      };
    }

    return NextResponse.json({
      status: true,
      data: {
        ...appt,
        transaction: tx,
        clinic,
        service,
        doctor: doctor
          ? {
              id: doctor.id,
              full_name: `Dr. ${doctor.first_name || ""} ${doctor.last_name || ""}`.trim(),
              email: doctor.email,
              mobile: doctor.mobile,
            }
          : null,
        encounter: encounterDetails,
        bed_allocations: bedAllocations,
        uploaded_reports: uploadedReports,
        review,
      },
    });
  }

  // List patient appointments with tabs & filters
  const tab = request.nextUrl.searchParams.get("tab") || "all";
  const status = request.nextUrl.searchParams.get("status") || "";
  const filter: Record<string, unknown> = { user_id: user.id, deleted_at: null };
  if (tab === "upcoming") filter.status = { $nin: ["checkout", "cancelled"] };
  else if (tab === "completed") filter.status = "checkout";
  if (status) filter.status = status;

  const list = await Appointment.find(filter).sort({ id: -1 }).lean<Array<Record<string, unknown>>>();
  const apptIds = list.map((a) => Number(a.id));
  const clinicIds = Array.from(new Set(list.map((a) => Number(a.clinic_id)).filter(Boolean)));
  const serviceIds = Array.from(new Set(list.map((a) => Number(a.service_id)).filter(Boolean)));
  const doctorIds = Array.from(new Set(list.map((a) => Number(a.doctor_id)).filter(Boolean)));

  const [txs, clinics, services, doctors, encounters] = await Promise.all([
    AppointmentTransaction.find({ appointment_id: { $in: apptIds } }).lean<Array<Record<string, unknown>>>(),
    Clinic.find({ id: { $in: clinicIds } }).lean<Array<Record<string, unknown>>>(),
    ClinicsService.find({ id: { $in: serviceIds } }).lean<Array<Record<string, unknown>>>(),
    User.find({ id: { $in: doctorIds } }).lean<Array<Record<string, unknown>>>(),
    PatientEncounter.find({ appointment_id: { $in: apptIds } }).lean<Array<Record<string, unknown>>>(),
  ]);

  const txMap = new Map(txs.map((t) => [Number(t.appointment_id), t]));
  const cMap = new Map(clinics.map((c) => [Number(c.id), c]));
  const sMap = new Map(services.map((s) => [Number(s.id), s]));
  const dMap = new Map(doctors.map((d) => [Number(d.id), d]));
  const eMap = new Map(encounters.map((e) => [Number(e.appointment_id), e]));

  const rows = list.map((a) => {
    const id = Number(a.id);
    const d = dMap.get(Number(a.doctor_id));
    const tx = txMap.get(id) || null;
    const paidAmount =
      Number(tx?.payment_status) === 1
        ? Number(a.total_amount || 0)
        : Number(a.advance_paid_amount || 0);
    const cancelCharge = Number(a.cancellation_charge_amount || 0);
    const refundAmount =
      a.status === "cancelled" && String(tx?.transaction_type || "cash") !== "cash" && paidAmount > 0
        ? Math.round((paidAmount - cancelCharge) * 100) / 100
        : null;
    return {
      ...a,
      transaction: tx,
      refund_amount: refundAmount,
      clinic_name: String(cMap.get(Number(a.clinic_id))?.name || ""),
      service_name: String(sMap.get(Number(a.service_id))?.name || ""),
      is_video_consultancy: Number(sMap.get(Number(a.service_id))?.is_video_consultancy || 0),
      doctor_name: d ? `Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim() : "",
      encounter_id: eMap.get(id)?.id ?? null,
    };
  });

  return NextResponse.json({ status: true, data: rows });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await request.json();
  const action = String(body.action || "");

  // Cancel Appointment + Cancellation Charge + Auto Wallet Refund
  if (action === "cancel") {
    const appointmentId = Number(body.appointment_id || 0);
    const reason = String(body.reason || "Cancelled by patient");
    const appt = await Appointment.findOne({ id: appointmentId, user_id: user.id }).lean<Record<string, unknown>>();
    if (!appt) return NextResponse.json({ status: false, message: "Appointment not found" }, { status: 404 });

    const tx = await AppointmentTransaction.findOne({ appointment_id: appointmentId }).lean<Record<string, unknown>>();
    const paidAmount =
      Number(tx?.payment_status) === 1
        ? Number(appt.total_amount || 0)
        : Number(appt.advance_paid_amount || 0);

    const calc = await calculateCancellationCharge(paidAmount, String(appt.start_date_time || new Date().toISOString()));

    await Appointment.updateOne(
      { id: appointmentId },
      {
        $set: {
          status: "cancelled",
          cancellation_charge: calc.chargeValue,
          cancellation_type: calc.chargeType,
          cancellation_charge_amount: calc.chargeAmount,
          reason,
          updated_at: new Date(),
        },
      }
    );

    if (calc.refundAmount > 0) {
      await creditWallet({
        userId: user.id,
        amount: calc.refundAmount,
        activityType: "wallet_refund",
        activityMessage: `Refund for cancelled Appointment #${appointmentId}`,
        appointmentId,
      });
      await dispatchNotification({
        type: "wallet_refund",
        recipientUserIds: [user.id],
        variables: {
          user_id: user.id,
          user_name: user.full_name,
          refund_amount: calc.refundAmount,
          appointment_id: appointmentId,
        },
      });
    }

    await dispatchNotification({
      type: "cancel_appointment",
      variables: {
        id: appointmentId,
        appointment_id: appointmentId,
        user_id: user.id,
        user_name: user.full_name,
        doctor_id: Number(appt.doctor_id || 0),
        clinic_id: Number(appt.clinic_id || 0),
        appointment_date: String(appt.appointment_date || ""),
        appointment_time: String(appt.appointment_time || ""),
      },
    });

    return NextResponse.json({
      status: true,
      refund_amount: calc.refundAmount,
      cancellation_charge_amount: calc.chargeAmount,
      message:
        calc.refundAmount > 0
          ? `Appointment cancelled. ₦${calc.refundAmount.toLocaleString("en-NG", { minimumFractionDigits: 2 })} refunded to your wallet.`
          : "Appointment cancelled successfully.",
    });
  }

  // Pay Remaining Balance (/pay-now)
  if (action === "pay_now") {
    const appointmentId = Number(body.appointment_id || 0);
    const method = String(body.payment_method || "Wallet");
    const appt = await Appointment.findOne({ id: appointmentId, user_id: user.id }).lean<Record<string, unknown>>();
    if (!appt) return NextResponse.json({ status: false, message: "Appointment not found" }, { status: 404 });

    const remaining = Math.max(0, Number(appt.total_amount || 0) - Number(appt.advance_paid_amount || 0));
    const payment = await initiatePaymentGateway({
      appointmentId,
      userId: user.id,
      amount: remaining,
      method,
      isAdvance: false,
      isRemainingPayment: true,
      customerEmail: user.email,
      origin: request.nextUrl.origin,
      customerName: user.full_name,
      customerPhone: user.mobile || "",
    });
    return NextResponse.json({ status: payment.status, payment, message: payment.message });
  }

  // Submit / Update Doctor Review / Rating
  if (action === "review") {
    const doctorId = Number(body.doctor_id || 0);
    const serviceId = Number(body.service_id || 0);
    const reviewId = body.id ? Number(body.id) : 0;
    const rating = Math.min(5, Math.max(1, Number(body.rating || 5)));
    const title = String(body.title || "").trim();
    const reviewMsg = String(body.review_msg || "").trim();

    if (!reviewMsg) {
      return NextResponse.json({ status: false, message: "Please share your experience before submitting." }, { status: 422 });
    }

    const existing = reviewId
      ? await DoctorRating.findOne({ id: reviewId, user_id: user.id }).lean<Record<string, unknown>>()
      : await DoctorRating.findOne({ doctor_id: doctorId, user_id: user.id }).lean<Record<string, unknown>>();

    let saved: Record<string, unknown> | null = null;
    if (existing) {
      await DoctorRating.updateOne(
        { _id: existing._id, user_id: user.id },
        { $set: { rating, title, review_msg: reviewMsg, service_id: serviceId, updated_at: new Date() } }
      );
      saved = await DoctorRating.findOne({ _id: existing._id }).lean<Record<string, unknown>>();
      return NextResponse.json({
        status: true,
        review: saved,
        message: "Your review has been updated.",
      });
    } else {
      saved = await createWithAutoId(DoctorRating, "doctor_ratings", {
        doctor_id: doctorId,
        user_id: user.id,
        service_id: serviceId,
        rating,
        title,
        review_msg: reviewMsg,
      });
      return NextResponse.json({
        status: true,
        review: saved,
        message: "Thank you! Your review has been published.",
      });
    }
  }

  if (action === "delete_review") {
    const reviewId = Number(body.id || 0);
    const deleted = await DoctorRating.deleteOne({ id: reviewId, user_id: user.id });
    if (!deleted.deletedCount) {
      return NextResponse.json({ status: false, message: "Review not found." }, { status: 404 });
    }
    return NextResponse.json({ status: true, message: "Your review has been removed." });
  }

  return NextResponse.json({ status: false, message: "Unsupported action." }, { status: 400 });
}

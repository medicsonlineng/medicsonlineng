import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser, verifyPassword, hashPassword, clearSessionCookie, clearAuthCache } from "@/lib/auth";
import { getOrCreateWallet, initiateWalletTopupGateway } from "@/lib/payments";
import { getApprovedPaymentGateways, resolveRequestOrigin } from "@/lib/settings";
import { clearModelMedia, syncMediaFromUrl } from "@/lib/media";
import { dispatchNotification } from "@/lib/notifications";
import {
  User,
  OtherPatient,
  PatientEncounter,
  EncounterPrescription,
  EncounterMedicalHistory,
  EncounterMedicalReport,
  WalletHistory,
  Notification,
  Incidence,
  Clinic,
  createWithAutoId,
} from "@/models";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const section = request.nextUrl.searchParams.get("section") || "profile";

  if (section === "encounters") {
    const list = await PatientEncounter.find({ user_id: user.id, deleted_at: null })
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>();
    const eIds = list.map((e) => Number(e.id));
    const clinicIds = list.map((e) => Number(e.clinic_id)).filter(Boolean);
    const doctorIds = list.map((e) => Number(e.doctor_id)).filter(Boolean);

    const [clinics, doctors, prescriptions, history, reports] = await Promise.all([
      Clinic.find({ id: { $in: clinicIds } }).lean<Array<Record<string, unknown>>>(),
      User.find({ id: { $in: doctorIds } }).lean<Array<Record<string, unknown>>>(),
      EncounterPrescription.find({ encounter_id: { $in: eIds }, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
      EncounterMedicalHistory.find({ encounter_id: { $in: eIds } }).lean<Array<Record<string, unknown>>>(),
      EncounterMedicalReport.find({ encounter_id: { $in: eIds } }).lean<Array<Record<string, unknown>>>(),
    ]);
    const cMap = new Map(clinics.map((c) => [Number(c.id), c.name]));
    const dMap = new Map(doctors.map((d) => [Number(d.id), `Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim()]));

    return NextResponse.json({
      status: true,
      data: list.map((e) => ({
        ...e,
        clinic_name: cMap.get(Number(e.clinic_id)) || "",
        doctor_name: dMap.get(Number(e.doctor_id)) || "",
        prescriptions: prescriptions.filter((p) => Number(p.encounter_id) === Number(e.id)),
        history: history.filter((h) => Number(h.encounter_id) === Number(e.id)),
        reports: reports.filter((r) => Number(r.encounter_id) === Number(e.id)),
      })),
    });
  }

  if (section === "medicines") {
    const encounters = await PatientEncounter.find({ user_id: user.id, deleted_at: null }).lean<Array<{ id: number; encounter_date?: string }>>();
    const eIds = encounters.map((e) => Number(e.id));
    const meds = await EncounterPrescription.find({ encounter_id: { $in: eIds }, deleted_at: null })
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>();
    return NextResponse.json({ status: true, data: meds });
  }

  if (section === "wallet") {
    const [wallet, history, paymentMethods] = await Promise.all([
      getOrCreateWallet(user.id),
      WalletHistory.find({ user_id: user.id }).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
      getApprovedPaymentGateways({ includeCash: false, includeWallet: false }),
    ]);
    return NextResponse.json({ status: true, balance: wallet.amount, data: history, payment_methods: paymentMethods });
  }

  if (section === "other_patients") {
    const list = await OtherPatient.find({ user_id: user.id, deleted_at: null })
      .sort({ id: -1 })
      .lean<Array<Record<string, unknown>>>();
    return NextResponse.json({ status: true, data: list });
  }

  if (section === "notifications") {
    const [list, unreadCount] = await Promise.all([
      Notification.find({ notifiable_id: user.id })
        .sort({ created_at: -1 })
        .limit(50)
        .lean<Array<Record<string, unknown>>>(),
      Notification.countDocuments({ notifiable_id: user.id, read_at: null }),
    ]);
    return NextResponse.json({ status: true, data: list, unread_count: unreadCount });
  }

  if (section === "incidences") {
    const status = request.nextUrl.searchParams.get("status") || "all";
    const filter: Record<string, unknown> = { user_id: user.id, deleted_at: null };
    if (status === "open") filter.incident_type = 1;
    else if (status === "close") filter.incident_type = 2;
    else if (status === "reject") filter.incident_type = 3;
    const list = await Incidence.find(filter).sort({ id: -1 }).lean<Array<Record<string, unknown>>>();
    return NextResponse.json({ status: true, data: list });
  }

  return NextResponse.json({ status: true, data: user });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const body = await request.json();
  const action = String(body.action || "");

  if (action === "update_profile") {
    const removePhoto =
      body.remove_profile_image === true ||
      body.profile_image === null ||
      body.profile_image === "";
    const nextPhoto = !removePhoto && typeof body.profile_image === "string" && body.profile_image.trim()
      ? body.profile_image.trim()
      : null;

    if (removePhoto) {
      await clearModelMedia({ modelType: "User", modelId: user.id, collectionName: "profile_image" });
    } else if (nextPhoto && !/^\/?img\/avatar\/(avatar|male|female)\.webp$/i.test(nextPhoto)) {
      await syncMediaFromUrl({
        url: nextPhoto,
        modelType: "App\\Models\\User",
        modelId: user.id,
        collectionName: "profile_image",
      });
    }

    await User.updateOne(
      { id: user.id },
      {
        $set: {
          first_name: String(body.first_name || user.first_name),
          last_name: String(body.last_name || user.last_name),
          email: String(body.email || user.email),
          mobile: body.mobile ? String(body.mobile) : null,
          date_of_birth: body.date_of_birth ? String(body.date_of_birth) : null,
          gender: body.gender ? String(body.gender) : user.gender,
          address: body.address ? String(body.address) : null,
          ...(body.pincode !== undefined ? { pincode: body.pincode ? String(body.pincode) : null } : {}),
          ...(body.latitude !== undefined ? { latitude: body.latitude ? String(body.latitude) : null } : {}),
          ...(body.longitude !== undefined ? { longitude: body.longitude ? String(body.longitude) : null } : {}),
          ...(body.country_id ? { country: Number(body.country_id) } : {}),
          ...(body.state_id ? { state: Number(body.state_id) } : {}),
          ...(body.city_id ? { city: Number(body.city_id) } : {}),
          ...(removePhoto ? { profile_image: null, avatar: null } : nextPhoto ? { profile_image: nextPhoto } : {}),
          updated_at: new Date(),
        },
      }
    );
    clearAuthCache(user.id);
    return NextResponse.json({ status: true, message: "Profile updated successfully." });
  }

  if (action === "change_password") {
    const dbUser = await User.findOne({ id: user.id }).lean<{ password?: string }>();
    const ok = await verifyPassword(String(body.old_password || ""), dbUser?.password);
    if (!ok) {
      return NextResponse.json({ status: false, message: "Old password is incorrect." }, { status: 422 });
    }
    const newPwd = String(body.new_password || "");
    if (newPwd.length < 8) {
      return NextResponse.json({ status: false, message: "New password must be at least 8 characters." }, { status: 422 });
    }
    await User.updateOne({ id: user.id }, { $set: { password: await hashPassword(newPwd), updated_at: new Date() } });
    await dispatchNotification({
      type: "change_password",
      recipientUserIds: [user.id],
      variables: { user_id: user.id, user_name: user.full_name },
    });
    return NextResponse.json({ status: true, message: "Password updated successfully." });
  }

  if (action === "delete_account") {
    const dbUser = await User.findOne({ id: user.id }).lean<{ password?: string }>();
    const ok = await verifyPassword(String(body.password || ""), dbUser?.password);
    if (!ok) {
      return NextResponse.json({ status: false, message: "Password is incorrect." }, { status: 422 });
    }
    await User.updateOne({ id: user.id }, { $set: { deleted_at: new Date(), status: 0 } });
    const res = NextResponse.json({ status: true, message: "Account deleted." });
    clearSessionCookie(res);
    return res;
  }

  if (action === "create_other_patient") {
    const created = await createWithAutoId(OtherPatient, "other_patients", {
      user_id: user.id,
      first_name: String(body.first_name || ""),
      last_name: String(body.last_name || ""),
      contactNumber: String(body.contactNumber || ""),
      dob: String(body.dob || ""),
      gender: String(body.gender || "male"),
      relation: String(body.relation || "Other"),
      profile_image: body.profile_image ? String(body.profile_image) : "/img/avatar/avatar.webp",
    });
    return NextResponse.json({ status: true, data: created, message: "Family member added." });
  }

  if (action === "update_other_patient") {
    await OtherPatient.updateOne(
      { id: Number(body.id), user_id: user.id },
      {
        $set: {
          first_name: String(body.first_name || ""),
          last_name: String(body.last_name || ""),
          contactNumber: String(body.contactNumber || ""),
          dob: String(body.dob || ""),
          gender: String(body.gender || "male"),
          relation: String(body.relation || "Other"),
          updated_at: new Date(),
        },
      }
    );
    return NextResponse.json({ status: true, message: "Member updated." });
  }

  if (action === "delete_other_patient") {
    await OtherPatient.updateOne(
      { id: Number(body.id), user_id: user.id },
      { $set: { deleted_at: new Date() } }
    );
    return NextResponse.json({ status: true, message: "Member removed." });
  }

  if (action === "create_incidence") {
    const created = await createWithAutoId(Incidence, "incidences", {
      user_id: user.id,
      created_by: user.id,
      title: String(body.title || ""),
      description: String(body.description || ""),
      phone: String(body.phone || user.mobile || ""),
      email: String(body.email || user.email),
      profile_image: user.profile_image,
      file_url: body.file_url ? String(body.file_url) : null,
      incident_type: 1,
      status: 1,
      incident_date: new Date().toISOString().slice(0, 10),
    });
    await dispatchNotification({
      type: "new_incidence",
      variables: {
        id: created.id,
        title: body.title,
        description: body.description,
        phone: body.phone || user.mobile,
        email: body.email || user.email,
        user_name: user.full_name,
      },
    });
    return NextResponse.json({ status: true, data: created, message: "Incidence report submitted." });
  }

  if (action === "update_incidence_status") {
    await Incidence.updateOne(
      { id: Number(body.id), user_id: user.id },
      {
        $set: {
          incident_type: Number(body.incident_type || 2),
          ...(Number(body.incident_type) === 2
            ? { incident_closed_date: new Date().toISOString().slice(0, 10) }
            : {}),
          updated_at: new Date(),
        },
      }
    );
    return NextResponse.json({ status: true, message: "Incidence status updated." });
  }

  if (action === "mark_notification_read" && body.id) {
    await Notification.updateOne({ id: String(body.id), notifiable_id: user.id }, { $set: { read_at: new Date() } });
    return NextResponse.json({ status: true, message: "Notification marked as read." });
  }

  if (action === "mark_notifications_read") {
    await Notification.updateMany({ notifiable_id: user.id, read_at: null }, { $set: { read_at: new Date() } });
    return NextResponse.json({ status: true, message: "All notifications marked as read." });
  }

  if (action === "wallet_topup") {
    const amount = Number(body.amount || 0);
    const requestedMethod = String(body.payment_method || "").trim();
    if (!Number.isFinite(amount) || amount < 100 || amount > 5000000) {
      return NextResponse.json(
        { status: false, message: "Please enter a valid top-up amount between ₦100 and ₦5,000,000." },
        { status: 422 }
      );
    }

    const approvedGateways = await getApprovedPaymentGateways({ includeCash: false, includeWallet: false });
    const matched = approvedGateways.find(
      (g) => g.id.toLowerCase() === requestedMethod.toLowerCase() || g.label.toLowerCase() === requestedMethod.toLowerCase()
    );
    if (!matched) {
      return NextResponse.json(
        {
          status: false,
          message: approvedGateways.length
            ? "Selected payment gateway is not approved by administrator."
            : "No online payment gateway is currently approved by administrator.",
        },
        { status: 422 }
      );
    }

    const payment = await initiateWalletTopupGateway({
      userId: user.id,
      amount,
      method: matched.id,
      customerEmail: user.email,
      customerName: user.full_name,
      customerPhone: user.mobile || "",
      origin: resolveRequestOrigin(request),
    });

    if (!payment.status || !payment.redirectUrl) {
      return NextResponse.json(
        { status: false, message: payment.message || `Could not initiate ${matched.label} checkout.` },
        { status: 400 }
      );
    }

    return NextResponse.json({
      status: true,
      payment,
      message: `Redirecting to ${matched.label} checkout...`,
    });
  }

  return NextResponse.json({ status: false, message: "Invalid action." }, { status: 400 });
}

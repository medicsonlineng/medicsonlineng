import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/mongoose";
import {
  DoctorBooking,
  DoctorReview,
  FamilyMember,
  ServiceBooking,
  User,
  UserAddress,
  UserNotification,
  UserSupportChat,
  UserSupportTicket,
} from "@/lib/models";
import {
  apiError,
  apiSuccess,
  checkDemoAppMode,
  generateTrxId,
  getAuthenticatedUser,
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "@/lib/auth/helpers";
import { clearSessionCookie } from "@/lib/auth/session";
import { GlobalConst, PaymentGatewayConst, SupportTicketConst } from "@/lib/constants";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { getPublicAssetUrl, uploadFileToStorage } from "@/lib/storage/r2";
import {
  broadcastHospitalNotification,
  broadcastSupportMessage,
  notifyAdminEvent,
} from "@/lib/realtime/pusher";
import { recomputeDoctorRating } from "@/lib/booking/engagement";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Unauthenticated", null, 401);
  if (!user.email_verified) {
    return apiError(
      "Please verify your email address to access your account.",
      { code: "EMAIL_UNVERIFIED" },
      403
    );
  }

  const { resource } = await context.params;
  await connectDB();

  if (resource === "dashboard") {
    const [bookings, serviceCount, notifications, defCur] = await Promise.all([
      DoctorBooking.find({ user_id: user._id })
        .populate("doctor_id", "name image specialty fees")
        .populate("schedule_id", "from_time to_time day")
        .sort({ createdAt: -1 })
        .lean(),
      ServiceBooking.countDocuments({ user_id: user._id }),
      UserNotification.find({ user_id: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
      getDefaultCurrency(),
    ]);

    const totalTransactions = bookings.length;
    const onlineCount = bookings.filter((b) => b.type === GlobalConst.ONLINE_PAYMENT).length;
    const cashCount = bookings.filter((b) => b.type === GlobalConst.CASH_PAYMENT).length;
    const totalAmount = bookings.reduce((s, b) => s + Number(b.payable_price || 0), 0);

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const monthDays = Array.from({ length: daysInMonth }, (_, i) => {
      const m = String(currentMonth + 1).padStart(2, "0");
      const d = String(i + 1).padStart(2, "0");
      return `${currentYear}-${m}-${d}`;
    });
    const completeData = Array(daysInMonth).fill(0);
    const monthly = Array(12).fill(0);
    for (const b of bookings) {
      const dt = new Date(b.createdAt);
      if (dt.getFullYear() === currentYear) {
        monthly[dt.getMonth()] += Number(b.payable_price || 0);
        if (dt.getMonth() === currentMonth && b.status === PaymentGatewayConst.STATUS_SUCCESS) {
          completeData[dt.getDate() - 1] += 1;
        }
      }
    }

    const enrichedBookings = bookings.slice(0, 6).map((b) => {
      const docObj = b.doctor_id as { name?: string; image?: string; specialty?: string; fees?: number } | null;
      return {
        ...b,
        doctor_image_url: getPublicAssetUrl(docObj?.image, "doctor"),
      };
    });

    return apiSuccess("Dashboard loaded", {
      user: {
        firstname: user.firstname,
        lastname: user.lastname || "",
        username: user.username,
        full_name: `${user.firstname || ""} ${user.lastname || ""}`.trim() || user.username,
      },
      currency: defCur,
      kpis: {
        totalTransactions,
        onlineCount,
        cashCount,
        totalAmount,
        serviceCount,
      },
      monthly,
      chart: {
        monthDays,
        completeData,
      },
      recentBookings: enrichedBookings,
      notifications,
    });
  }

  if (resource === "bookings") {
    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    const filter: Record<string, unknown> = { user_id: user._id };
    if (q) {
      const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { trx_id: { $regex: safeQ, $options: "i" } },
        { payment_method: { $regex: safeQ, $options: "i" } },
        { "booking_data.data.name": { $regex: safeQ, $options: "i" } },
      ];
    }
    const [rawBookings, defCur] = await Promise.all([
      DoctorBooking.find(filter)
        .populate("doctor_id", "name slug image specialty fees contact address avg_rating review_count")
        .populate("schedule_id", "from_time to_time day")
        .populate("hospital_id", "hospital_name")
        .sort({ createdAt: -1 })
        .lean(),
      getDefaultCurrency(),
    ]);
    const bookings = rawBookings.map((b) => ({
      ...b,
      prescription_url: b.prescription?.file
        ? `/api/files/signed?key=${encodeURIComponent(b.prescription.file)}`
        : null,
    }));
    return apiSuccess("Bookings loaded", { bookings, currency: defCur });
  }

  if (resource === "service-bookings") {
    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    const filter: Record<string, unknown> = { user_id: user._id };
    if (q) {
      const safeQ = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { trx_id: { $regex: safeQ, $options: "i" } },
        { "booking_data.data.name": { $regex: safeQ, $options: "i" } },
        { "booking_data.data.hospital_name": { $regex: safeQ, $options: "i" } },
        { "booking_data.data.address": { $regex: safeQ, $options: "i" } },
      ];
    }
    const [bookings, defCur] = await Promise.all([
      ServiceBooking.find(filter)
        .populate("hospital_id", "hospital_name")
        .sort({ createdAt: -1 })
        .lean(),
      getDefaultCurrency(),
    ]);
    return apiSuccess("Service bookings loaded", { bookings, currency: defCur });
  }

  if (resource === "notifications") {
    const notifications = await UserNotification.find({ user_id: user._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    return apiSuccess("Notifications loaded", { notifications });
  }

  if (resource === "support-tickets") {
    const token = req.nextUrl.searchParams.get("token");
    if (token) {
      const ticket = await UserSupportTicket.findOne({ token, user_id: user._id }).lean();
      if (!ticket) return apiError("Ticket not found.", null, 404);
      const chats = await UserSupportChat.find({ user_support_ticket_id: ticket._id })
        .sort({ createdAt: 1 })
        .lean();
      return apiSuccess("Ticket conversation loaded", { ticket, chats });
    }
    const tickets = await UserSupportTicket.find({ user_id: user._id })
      .sort({ updatedAt: -1 })
      .lean();
    return apiSuccess("Support tickets loaded", { tickets });
  }

  if (resource === "reviews") {
    const reviews = await DoctorReview.find({ user_id: user._id })
      .populate("doctor_id", "name slug specialty image")
      .populate("hospital_id", "hospital_name")
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Reviews loaded", { reviews });
  }

  if (resource === "addresses") {
    const addresses = await UserAddress.find({ user_id: user._id })
      .sort({ is_default: -1, createdAt: -1 })
      .lean();
    return apiSuccess("Saved addresses loaded", { addresses });
  }

  if (resource === "family-members") {
    const members = await FamilyMember.find({ user_id: user._id })
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Family members loaded", { members });
  }

  return apiError("Unsupported user resource.", null, 404);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Unauthenticated", null, 401);
  if (!user.email_verified) {
    return apiError(
      "Please verify your email address to access your account.",
      { code: "EMAIL_UNVERIFIED" },
      403
    );
  }
  const { resource } = await context.params;
  await connectDB();

  if (resource === "profile") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const ct = req.headers.get("content-type") || "";
    const normCode = (raw: string) => {
      const cleaned = raw.trim().replace(/^\++/, "");
      return cleaned ? `+${cleaned}` : "";
    };

    let firstname = user.firstname;
    let lastname = user.lastname || "";
    let phoneCode = user.mobile_code || "";
    let phone = user.mobile || "";
    let country = user.address?.country || "";
    let state = user.address?.state || "";
    let city = user.address?.city || "";
    let zip = user.address?.zip || "";
    let addr = user.address?.address || "";
    let file: FormDataEntryValue | null = null;

    if (ct.includes("multipart/form-data")) {
      const fd = await req.formData();
      if (fd.has("firstname")) firstname = String(fd.get("firstname") || "").trim();
      if (fd.has("lastname")) lastname = String(fd.get("lastname") || "").trim();
      if (fd.has("phone_code")) phoneCode = normCode(String(fd.get("phone_code") || ""));
      if (fd.has("phone")) phone = String(fd.get("phone") || "").trim();
      if (fd.has("country")) country = String(fd.get("country") || "").trim();
      if (fd.has("state")) state = String(fd.get("state") || "").trim();
      if (fd.has("city")) city = String(fd.get("city") || "").trim();
      if (fd.has("zip_code")) zip = String(fd.get("zip_code") || "").trim();
      if (fd.has("address")) addr = String(fd.get("address") || "").trim();
      file = fd.get("image");
    } else {
      const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      if ("firstname" in body) firstname = String(body.firstname || "").trim();
      if ("lastname" in body) lastname = String(body.lastname || "").trim();
      if ("phone_code" in body) phoneCode = normCode(String(body.phone_code || ""));
      if ("phone" in body) phone = String(body.phone || "").trim();
      if ("country" in body) country = String(body.country || "").trim();
      if ("state" in body) state = String(body.state || "").trim();
      if ("city" in body) city = String(body.city || "").trim();
      if ("zip_code" in body) zip = String(body.zip_code || "").trim();
      if ("address" in body) addr = String(body.address || "").trim();
    }

    if (!firstname || firstname.length > 60) {
      return apiError("First name is required (max 60 characters).", null, 422);
    }
    if (!lastname || lastname.length > 60) {
      return apiError("Last name is required (max 60 characters).", null, 422);
    }
    if (zip && !/^\d{1,20}$/.test(zip)) {
      return apiError("Zip code must be numeric.", null, 422);
    }

    user.firstname = firstname;
    user.lastname = lastname;
    user.mobile_code = phoneCode || undefined;
    user.mobile = phone || undefined;
    user.full_mobile = phone ? `${phoneCode}${phone}` : undefined;
    user.address = {
      country: country.slice(0, 50),
      state: state.slice(0, 50),
      city: city.slice(0, 50),
      zip: zip.slice(0, 20),
      address: addr.slice(0, 250),
    };
    if (file instanceof File && file.size > 0) {
      try {
        const up = await uploadFileToStorage({
          buffer: Buffer.from(await file.arrayBuffer()),
          originalName: file.name,
          mimeType: file.type,
          category: "user-profile",
          oldKey: user.image,
        });
        user.image = up.key;
      } catch (err) {
        return apiError(
          err instanceof Error ? err.message : "Invalid profile image.",
          null,
          422
        );
      }
    }
    await user.save();
    return apiSuccess("Profile updated successfully!", {
      user,
      image_url: getPublicAssetUrl(user.image, "user-profile"),
    });
  }

  if (resource === "password") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const current = String(body.current_password || "");
    const nextPass = String(body.password || "");
    const confirm = String(body.password_confirmation || "");
    if (!current) {
      return apiError("Current password is required.", null, 422);
    }
    if (nextPass !== confirm) {
      return apiError("Password confirmation does not match.", null, 422);
    }
    const settings = await getBasicSettings();
    const pwErr = validatePasswordStrength(nextPass, Boolean(settings.secure_password));
    if (pwErr) return apiError(pwErr, null, 422);
    const fullUser = await User.findById(user._id).select("+password");
    if (!fullUser || !(await verifyPassword(current, fullUser.password))) {
      return apiError("Current password is incorrect.", null, 400);
    }
    fullUser.password = await hashPassword(nextPass);
    await fullUser.save();
    return apiSuccess("Password updated successfully!");
  }

  if (resource === "delete-account") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    user.status = false;
    user.deleted_at = new Date();
    await user.save();
    await clearSessionCookie("user");
    return apiSuccess("Your account has been deactivated.", { redirect: "/login" });
  }

  if (resource === "support-tickets") {
    const fd = await req.formData();
    const subject = String(fd.get("subject") || "").trim();
    const desc = String(fd.get("desc") || "").trim();
    if (!subject || !desc) return apiError("Subject and message are required.", null, 422);

    const token = generateTrxId("ST", 8);
    const attachments = [];
    const files = fd.getAll("attachments");
    for (const f of files) {
      if (f instanceof File && f.size > 0) {
        const up = await uploadFileToStorage({
          buffer: Buffer.from(await f.arrayBuffer()),
          originalName: f.name,
          mimeType: f.type,
          category: "support-attachment",
          subFolder: token,
        });
        attachments.push({
          key: up.key,
          attachment: up.filename,
          original_name: up.originalName,
          mime_type: up.contentType,
          extension: up.extension,
          size: up.size,
        });
      }
    }

    const ticket = await UserSupportTicket.create({
      user_id: user._id,
      token,
      name: `${user.firstname} ${user.lastname || ""}`.trim(),
      email: user.email,
      subject,
      desc,
      status: SupportTicketConst.PENDING,
      attachments,
    });
    await notifyAdminEvent({
      type: "SUPPORT_TICKET",
      kind: "ticket",
      title: `New User Support Ticket (#${token})`,
      subtitle: subject,
      image: getPublicAssetUrl(user.image, "user-profile"),
      href: `/admin/support-ticket/${token}`,
    });
    return apiSuccess("Support ticket created!", {
      ticket,
      redirect: `/user/support-ticket/${token}`,
    });
  }

  if (resource === "support-messages") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const token = String(body.token || "");
    const message = String(body.message || "").trim();
    if (!token || !message) return apiError("Message cannot be empty.", null, 422);
    const ticket = await UserSupportTicket.findOne({ token, user_id: user._id });
    if (!ticket) return apiError("Ticket not found.", null, 404);
    if (ticket.status === SupportTicketConst.SOLVED) {
      return apiError("This support ticket is already solved.", null, 400);
    }
    const chat = await UserSupportChat.create({
      user_support_ticket_id: ticket._id,
      sender: user._id,
      sender_type: "USER",
      message,
      seen: false,
    });
    await broadcastSupportMessage(ticket.token, {
      chat,
      sender_type: "USER",
      sender_image: getPublicAssetUrl(user.image, "user-profile"),
    });
    await notifyAdminEvent({
      type: "SUPPORT_REPLY",
      kind: "ticket",
      title: `User Reply on Ticket #${ticket.token}`,
      subtitle: message.slice(0, 80),
      image: getPublicAssetUrl(user.image, "user-profile"),
      href: `/admin/support-ticket/${ticket.token}`,
    });
    return apiSuccess("Message sent.", { chat });
  }

  if (resource === "cancel-booking") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const uuid = String(body.uuid || "").trim();
    const kind = String(body.kind || "doctor");
    const reason = String(body.reason || "").trim();
    if (!uuid) return apiError("Booking identifier is required.", null, 422);

    if (kind === "service" || kind === "home-service" || kind === "health-package") {
      const booking = await ServiceBooking.findOne({ uuid, user_id: user._id });
      if (!booking) return apiError("Service booking not found.", null, 404);
      if (booking.status !== PaymentGatewayConst.STATUS_PENDING) {
        return apiError("Only pending bookings can be canceled.", null, 400);
      }
      booking.status = PaymentGatewayConst.STATUS_REJECTED;
      booking.canceled_by = "patient";
      booking.canceled_at = new Date();
      if (reason) booking.message = `${booking.message ? `${booking.message}\n` : ""}Canceled by patient: ${reason}`;
      await booking.save();

      if (booking.hospital_id) {
        await broadcastHospitalNotification(booking.hospital_id.toString(), {
          title: `Service Booking Canceled (${booking.trx_id})`,
          subtitle: `${user.firstname} canceled ${booking.booking_type || "service"} for ${booking.date}`,
          href: "/hospitals/home-service-request",
        }).catch(() => {});
      }

      return apiSuccess("Service booking canceled successfully.", { booking });
    }

    const booking = await DoctorBooking.findOne({ uuid, user_id: user._id });
    if (!booking) return apiError("Appointment not found.", null, 404);
    if (booking.status !== PaymentGatewayConst.STATUS_PENDING) {
      return apiError("Only pending appointments can be canceled.", null, 400);
    }
    booking.status = PaymentGatewayConst.STATUS_REJECTED;
    booking.canceled_by = "patient";
    booking.canceled_at = new Date();
    if (reason) booking.message = `${booking.message ? `${booking.message}\n` : ""}Canceled by patient: ${reason}`;
    await booking.save();

    if (booking.hospital_id) {
      await broadcastHospitalNotification(booking.hospital_id.toString(), {
        title: `Appointment Canceled (${booking.trx_id})`,
        subtitle: `${user.firstname} canceled appointment on ${booking.date}`,
        href: "/hospitals/booking-request",
      }).catch(() => {});
    }

    return apiSuccess("Appointment canceled successfully.", { booking });
  }

  if (resource === "reviews") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const bookingUuid = String(body.booking_uuid || "").trim();
    const rating = Number(body.rating || 0);
    const comment = String(body.comment || "").trim().slice(0, 1000);
    const recommend = body.recommend !== false;

    if (!bookingUuid || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return apiError("Please select a valid booking and star rating (1 to 5).", null, 422);
    }

    const booking = await DoctorBooking.findOne({ uuid: bookingUuid, user_id: user._id });
    if (!booking) return apiError("Appointment not found.", null, 404);
    if (booking.status !== PaymentGatewayConst.STATUS_SUCCESS) {
      return apiError("You can only review completed appointments.", null, 400);
    }
    const existing = await DoctorReview.findOne({ booking_id: booking._id });
    if (existing) return apiError("You have already reviewed this appointment.", null, 409);

    const review = await DoctorReview.create({
      doctor_id: booking.doctor_id,
      hospital_id: booking.hospital_id,
      user_id: user._id,
      booking_id: booking._id,
      rating,
      comment,
      recommend,
      status: true,
    });
    booking.reviewed = true;
    await booking.save();

    const stats = await recomputeDoctorRating(booking.doctor_id);
    return apiSuccess("Thank you for your review!", { review, doctor_stats: stats });
  }

  if (resource === "addresses") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const op = String(body.op || "create");
    const id = String(body.id || "");

    if (op === "delete") {
      const deleted = await UserAddress.findOneAndDelete({ _id: id, user_id: user._id });
      if (!deleted) return apiError("Address not found.", null, 404);
      if (deleted.is_default) {
        const next = await UserAddress.findOne({ user_id: user._id }).sort({ createdAt: -1 });
        if (next) {
          next.is_default = true;
          await next.save();
        }
      }
      return apiSuccess("Address deleted.");
    }

    if (op === "set-default") {
      const target = await UserAddress.findOne({ _id: id, user_id: user._id });
      if (!target) return apiError("Address not found.", null, 404);
      await UserAddress.updateMany({ user_id: user._id }, { $set: { is_default: false } });
      target.is_default = true;
      await target.save();
      return apiSuccess("Default address updated.", { address: target });
    }

    const label = String(body.label || "Home").trim().slice(0, 40);
    const recipientName = String(body.name || body.recipient_name || `${user.firstname} ${user.lastname || ""}`).trim().slice(0, 100);
    const phone = String(body.phone || user.full_mobile || user.mobile || "").trim().slice(0, 30);
    const address1 = String(body.address1 || body.address_line1 || "").trim().slice(0, 200);
    const address2 = String(body.address2 || body.address_line2 || "").trim().slice(0, 200);
    const area = String(body.area || "").trim().slice(0, 100);
    const lga = String(body.lga || "").trim().slice(0, 100);
    const landmark = String(body.landmark || "").trim().slice(0, 150);
    const city = String(body.city || "Lagos").trim().slice(0, 80);
    const state = String(body.state || "Lagos").trim().slice(0, 80);
    const postalCode = String(body.postal_code || "").trim().slice(0, 20);
    const wantDefault = Boolean(body.is_default);

    if (!address1 || !city || !state) {
      return apiError("Street address, city, and state are required.", null, 422);
    }
    if (!phone) {
      return apiError("Phone number is required for the address.", null, 422);
    }

    const existingCount = await UserAddress.countDocuments({ user_id: user._id });
    const makeDefault = wantDefault || existingCount === 0;
    if (makeDefault) {
      await UserAddress.updateMany({ user_id: user._id }, { $set: { is_default: false } });
    }

    if (op === "update" && id) {
      const updated = await UserAddress.findOneAndUpdate(
        { _id: id, user_id: user._id },
        {
          label,
          name: recipientName,
          phone,
          address1,
          address2,
          area,
          lga,
          landmark,
          city,
          state,
          postal_code: postalCode,
          ...(wantDefault ? { is_default: true } : {}),
        },
        { new: true }
      );
      if (!updated) return apiError("Address not found.", null, 404);
      return apiSuccess("Address updated!", { address: updated });
    }

    const created = await UserAddress.create({
      user_id: user._id,
      label,
      name: recipientName,
      phone,
      address1,
      address2,
      area,
      lga,
      landmark,
      city,
      state,
      postal_code: postalCode,
      is_default: makeDefault,
    });
    return apiSuccess("Address saved!", { address: created });
  }

  if (resource === "family-members") {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const op = String(body.op || "create");
    const id = String(body.id || "");

    if (op === "delete") {
      const deleted = await FamilyMember.findOneAndDelete({ _id: id, user_id: user._id });
      if (!deleted) return apiError("Family member not found.", null, 404);
      return apiSuccess("Family member removed.");
    }

    const name = String(body.name || "").trim().slice(0, 100);
    const relationship = String(body.relationship || "Relative").trim().slice(0, 40);
    const gender = String(body.gender || "Male").trim().slice(0, 20);
    const age = Number(body.age);
    const ageType = String(body.age_type || "Year").trim().slice(0, 10);
    const phone = String(body.phone || "").trim().slice(0, 30);
    const bloodGroup = String(body.blood_group || "").trim().slice(0, 10);
    const notes = String(body.notes || "").trim().slice(0, 300);

    if (!name || !Number.isFinite(age) || age < 0 || age > 150) {
      return apiError("Member name and valid age are required.", null, 422);
    }

    if (op === "update" && id) {
      const updated = await FamilyMember.findOneAndUpdate(
        { _id: id, user_id: user._id },
        { name, relationship, gender, age, age_type: ageType, phone, blood_group: bloodGroup, notes },
        { new: true }
      );
      if (!updated) return apiError("Family member not found.", null, 404);
      return apiSuccess("Family member updated!", { member: updated });
    }

    const created = await FamilyMember.create({
      user_id: user._id,
      name,
      relationship,
      gender,
      age,
      age_type: ageType,
      phone,
      blood_group: bloodGroup,
      notes,
    });
    return apiSuccess("Family member added!", { member: created });
  }

  return apiError("Unsupported user action.", null, 404);
}

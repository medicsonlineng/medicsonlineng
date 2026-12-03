import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/mongoose";
import {
  DoctorBooking,
  ServiceBooking,
  User,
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
import { GlobalConst, SupportTicketConst } from "@/lib/constants";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { getPublicAssetUrl, uploadFileToStorage } from "@/lib/storage/r2";
import { broadcastSupportMessage } from "@/lib/realtime/pusher";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Unauthenticated", null, 401);

  const { resource } = await context.params;
  await connectDB();

  if (resource === "dashboard") {
    const [bookings, serviceCount, notifications] = await Promise.all([
      DoctorBooking.find({ user_id: user._id })
        .populate("doctor_id", "name image specialty fees")
        .populate("schedule_id", "from_time to_time day")
        .sort({ createdAt: -1 })
        .lean(),
      ServiceBooking.countDocuments({ user_id: user._id }),
      UserNotification.find({ user_id: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const totalTransactions = bookings.length;
    const onlineCount = bookings.filter((b) => b.type === GlobalConst.ONLINE_PAYMENT).length;
    const cashCount = bookings.filter((b) => b.type === GlobalConst.CASH_PAYMENT).length;
    const totalAmount = bookings.reduce((s, b) => s + Number(b.payable_price || 0), 0);

    const monthly = Array(12).fill(0);
    const currentYear = new Date().getFullYear();
    for (const b of bookings) {
      const dt = new Date(b.createdAt);
      if (dt.getFullYear() === currentYear) {
        monthly[dt.getMonth()] += Number(b.payable_price || 0);
      }
    }

    const defCur = await getDefaultCurrency();
    return apiSuccess("Dashboard loaded", {
      currency: defCur,
      kpis: {
        totalTransactions,
        onlineCount,
        cashCount,
        totalAmount,
        serviceCount,
      },
      monthly,
      recentBookings: bookings.slice(0, 6),
      notifications,
    });
  }

  if (resource === "bookings") {
    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    const filter: Record<string, unknown> = { user_id: user._id };
    if (q) {
      filter.$or = [
        { trx_id: { $regex: q, $options: "i" } },
        { payment_method: { $regex: q, $options: "i" } },
      ];
    }
    const [bookings, defCur] = await Promise.all([
      DoctorBooking.find(filter)
        .populate("doctor_id", "name image specialty fees")
        .populate("schedule_id", "from_time to_time day")
        .sort({ createdAt: -1 })
        .lean(),
      getDefaultCurrency(),
    ]);
    return apiSuccess("Bookings loaded", { bookings, currency: defCur });
  }

  if (resource === "service-bookings") {
    const bookings = await ServiceBooking.find({ user_id: user._id })
      .populate("hospital_id", "hospital_name")
      .sort({ createdAt: -1 })
      .lean();
    return apiSuccess("Service bookings loaded", { bookings });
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

  return apiError("Unsupported user resource.", null, 404);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ resource: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Unauthenticated", null, 401);
  const { resource } = await context.params;
  await connectDB();

  if (resource === "profile") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const ct = req.headers.get("content-type") || "";
    if (ct.includes("multipart/form-data")) {
      const fd = await req.formData();
      user.firstname = String(fd.get("firstname") || user.firstname).trim();
      user.lastname = String(fd.get("lastname") || "").trim();
      user.mobile_code = String(fd.get("phone_code") || user.mobile_code || "").trim() || undefined;
      user.mobile = String(fd.get("phone") || user.mobile || "").trim() || undefined;
      if (user.mobile) {
        user.full_mobile = `${user.mobile_code || ""}${user.mobile}`;
      }
      user.address = {
        country: String(fd.get("country") || ""),
        state: String(fd.get("state") || ""),
        city: String(fd.get("city") || ""),
        zip: String(fd.get("zip_code") || ""),
        address: String(fd.get("address") || ""),
      };
      const file = fd.get("image");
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
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    user.firstname = String(body.firstname || user.firstname).trim();
    user.lastname = String(body.lastname || "").trim();
    user.address = {
      country: String(body.country || ""),
      state: String(body.state || ""),
      city: String(body.city || ""),
      zip: String(body.zip_code || ""),
      address: String(body.address || ""),
    };
    await user.save();
    return apiSuccess("Profile updated successfully!", { user });
  }

  if (resource === "password") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const current = String(body.current_password || "");
    const nextPass = String(body.password || "");
    const confirm = String(body.password_confirmation || "");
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
    });
    return apiSuccess("Message sent.", { chat });
  }

  return apiError("Unsupported user action.", null, 404);
}

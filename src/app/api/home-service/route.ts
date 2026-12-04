import { NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import slugify from "slugify";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  BookingTempData,
  Hospital,
  Investigation,
  InvestigationCategory,
  ServiceBooking,
} from "@/lib/models";
import {
  apiError,
  apiSuccess,
  generateTrxId,
  getAuthenticatedUser,
} from "@/lib/auth/helpers";
import { GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { renderBookingConfirmationHtml, sendEmail } from "@/lib/mail/mailer";
import { UserNotification } from "@/lib/models";
import {
  broadcastHospitalNotification,
  broadcastUserNotification,
  notifyAdminEvent,
} from "@/lib/realtime/pusher";

// GET /api/home-service?hospital_id=... -> Eligible home service investigations
export async function GET(req: NextRequest) {
  await connectDB();
  const hospitalId = req.nextUrl.searchParams.get("hospital_id");
  let homeCat = await InvestigationCategory.findOne({
    numeric_id: GlobalConst.HOME_SERVICE_CATEGORY_ID,
  }).lean();
  if (!homeCat) {
    await InvestigationCategory.insertMany([
      { numeric_id: 1, name: "Home Service", slug: "home-service", status: true },
      { numeric_id: 2, name: "Investigation", slug: "investigation", status: true },
    ]).catch(() => {});
    homeCat = await InvestigationCategory.findOne({
      numeric_id: GlobalConst.HOME_SERVICE_CATEGORY_ID,
    }).lean();
  }
  if (!homeCat) {
    return apiSuccess("Home services loaded", { investigations: [] });
  }
  const filter: Record<string, unknown> = {
    status: true,
    category_ids: homeCat._id,
  };
  if (hospitalId) filter.hospital_id = hospitalId;

  const investigations = await Investigation.find(filter)
    .populate("hospital_id", "hospital_name")
    .lean();
  return apiSuccess("Home services loaded", { investigations });
}

// POST /api/home-service -> Create BookingTempData for Home Service Preview
export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Please log in to book a home service.", null, 401);

  await connectDB();
  const basicSettings = await getBasicSettings();
  if (basicSettings.email_verification && !user.email_verified) {
    return apiError("Please verify your email address before booking a home service.", null, 403);
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const hospitalId = String(body.hospital_id || "");
  const name = String(body.name || "").trim();
  const gender = String(body.gender || "").trim();
  const age = String(body.age || "").trim();
  const ageType = String(body.age_type || "year").trim();
  const number = String(body.number || "").trim();
  const email = user.email;
  const address = String(body.address || "").trim();
  const date = String(body.date || "").trim();
  const time = String(body.time || "").trim();
  const shift = String(body.shift || "morning").trim();
  const message = String(body.message || "").trim();
  const investigationIds = Array.isArray(body.investigations)
    ? body.investigations.map(String)
    : [];

  if (!hospitalId || !name || !gender || !age || !number || !address || !date || !time || investigationIds.length === 0) {
    return apiError("Please complete all required fields and select at least one home service.", null, 422);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return apiError("Invalid service date format (YYYY-MM-DD required).", null, 422);
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  if (date < todayStr) {
    return apiError("Service date cannot be in the past.", null, 422);
  }
  if (!/^[+\d][\d\s\-()]{5,20}$/.test(number)) {
    return apiError("Please enter a valid phone number.", null, 422);
  }

  const hospital = await Hospital.findById(hospitalId);
  if (!hospital || !hospital.status || hospital.deleted_at) {
    return apiError("Hospital not found.", null, 404);
  }

  // Duplicate time slot conflict check (fixed for both web & API)
  const conflict = await ServiceBooking.countDocuments({
    hospital_id: hospital._id,
    date,
    "booking_data.data.time": time,
    status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
  });
  if (conflict > 0) {
    return apiError("This home service time slot is already booked. Please choose another time.", null, 400);
  }

  const homeCat = await InvestigationCategory.findOne({
    numeric_id: GlobalConst.HOME_SERVICE_CATEGORY_ID,
  }).lean();
  const selectedInvs = await Investigation.find({
    _id: { $in: investigationIds },
    hospital_id: hospital._id,
    status: true,
    ...(homeCat ? { category_ids: homeCat._id } : {}),
  }).lean();
  if (selectedInvs.length === 0) {
    return apiError("No valid home service investigations found.", null, 422);
  }

  const resolveInvPrice = (inv: { offer_price?: number | null; regular_price?: number }) =>
    inv.offer_price != null && Number(inv.offer_price) > 0
      ? Number(inv.offer_price)
      : Number(inv.regular_price || 0);

  const price = selectedInvs.reduce((sum, inv) => sum + resolveInvPrice(inv), 0);

  const tempUuid = uuidv4();
  const slug = slugify(name, { lower: true, strict: true }) || "home-service";
  const payload = {
    name,
    hospital_id: hospital._id.toString(),
    hospital_name: hospital.hospital_name,
    gender,
    age,
    age_type: ageType,
    number,
    email,
    address, // Fixed Laravel bug: persisted cleanly
    date,
    time,
    shift,
    investigations: selectedInvs.map((inv) => ({
      id: inv._id.toString(),
      name: inv.name,
      price: resolveInvPrice(inv),
    })),
    message,
    price,
    user_id: user._id.toString(),
    slug,
    uuid: tempUuid,
  };

  await BookingTempData.create({
    user_id: user._id,
    slug,
    uuid: tempUuid,
    data: payload,
  });

  return apiSuccess("Proceed to home service preview.", {
    uuid: tempUuid,
    redirect: `/service/preview/${tempUuid}`,
    price,
  });
}

// PUT /api/home-service -> Confirm cash-only Home Service booking
export async function PUT(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Authentication required.", null, 401);

  await connectDB();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const tempUuid = String(body.uuid || "");
  const temp = await BookingTempData.findOne({ uuid: tempUuid, user_id: user._id });
  if (!temp) return apiError("Home service session expired or not found.", null, 404);

  if (Date.now() - temp.createdAt.getTime() > GlobalConst.BOOKING_EXP_SEC * 1000) {
    await BookingTempData.deleteOne({ _id: temp._id });
    return apiError("Session expired. Please book again.", null, 400);
  }

  const data = temp.data as Record<string, unknown>;
  let booking;
  try {
    booking = await withTransaction(async (session) => {
      const conflict = await ServiceBooking.countDocuments({
        hospital_id: String(data.hospital_id || ""),
        date: String(data.date || ""),
        "booking_data.data.time": String(data.time || ""),
        status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
      }).session(session || null);
      if (conflict > 0) {
        throw new Error("This home service time slot was just booked. Please select another time.");
      }

      const trxId = generateTrxId("PB", 8);
      const [created] = await ServiceBooking.create(
        [
          {
            user_id: user._id,
            hospital_id: String(data.hospital_id || ""),
            booking_data: { data },
            trx_id: trxId,
            date: String(data.date || ""),
            payment_method: GlobalConst.CASH_PAYMENT,
            slug: temp.slug,
            uuid: uuidv4(),
            price: Number(data.price || 0),
            total_charge: 0,
            payable_price: Number(data.price || 0),
            message: String(data.message || ""),
            type: GlobalConst.CASH_PAYMENT,
            remark: GlobalConst.CASH_PAYMENT,
            status: PaymentGatewayConst.STATUS_PENDING,
          },
        ],
        { session }
      );
      await BookingTempData.deleteOne({ _id: temp._id }).session(session || null);
      return created;
    });
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Home service confirmation failed.", null, 400);
  }

  await Promise.all([
    UserNotification.create({
      user_id: user._id,
      message: {
        title: "Home Service Booking",
        doctor: String(data.hospital_name || "Home Service"),
        date: booking.date,
        from_time: String(data.time || ""),
        to_time: String(data.shift || ""),
        success: "Successfully Booked.",
      },
    }),
    broadcastUserNotification(user._id.toString(), {
      title: `Home Service Confirmed (${booking.trx_id})`,
      subtitle: `${String(data.hospital_name || "Home Service")} · ${booking.date}`,
      href: "/user/service-booking",
    }),
    broadcastHospitalNotification(String(data.hospital_id || ""), {
      title: `New Home Service Request (${booking.trx_id})`,
      subtitle: `${String(data.name || user.firstname)} · ${booking.date} (${String(data.shift || "")})`,
      href: "/hospitals/home-service-request",
    }),
    notifyAdminEvent({
      type: "HOME_SERVICE",
      kind: "home_service",
      title: `New Home Service #${booking.trx_id}`,
      subtitle: `${String(data.hospital_name || "")} · ${booking.date}`,
      href: "/admin/booking-log",
    }),
  ]);

  const settings = await getBasicSettings();
  if (settings.email_notification && data.email) {
    const defCur = await getDefaultCurrency();
    await sendEmail({
      to: String(data.email),
      subject: `Home Service Booking Confirmation - ${booking.trx_id}`,
      html: renderBookingConfirmationHtml({
        siteName: settings.site_name,
        trxId: booking.trx_id,
        patientName: String(data.name || user.firstname),
        doctorName: String(data.hospital_name || "Home Service"),
        date: booking.date,
        scheduleTime: `${String(data.time || "")} (${String(data.shift || "")})`,
        fees: `${Number(booking.price || 0).toFixed(2)} ${defCur.code}`,
        charge: `${Number(booking.total_charge || 0).toFixed(2)} ${defCur.code}`,
        payable: `${Number(booking.payable_price || 0).toFixed(2)} ${defCur.code}`,
        paymentMethod: "Cash Payment",
        status: "Pending",
      }),
    });
  }

  return apiSuccess("Home service booking confirmed!", {
    booking,
    redirect: "/user/service-booking",
  });
}

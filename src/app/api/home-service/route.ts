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
  extractClientDevice,
  generateTrxId,
  getAuthenticatedUser,
} from "@/lib/auth/helpers";
import { issueUserEmailVerification } from "@/lib/auth/email-verification";
import {
  calculateBookingCharges,
  getTransactionSettingBySlug,
  initiateOnlineBookingPayment,
  validateBookingAmountLimits,
} from "@/lib/payments";
import { GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { renderBookingConfirmationHtml, sendEmail } from "@/lib/mail/mailer";
import { UserNotification } from "@/lib/models";
import {
  broadcastHospitalNotification,
  broadcastUserNotification,
  notifyAdminEvent,
} from "@/lib/realtime/pusher";
import { evaluateCouponCode, recordCouponRedemption } from "@/lib/booking/engagement";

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
  if (!user.email_verified) {
    const issued = await issueUserEmailVerification(user, basicSettings, {
      reuseIfActive: true,
    });
    return apiError(
      "Please verify your email address before booking a home service.",
      { code: "EMAIL_UNVERIFIED", redirect: `/authorize/mail/${issued.record.token}` },
      403
    );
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
  const rawCouponCode = String(body.coupon_code || "").trim();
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
  const [trxSetting, defCur] = await Promise.all([
    getTransactionSettingBySlug("home-service"),
    getDefaultCurrency(),
  ]);
  const limitErr = validateBookingAmountLimits(price, trxSetting, defCur.code);
  if (limitErr) {
    return apiError(limitErr, null, 422);
  }
  const charges = calculateBookingCharges(price, trxSetting);

  let couponCode: string | null = null;
  let discountAmount = 0;
  let finalPayable = charges.payablePrice;
  if (rawCouponCode) {
    const cRes = await evaluateCouponCode({
      rawCode: rawCouponCode,
      subtotal: charges.price,
      totalCharge: charges.totalCharge,
      scope: "home-service",
    });
    if (!cRes.valid) {
      return apiError(cRes.error || "Invalid promo code.", null, 422);
    }
    couponCode = cRes.code || null;
    discountAmount = cRes.discountAmount;
    finalPayable = cRes.finalPayable;
  }

  const tempUuid = uuidv4();
  const slug = slugify(name, { lower: true, strict: true }) || "home-service";
  const payload = {
    booking_kind: "home-service",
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
    price: charges.price,
    total_charge: charges.totalCharge,
    coupon_code: couponCode,
    discount_amount: discountAmount,
    payable_price: finalPayable,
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
    price: charges.price,
    total_charge: charges.totalCharge,
    coupon_code: couponCode,
    discount_amount: discountAmount,
    payable_price: finalPayable,
  });
}

// PUT /api/home-service -> Confirm Home Service booking (Cash or Online Payment)
export async function PUT(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Authentication required.", null, 401);

  await connectDB();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const tempUuid = String(body.uuid || "");
  const paymentMethod = String(body.payment_method || GlobalConst.CASH_PAYMENT);
  const gatewayCurrencyAlias = String(body.gateway_currency || "");
  const temp = await BookingTempData.findOne({ uuid: tempUuid, user_id: user._id });
  if (!temp) return apiError("Home service session expired or not found.", null, 404);

  if (Date.now() - temp.createdAt.getTime() > GlobalConst.BOOKING_EXP_SEC * 1000) {
    await BookingTempData.deleteOne({ _id: temp._id });
    return apiError("Session expired. Please book again.", null, 400);
  }

  if (paymentMethod === GlobalConst.ONLINE_PAYMENT) {
    if (!gatewayCurrencyAlias) {
      return apiError("Please select a payment gateway and currency.", null, 422);
    }
    try {
      const result = await initiateOnlineBookingPayment({
        bookingTempUuid: tempUuid,
        gatewayCurrencyAlias,
        userId: user._id.toString(),
        userEmail: user.email,
        userName: `${user.firstname} ${user.lastname || ""}`.trim(),
        source: "WEB",
        appOrigin: req.nextUrl.origin,
      });
      return apiSuccess("Redirecting to payment gateway...", result);
    } catch (err) {
      return apiError(err instanceof Error ? err.message : "Payment initiation failed.", null, 400);
    }
  }

  const data = temp.data as Record<string, unknown>;
  let booking;
  try {
    booking = await withTransaction(async (session) => {
      const conflict = await ServiceBooking.countDocuments({
        hospital_id: String(data.hospital_id || ""),
        date: String(data.date || ""),
        "booking_data.data.time": String(data.time || ""),
        booking_type: { $ne: "health-package" },
        status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
      }).session(session || null);
      if (conflict > 0) {
        throw new Error("This home service time slot was just booked. Please select another time.");
      }

      const trxId = generateTrxId("PB", 8);
      const basePrice = Number(data.price || 0);
      const totalCharge = Number(data.total_charge || 0);
      const payablePrice = Number(data.payable_price || basePrice + totalCharge);
      const [created] = await ServiceBooking.create(
        [
          {
            booking_type: "home-service",
            user_id: user._id,
            hospital_id: String(data.hospital_id || ""),
            booking_data: { data },
            trx_id: trxId,
            date: String(data.date || ""),
            payment_method: GlobalConst.CASH_PAYMENT,
            slug: temp.slug,
            uuid: uuidv4(),
            price: basePrice,
            total_charge: totalCharge,
            coupon_code: data.coupon_code ? String(data.coupon_code) : null,
            discount_amount: Number(data.discount_amount || 0),
            payable_price: payablePrice,
            message: String(data.message || ""),
            type: GlobalConst.CASH_PAYMENT,
            remark: GlobalConst.CASH_PAYMENT,
            status: PaymentGatewayConst.STATUS_PENDING,
            device: extractClientDevice(req),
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

  if (booking.coupon_code) {
    await recordCouponRedemption(booking.coupon_code);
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
      href: "/admin/booking-log?type=home-service",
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

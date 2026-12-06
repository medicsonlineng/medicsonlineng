import { NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import slugify from "slugify";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  BookingTempData,
  HealthPackage,
  Hospital,
  ServiceBooking,
  UserNotification,
} from "@/lib/models";
import {
  apiError,
  apiSuccess,
  extractClientDevice,
  generateTrxId,
  getAuthenticatedUser,
} from "@/lib/auth/helpers";
import { issueUserEmailVerification } from "@/lib/auth/email-verification";
import { GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import {
  calculateBookingCharges,
  getTransactionSettingBySlug,
  initiateOnlineBookingPayment,
  validateBookingAmountLimits,
} from "@/lib/payments";
import { renderBrandedEmailHtml, sendEmail } from "@/lib/mail/mailer";
import {
  broadcastHospitalNotification,
  broadcastUserNotification,
  notifyAdminEvent,
} from "@/lib/realtime/pusher";
import { evaluateCouponCode, recordCouponRedemption } from "@/lib/booking/engagement";

// GET /api/health-package-booking -> Active health packages list
export async function GET(req: NextRequest) {
  await connectDB();
  const hospitalId = req.nextUrl.searchParams.get("hospital_id");
  const filter: Record<string, unknown> = { status: true };
  if (hospitalId) filter.hospital_id = hospitalId;
  const packages = await HealthPackage.find(filter)
    .populate("hospital_id", "hospital_name")
    .sort({ createdAt: -1 })
    .lean();
  return apiSuccess("Health packages loaded", { packages });
}

// POST /api/health-package-booking -> Create BookingTempData for Health Package Preview
export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Please log in to book a health package.", null, 401);

  await connectDB();
  const basicSettings = await getBasicSettings();
  if (!user.email_verified) {
    const issued = await issueUserEmailVerification(user, basicSettings, {
      reuseIfActive: true,
    });
    return apiError(
      "Please verify your email address before booking a health package.",
      { code: "EMAIL_UNVERIFIED", redirect: `/authorize/mail/${issued.record.token}` },
      403
    );
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const packageUuid = String(body.package_uuid || "").trim();
  const packageId = String(body.package_id || "").trim();
  const name = String(body.name || "").trim();
  const gender = String(body.gender || "").trim();
  const age = String(body.age || "").trim();
  const ageType = String(body.age_type || "year").trim();
  const number = String(body.number || "").trim();
  const address = String(body.address || "").trim();
  const date = String(body.date || "").trim();
  const time = String(body.time || "09:00").trim();
  const shift = String(body.shift || "morning").trim();
  const message = String(body.message || "").trim();
  const rawCouponCode = String(body.coupon_code || "").trim();

  if (!packageUuid && !packageId) {
    return apiError("Health package selection is required.", null, 422);
  }
  if (!name || !gender || !age || !number || !address || !date || !time) {
    return apiError("Please complete all required patient and schedule fields.", null, 422);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return apiError("Invalid preferred date format (YYYY-MM-DD required).", null, 422);
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  if (date < todayStr) {
    return apiError("Schedule date cannot be in the past.", null, 422);
  }
  if (!/^[+\d][\d\s\-()]{5,20}$/.test(number)) {
    return apiError("Please enter a valid phone number.", null, 422);
  }
  if (!/^\d{1,3}$/.test(age) || Number(age) < 0 || Number(age) > 150) {
    return apiError("Please enter a valid patient age.", null, 422);
  }

  const pkg = await HealthPackage.findOne({
    ...(packageUuid ? { uuid: packageUuid } : { _id: packageId }),
    status: true,
  }).lean();
  if (!pkg) {
    return apiError("Health package not found or inactive.", null, 404);
  }

  const hospital = await Hospital.findById(pkg.hospital_id).lean();
  if (!hospital || !hospital.status || hospital.deleted_at) {
    return apiError("Hospital offering this package is currently unavailable.", null, 404);
  }

  const price =
    pkg.offer_price != null && Number(pkg.offer_price) > 0
      ? Number(pkg.offer_price)
      : Number(pkg.regular_price || 0);

  const [trxSetting, defCur] = await Promise.all([
    getTransactionSettingBySlug("health-package"),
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
      scope: "health-package",
    });
    if (!cRes.valid) {
      return apiError(cRes.error || "Invalid promo code.", null, 422);
    }
    couponCode = cRes.code || null;
    discountAmount = cRes.discountAmount;
    finalPayable = cRes.finalPayable;
  }

  const tempUuid = uuidv4();
  const slug = slugify(`${name}-${pkg.name}`, { lower: true, strict: true }) || "health-package";
  const payload = {
    booking_kind: "health-package",
    health_package_id: pkg._id.toString(),
    package_uuid: pkg.uuid,
    package_name: pkg.name,
    package_title: pkg.title,
    hospital_id: hospital._id.toString(),
    hospital_name: hospital.hospital_name,
    name,
    gender,
    age,
    age_type: ageType,
    number,
    email: user.email,
    address,
    date,
    time,
    shift,
    message,
    investigations: [{ id: pkg._id.toString(), name: pkg.name, price }],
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

  return apiSuccess("Proceed to health package booking preview.", {
    uuid: tempUuid,
    redirect: `/health-package/preview/${tempUuid}`,
    charges,
  });
}

// PUT /api/health-package-booking -> Confirm Health Package order (Cash or Online Payment)
export async function PUT(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Authentication required.", null, 401);

  await connectDB();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const tempUuid = String(body.uuid || "");
  const paymentMethod = String(body.payment_method || GlobalConst.CASH_PAYMENT);
  const gatewayCurrencyAlias = String(body.gateway_currency || "");

  const temp = await BookingTempData.findOne({ uuid: tempUuid, user_id: user._id });
  if (!temp) return apiError("Health package booking session expired or not found.", null, 404);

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
  const hospitalId = String(data.hospital_id || "");
  const pkgName = String(data.package_name || "Health Package");
  const hospitalName = String(data.hospital_name || "Hospital");

  let booking;
  try {
    booking = await withTransaction(async (session) => {
      const trxId = generateTrxId("HP", 8);
      const [created] = await ServiceBooking.create(
        [
          {
            booking_type: "health-package",
            health_package_id: data.health_package_id ? String(data.health_package_id) : null,
            user_id: user._id,
            hospital_id: hospitalId,
            booking_data: { data },
            trx_id: trxId,
            date: String(data.date || ""),
            payment_method: GlobalConst.CASH_PAYMENT,
            slug: temp.slug,
            uuid: uuidv4(),
            price: Number(data.price || 0),
            total_charge: Number(data.total_charge || 0),
            coupon_code: data.coupon_code ? String(data.coupon_code) : null,
            discount_amount: Number(data.discount_amount || 0),
            payable_price: Number(data.payable_price || data.price || 0),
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
    return apiError(
      err instanceof Error ? err.message : "Health package confirmation failed.",
      null,
      400
    );
  }

  if (booking.coupon_code) {
    await recordCouponRedemption(booking.coupon_code);
  }

  await Promise.all([
    UserNotification.create({
      user_id: user._id,
      message: {
        title: "Health Package Order",
        doctor: pkgName,
        date: booking.date,
        from_time: String(data.time || ""),
        to_time: String(data.shift || ""),
        success: "Successfully Booked.",
      },
    }),
    broadcastUserNotification(user._id.toString(), {
      title: `Health Package Confirmed (${booking.trx_id})`,
      subtitle: `${pkgName} · ${booking.date}`,
      href: "/user/service-booking",
    }),
    broadcastHospitalNotification(hospitalId, {
      title: `New Health Package Order (${booking.trx_id})`,
      subtitle: `${String(data.name || user.firstname)} · ${pkgName}`,
      href: "/hospitals/home-service-request",
    }),
    notifyAdminEvent({
      type: "HEALTH_PACKAGE",
      kind: "home_service",
      title: `New Health Package Order #${booking.trx_id}`,
      subtitle: `${pkgName} (${hospitalName}) · ${booking.date}`,
      href: "/admin/booking-log?type=home-service",
    }),
  ]);

  const settings = await getBasicSettings();
  if (settings.email_notification && data.email) {
    const defCur = await getDefaultCurrency();
    await sendEmail({
      to: String(data.email),
      subject: `Health Package Booking Confirmation - ${booking.trx_id}`,
      html: renderBrandedEmailHtml({
        siteName: settings.site_name,
        greeting: `Hello <strong>${String(data.name || user.firstname)}</strong>,`,
        title: "Health Package Order Confirmed",
        bodyHtml: `<p>Your booking for <strong>${pkgName}</strong> at ${hospitalName} has been received.</p>`,
        details: [
          ["Booking ID", booking.trx_id],
          ["Hospital", hospitalName],
          ["Package", pkgName],
          ["Schedule Date", booking.date],
          ["Shift / Time", `${String(data.shift || "")} (${String(data.time || "")})`],
          ["Package Price", `${Number(booking.price || 0).toFixed(2)} ${defCur.code}`],
          ["Platform Charge", `${Number(booking.total_charge || 0).toFixed(2)} ${defCur.code}`],
          ["Payable Amount", `${Number(booking.payable_price || booking.price || 0).toFixed(2)} ${defCur.code}`],
          ["Payment Method", "Cash Payment"],
        ],
      }),
    }).catch(() => {});
  }

  return apiSuccess("Health package booking confirmed!", {
    booking,
    redirect: "/user/service-booking",
  });
}

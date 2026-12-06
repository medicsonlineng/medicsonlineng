import { NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import slugify from "slugify";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  BookingTempData,
  Doctor,
  DoctorBooking,
  DoctorSchedule,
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
import {
  calculateDoctorBookingCharges,
  getTransactionDoctorSetting,
  initiateOnlineBookingPayment,
  validateBookingAmountLimits,
} from "@/lib/payments";
import { GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { renderBookingConfirmationHtml, sendEmail } from "@/lib/mail/mailer";
import {
  broadcastHospitalNotification,
  broadcastUserNotification,
  notifyAdminEvent,
} from "@/lib/realtime/pusher";
import { evaluateCouponCode, recordCouponRedemption } from "@/lib/booking/engagement";

export async function GET(req: NextRequest) {
  await connectDB();
  const doctorId = req.nextUrl.searchParams.get("doctor_id");
  const date = req.nextUrl.searchParams.get("date");
  const scheduleId = req.nextUrl.searchParams.get("schedule_id");

  if (!doctorId || !date || !scheduleId) {
    return apiError("doctor_id, date, and schedule_id are required.", null, 422);
  }
  const schedule = await DoctorSchedule.findOne({ _id: scheduleId, doctor_id: doctorId });
  if (!schedule) return apiError("Schedule not found.", null, 404);

  const count = await DoctorBooking.countDocuments({
    doctor_id: doctorId,
    schedule_id: scheduleId,
    date,
    status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
  });
  return apiSuccess("Availability checked.", {
    max_client: schedule.max_client,
    booked: count,
    available_slots: Math.max(schedule.max_client - count, 0),
    from_time: schedule.from_time,
    to_time: schedule.to_time,
  });
}

// POST /api/bookings -> Create BookingTempData for preview
export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Please log in to book an appointment.", null, 401);

  await connectDB();
  const basicSettings = await getBasicSettings();
  if (!user.email_verified) {
    const issued = await issueUserEmailVerification(user, basicSettings, {
      reuseIfActive: true,
    });
    return apiError(
      "Please verify your email address before booking an appointment.",
      { code: "EMAIL_UNVERIFIED", redirect: `/authorize/mail/${issued.record.token}` },
      403
    );
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const doctorId = String(body.doctor_id || "");
  const scheduleId = String(body.schedule_id || "");
  const name = String(body.name || "").trim();
  const gender = String(body.gender || "").trim();
  const age = String(body.age || "").trim();
  const ageType = String(body.age_type || "Year").trim();
  const number = String(body.number || "").trim();
  const email = user.email;
  const date = String(body.date || "").trim();
  const visitType = String(body.visit_type || "New").trim();
  const message = String(body.message || "").trim();
  const rawCouponCode = String(body.coupon_code || "").trim();

  if (!doctorId || !scheduleId || !name || !gender || !age || !number || !date) {
    return apiError("All required appointment fields must be completed.", null, 422);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return apiError("Invalid appointment date format (YYYY-MM-DD required).", null, 422);
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  if (date < todayStr) {
    return apiError("Appointment date cannot be in the past.", null, 422);
  }
  if (!/^[+\d][\d\s\-()]{5,20}$/.test(number)) {
    return apiError("Please enter a valid phone number.", null, 422);
  }
  if (!/^\d{1,3}$/.test(age) || Number(age) < 0 || Number(age) > 150) {
    return apiError("Please enter a valid patient age.", null, 422);
  }

  const doctor = await Doctor.findById(doctorId);
  if (!doctor || doctor.status !== 1) return apiError("Doctor not available.", null, 404);

  const schedule = await DoctorSchedule.findOne({ _id: scheduleId, doctor_id: doctor._id });
  if (!schedule) return apiError("Selected schedule slot not found.", null, 404);

  const parsedDate = new Date(`${date}T00:00:00Z`);
  const weekday = parsedDate.getUTCDay();
  const offDayList = (doctor.off_days || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number);
  if (offDayList.includes(weekday)) {
    return apiError("The doctor is off on the selected date.", null, 422);
  }
  if (Number(schedule.day) !== weekday) {
    return apiError("Selected schedule does not match the chosen date.", null, 422);
  }

  // Enforce capacity (excluding canceled bookings)
  const booked = await DoctorBooking.countDocuments({
    doctor_id: doctor._id,
    schedule_id: schedule._id,
    date,
    status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
  });
  if (booked >= schedule.max_client) {
    return apiError("Booking limit is over for this date and schedule!", null, 400);
  }

  const [trxSetting, defCur] = await Promise.all([
    getTransactionDoctorSetting(),
    getDefaultCurrency(),
  ]);
  const limitErr = validateBookingAmountLimits(doctor.fees, trxSetting, defCur.code);
  if (limitErr) {
    return apiError(limitErr, null, 422);
  }
  const charges = calculateDoctorBookingCharges(doctor.fees, trxSetting);

  let couponCode: string | null = null;
  let discountAmount = 0;
  let finalPayable = charges.payablePrice;
  if (rawCouponCode) {
    const cRes = await evaluateCouponCode({
      rawCode: rawCouponCode,
      subtotal: charges.price,
      totalCharge: charges.totalCharge,
      scope: "doctor",
    });
    if (!cRes.valid) {
      return apiError(cRes.error || "Invalid promo code.", null, 422);
    }
    couponCode = cRes.code || null;
    discountAmount = cRes.discountAmount;
    finalPayable = cRes.finalPayable;
  }

  const tempUuid = uuidv4();
  const slug = slugify(name, { lower: true, strict: true }) || "booking";
  const payload = {
    booking_kind: "doctor",
    name,
    doctor_id: doctor._id.toString(),
    schedule_id: schedule._id.toString(),
    hospital_id: doctor.hospital_id.toString(),
    gender,
    age,
    age_type: ageType,
    number,
    email,
    date,
    visit_type: visitType,
    message,
    price: charges.price,
    total_charge: charges.totalCharge,
    coupon_code: couponCode,
    discount_amount: discountAmount,
    payable_price: finalPayable,
    slug,
    uuid: tempUuid,
  };

  await BookingTempData.create({
    doctor_id: doctor._id,
    user_id: user._id,
    schedule_id: schedule._id,
    slug,
    uuid: tempUuid,
    data: payload,
  });

  return apiSuccess("Proceed to booking preview.", {
    uuid: tempUuid,
    redirect: `/preview/${tempUuid}`,
    charges,
  });
}

// PUT /api/bookings -> Confirm appointment (Cash or Online Payment)
export async function PUT(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Authentication required.", null, 401);

  await connectDB();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const tempUuid = String(body.uuid || "");
  const paymentMethod = String(body.payment_method || GlobalConst.CASH_PAYMENT);
  const gatewayCurrencyAlias = String(body.gateway_currency || "");

  const tempBooking = await BookingTempData.findOne({ uuid: tempUuid, user_id: user._id });
  if (!tempBooking) return apiError("Booking session expired or not found.", null, 404);

  if (Date.now() - tempBooking.createdAt.getTime() > GlobalConst.BOOKING_EXP_SEC * 1000) {
    await BookingTempData.deleteOne({ _id: tempBooking._id });
    return apiError("Booking session has expired. Please start again.", null, 400);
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

  // Cash / Offline Confirmation
  const bData = tempBooking.data as Record<string, unknown>;
  const doctor = await Doctor.findById(tempBooking.doctor_id);
  const schedule = await DoctorSchedule.findById(tempBooking.schedule_id);
  if (!doctor || !schedule) return apiError("Doctor or schedule no longer exists.", null, 404);

  try {
    const created = await withTransaction(async (session) => {
      const booked = await DoctorBooking.countDocuments({
        doctor_id: doctor._id,
        schedule_id: schedule._id,
        date: String(bData.date || ""),
        status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
      }).session(session || null);
      if (booked >= schedule.max_client) {
        throw new Error("Booking limit is over for this schedule slot!");
      }

      const trxId = generateTrxId("PB", 8);
      const [booking] = await DoctorBooking.create(
        [
          {
            doctor_id: doctor._id,
            schedule_id: schedule._id,
            user_id: user._id,
            hospital_id: doctor.hospital_id,
            booking_data: { data: bData },
            trx_id: trxId,
            date: String(bData.date || ""),
            payment_method: GlobalConst.CASH_PAYMENT,
            slug: tempBooking.slug,
            uuid: uuidv4(),
            price: Number(bData.price || 0),
            total_charge: Number(bData.total_charge || 0),
            coupon_code: bData.coupon_code ? String(bData.coupon_code) : null,
            discount_amount: Number(bData.discount_amount || 0),
            payable_price: Number(bData.payable_price || 0),
            message: String(bData.message || ""),
            type: GlobalConst.CASH_PAYMENT,
            remark: GlobalConst.CASH_PAYMENT,
            status: PaymentGatewayConst.STATUS_PENDING,
            device: extractClientDevice(req),
          },
        ],
        { session }
      );
      await BookingTempData.deleteOne({ _id: tempBooking._id }).session(session || null);
      return booking;
    });

    if (created.coupon_code) {
      await recordCouponRedemption(created.coupon_code);
    }

    await Promise.all([
      UserNotification.create({
        user_id: user._id,
        message: {
          title: "Your Booking",
          doctor: doctor.name,
          date: created.date,
          from_time: schedule.from_time,
          to_time: schedule.to_time,
          success: "Successfully Booked.",
        },
      }),
      broadcastUserNotification(user._id.toString(), {
        title: `Booking Confirmed (${created.trx_id})`,
        subtitle: `${doctor.name} · ${created.date} (${schedule.from_time} - ${schedule.to_time})`,
        href: "/user/my-booking",
      }),
      broadcastHospitalNotification(doctor.hospital_id.toString(), {
        title: `New Doctor Booking (${created.trx_id})`,
        subtitle: `${String(bData.name || user.firstname)} · ${doctor.name} · ${created.date}`,
        href: "/hospitals/booking-request",
      }),
      notifyAdminEvent({
        type: "BOOKING",
        kind: "booking",
        title: `New Cash Booking #${created.trx_id} (${doctor.name})`,
        subtitle: `${String(bData.name || user.firstname)} · ${created.date}`,
        href: "/admin/booking-log",
      }),
    ]);

    const settings = await getBasicSettings();
    if (settings.email_notification && bData.email) {
      const defCur = await getDefaultCurrency();
      await sendEmail({
        to: String(bData.email),
        subject: `Booking Confirmation - ${created.trx_id}`,
        html: renderBookingConfirmationHtml({
          siteName: settings.site_name,
          trxId: created.trx_id,
          patientName: String(bData.name || user.firstname),
          doctorName: doctor.name,
          doctorContact: doctor.contact || undefined,
          doctorAddress: doctor.address || undefined,
          supportEmail: settings.mail_config?.from || undefined,
          date: created.date,
          scheduleTime: `${schedule.from_time} - ${schedule.to_time}`,
          fees: `${created.price.toFixed(2)} ${defCur.code}`,
          charge: `${created.total_charge.toFixed(2)} ${defCur.code}`,
          payable: `${created.payable_price.toFixed(2)} ${defCur.code}`,
          paymentMethod: "Cash Payment",
          status: "Pending",
        }),
      });
    }

    return apiSuccess("Appointment confirmed successfully!", {
      booking: created,
      redirect: "/user/my-booking",
    });
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Booking confirmation failed.", null, 400);
  }
}

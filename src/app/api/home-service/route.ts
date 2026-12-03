import { NextRequest } from "next/server";
import { v4 as uuidv4 } from "uuid";
import slugify from "slugify";
import { connectDB } from "@/lib/db/mongoose";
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

// GET /api/home-service?hospital_id=... -> Eligible home service investigations
export async function GET(req: NextRequest) {
  await connectDB();
  const hospitalId = req.nextUrl.searchParams.get("hospital_id");
  const homeCat = await InvestigationCategory.findOne({
    numeric_id: GlobalConst.HOME_SERVICE_CATEGORY_ID,
  }).lean();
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
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const hospitalId = String(body.hospital_id || "");
  const name = String(body.name || "").trim();
  const gender = String(body.gender || "").trim();
  const age = String(body.age || "").trim();
  const ageType = String(body.age_type || "year").trim();
  const number = String(body.number || "").trim();
  const email = String(body.email || user.email).trim();
  const address = String(body.address || "").trim();
  const date = String(body.date || "").trim();
  const time = String(body.time || "").trim();
  const shift = String(body.shift || "morning").trim();
  const message = String(body.message || "").trim();
  const investigationIds = Array.isArray(body.investigations)
    ? body.investigations.map(String)
    : [];

  if (!hospitalId || !name || !gender || !age || !number || !date || !time || investigationIds.length === 0) {
    return apiError("Please complete all required fields and select at least one home service.", null, 422);
  }

  const hospital = await Hospital.findById(hospitalId);
  if (!hospital || !hospital.status) return apiError("Hospital not found.", null, 404);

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

  const selectedInvs = await Investigation.find({
    _id: { $in: investigationIds },
    hospital_id: hospital._id,
    status: true,
  }).lean();
  if (selectedInvs.length === 0) {
    return apiError("No valid home service investigations found.", null, 422);
  }

  const price = selectedInvs.reduce(
    (sum, inv) => sum + Number(inv.offer_price ?? inv.regular_price ?? 0),
    0
  );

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
      price: Number(inv.offer_price ?? inv.regular_price ?? 0),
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
  const trxId = generateTrxId("PB", 8);
  const booking = await ServiceBooking.create({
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
  });

  await BookingTempData.deleteOne({ _id: temp._id });

  await UserNotification.create({
    user_id: user._id,
    message: {
      title: "Home Service Booking",
      doctor: String(data.hospital_name || "Home Service"),
      date: booking.date,
      from_time: String(data.time || ""),
      to_time: String(data.shift || ""),
      success: "Successfully Booked.",
    },
  });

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

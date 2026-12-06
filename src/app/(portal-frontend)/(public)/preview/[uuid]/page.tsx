import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import {
  BookingTempData,
  Doctor,
  DoctorSchedule,
  PaymentGateway,
  PaymentGatewayCurrency,
} from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { issueUserEmailVerification } from "@/lib/auth/email-verification";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import { normalizeGatewayRatesForBaseCurrency } from "@/lib/payments";
import DoctorBookingPreviewClient from "@/components/frontend/DoctorBookingPreviewClient";

export const dynamic = "force-dynamic";

export default async function DoctorBookingPreviewPage({
  params,
}: {
  params: Promise<{ uuid: string }>;
}) {
  const { uuid } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/preview/${uuid}`)}`);

  await connectDB();
  if (!user.email_verified) {
    const settings = await getBasicSettings();
    const issued = await issueUserEmailVerification(user, settings, { reuseIfActive: true });
    redirect(
      `/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(`/preview/${uuid}`)}`
    );
  }
  const temp = await BookingTempData.findOne({ uuid, user_id: user._id }).lean();
  if (
    !temp ||
    Date.now() - new Date(temp.createdAt).getTime() > GlobalConst.BOOKING_EXP_SEC * 1000
  ) {
    redirect("/find-doctor?payment=error&msg=Booking+session+not+found+or+expired");
  }

  await normalizeGatewayRatesForBaseCurrency();
  const [doctor, schedule, gateways, gwCurrencies, defaultCur] = await Promise.all([
    Doctor.findById(temp.doctor_id).lean(),
    DoctorSchedule.findById(temp.schedule_id).lean(),
    PaymentGateway.find({
      type: PaymentGatewayConst.AUTOMATIC,
      slug: PaymentGatewayConst.PAYMENTMETHOD,
      status: true,
      alias: { $ne: PaymentGatewayConst.TATUM },
    }).lean(),
    PaymentGatewayCurrency.find().lean(),
    getDefaultCurrency(),
  ]);

  if (!doctor) redirect("/find-doctor?payment=error&msg=Doctor+not+found");
  const d = temp.data as Record<string, unknown>;

  const formattedGateways = gateways.map((gw) => ({
    _id: gw._id.toString(),
    name: gw.name,
    alias: gw.alias,
    imageUrl: getPublicAssetUrl(gw.image, "payment-gateways"),
    currencies: gwCurrencies
      .filter((c) => c.payment_gateway_id.toString() === gw._id.toString())
      .map((c) => ({
        _id: c._id.toString(),
        alias: c.alias,
        name: c.name,
        currency_code: c.currency_code,
        rate: Number(c.rate || 1),
      })),
  }));

  return (
    <DoctorBookingPreviewClient
      uuid={uuid}
      summary={{
        doctorName: doctor.name,
        specialty: doctor.specialty,
        scheduleText: `${String(d.date || "")} (${schedule?.from_time || ""} - ${schedule?.to_time || ""})`,
        patientName: String(d.name || ""),
        mobile: String(d.number || ""),
        email: String(d.email || user.email),
        fees: Number(d.price || 0),
        charge: Number(d.total_charge || 0),
        couponCode: d.coupon_code ? String(d.coupon_code) : undefined,
        discountAmount: Number(d.discount_amount || 0),
        payable: Number(d.payable_price || 0),
      }}
      gateways={formattedGateways}
      currencyCode={defaultCur.code}
    />
  );
}

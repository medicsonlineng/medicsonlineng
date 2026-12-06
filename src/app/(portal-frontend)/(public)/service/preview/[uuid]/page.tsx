import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { BookingTempData, PaymentGateway, PaymentGatewayCurrency } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { issueUserEmailVerification } from "@/lib/auth/email-verification";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import { getTranslator } from "@/lib/i18n";
import { normalizeGatewayRatesForBaseCurrency } from "@/lib/payments";
import HomeServicePreviewClient from "./HomeServicePreviewClient";

export const dynamic = "force-dynamic";

export default async function HomeServicePreviewPage({
  params,
}: {
  params: Promise<{ uuid: string }>;
}) {
  const { uuid } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/service/preview/${uuid}`)}`);

  await connectDB();
  if (!user.email_verified) {
    const settings = await getBasicSettings();
    const issued = await issueUserEmailVerification(user, settings, { reuseIfActive: true });
    redirect(
      `/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(`/service/preview/${uuid}`)}`
    );
  }
  const temp = await BookingTempData.findOne({ uuid, user_id: user._id }).lean();
  if (
    !temp ||
    Date.now() - new Date(temp.createdAt).getTime() > GlobalConst.BOOKING_EXP_SEC * 1000
  ) {
    redirect("/home-service");
  }

  await normalizeGatewayRatesForBaseCurrency();
  const [cur, gateways, gwCurrencies, { t }] = await Promise.all([
    getDefaultCurrency(),
    PaymentGateway.find({
      type: PaymentGatewayConst.AUTOMATIC,
      slug: PaymentGatewayConst.PAYMENTMETHOD,
      status: true,
      alias: { $ne: PaymentGatewayConst.TATUM },
    }).lean(),
    PaymentGatewayCurrency.find().lean(),
    getTranslator(),
  ]);

  const d = temp.data as Record<string, unknown>;
  const invs = (d.investigations as Array<{ name: string }>) || [];
  const price = Number(d.price || 0);
  const charge = Number(d.total_charge || 0);
  const discount = Number(d.discount_amount || 0);
  const couponCode = d.coupon_code ? String(d.coupon_code) : "";
  const payable = Number(d.payable_price || price + charge);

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
    <HomeServicePreviewClient
      uuid={uuid}
      payable={payable}
      gateways={formattedGateways}
      rows={[
        [t("Hospital Name"), String(d.hospital_name || "")],
        [t("Schedule Date"), String(d.date || "")],
        [t("Shift"), String(d.shift || "")],
        [t("Time"), String(d.time || "")],
        [t("Patient Name"), String(d.name || "")],
        [t("Patient Age"), `${String(d.age || "")} ${String(d.age_type || "")}`.trim()],
        [t("Patient Gender"), String(d.gender || "")],
        [t("Mobile"), String(d.number || "")],
        [t("Email"), String(d.email || user.email)],
        [t("Address"), String(d.address || "")],
        [t("Services"), invs.map((i) => i.name).join(", ")],
        [t("Service Fees"), `${price.toFixed(2)} ${cur.code}`],
        ...(charge > 0 ? ([[t("Fees & Charges"), `${charge.toFixed(2)} ${cur.code}`]] as Array<[string, string]>) : []),
        ...(discount > 0
          ? ([[`${t("Promo Discount")}${couponCode ? ` (${couponCode})` : ""}`, `-${discount.toFixed(2)} ${cur.code}`]] as Array<[string, string]>)
          : []),
        [t("Payable Amount"), `${payable.toFixed(2)} ${cur.code}`],
      ]}
    />
  );
}

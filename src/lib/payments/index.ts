import crypto from "node:crypto";
import Stripe from "stripe";
import { Types, type ClientSession } from "mongoose";
import { v4 as uuidv4 } from "uuid";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  BookingTempData,
  Currency,
  Doctor,
  DoctorBooking,
  DoctorSchedule,
  Hospital,
  HospitalMailLog,
  HospitalWallet,
  IPaymentGateway,
  IPaymentGatewayCurrency,
  PaymentGateway,
  PaymentGatewayCurrency,
  ServiceBooking,
  TemporaryData,
  Transaction,
  TransactionSetting,
  UserNotification,
} from "@/lib/models";
import { GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import { generateRandomToken, generateTrxId } from "@/lib/auth/helpers";
import { renderBookingConfirmationHtml, renderBrandedEmailHtml, sendEmail } from "@/lib/mail/mailer";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import {
  broadcastHospitalNotification,
  broadcastUserNotification,
  notifyAdminEvent,
} from "@/lib/realtime/pusher";
import { recordCouponRedemption } from "@/lib/booking/engagement";

export interface BookingChargeSetting {
  slug?: string;
  fixed_charge?: number;
  percent_charge?: number;
  min_limit?: number;
  max_limit?: number;
  status?: boolean;
}

export function calculateBookingCharges(
  baseAmount: number,
  setting?: BookingChargeSetting | null,
  fallbackDefaults?: { fixed_charge?: number; percent_charge?: number }
) {
  const price = Number(baseAmount) || 0;
  const active = setting ? setting.status !== false : true;
  const fixed = active
    ? Number(setting?.fixed_charge ?? fallbackDefaults?.fixed_charge ?? 0)
    : 0;
  const percent = active
    ? Number(setting?.percent_charge ?? fallbackDefaults?.percent_charge ?? 0)
    : 0;
  const percentCharge = (percent / 100) * price;
  const totalCharge = Number((fixed + percentCharge).toFixed(2));
  const payablePrice = Number((price + totalCharge).toFixed(2));
  return { price, fixedCharge: fixed, percentCharge, totalCharge, payablePrice };
}

export function validateBookingAmountLimits(
  baseAmount: number,
  setting?: BookingChargeSetting | null,
  currencyCode = "NGN"
): string | null {
  if (!setting || setting.status === false) return null;
  const amt = Number(baseAmount) || 0;
  const min = Number(setting.min_limit || 0);
  const max = Number(setting.max_limit || 0);
  if (min > 0 && amt < min) {
    return `Minimum booking amount is ${min.toFixed(2)} ${currencyCode}.`;
  }
  if (max > 0 && amt > max) {
    return `Maximum booking amount is ${max.toFixed(2)} ${currencyCode}.`;
  }
  return null;
}

export function calculateDoctorBookingCharges(
  doctorFees: number,
  setting?: BookingChargeSetting | null
) {
  return calculateBookingCharges(doctorFees, setting, { fixed_charge: 2, percent_charge: 1 });
}

export function calculateMoneyOutCharges(params: {
  amount: number;
  walletCurrencyRate: number;
  gatewayCurrency: {
    rate: number;
    fixed_charge: number;
    percent_charge: number;
    min_limit: number;
    max_limit: number;
  };
}) {
  const walletRate = params.walletCurrencyRate || 1;
  const gwRate = params.gatewayCurrency.rate || 1;
  const exchangeRate = (1 / walletRate) * gwRate;
  const fixedCharge = params.gatewayCurrency.fixed_charge / exchangeRate;
  const percentCharge =
    params.amount * (params.gatewayCurrency.percent_charge / 100);
  const totalCharge = fixedCharge + percentCharge;
  const totalPayable = params.amount + totalCharge;
  const willGet = params.amount * exchangeRate;
  const minLimit = params.gatewayCurrency.min_limit / exchangeRate;
  const maxLimit = params.gatewayCurrency.max_limit / exchangeRate;
  return {
    exchangeRate,
    fixedCharge,
    percentCharge,
    totalCharge,
    totalPayable,
    willGet,
    minLimit,
    maxLimit,
  };
}

const DEFAULT_USD_PER_NGN = 0.000625;

/**
 * Normalizes legacy USD-base Currency / PaymentGatewayCurrency records to the Naira base
 * without overwriting intentional admin customizations, and ensures a NGN manual payout gateway exists.
 */
export async function normalizeGatewayRatesForBaseCurrency(): Promise<void> {
  const defCur = await getDefaultCurrency();
  if (!defCur || defCur.code !== "NGN") return;

  const usdCur = await Currency.findOne({ code: "USD" }).lean();
  let usdRate = Number(usdCur?.rate || 0);
  if (!usdRate || usdRate >= 0.05) {
    usdRate = DEFAULT_USD_PER_NGN;
    if (usdCur?._id) {
      await Currency.findByIdAndUpdate(usdCur._id, { rate: DEFAULT_USD_PER_NGN });
    }
  }

  const allGwCurrencies = await PaymentGatewayCurrency.find().lean();
  const updates: Array<Promise<unknown>> = [];
  let hasNgnMoneyOut = false;

  const gwDocs = await PaymentGateway.find().select("_id slug").lean();
  const moneyOutGwIds = new Set(
    gwDocs
      .filter((g) => g.slug === PaymentGatewayConst.MONEYOUT_SLUG)
      .map((g) => g._id.toString())
  );

  for (const gc of allGwCurrencies) {
    const code = String(gc.currency_code || "").toUpperCase();
    const curRate = Number(gc.rate || 0);
    const isMoneyOut = moneyOutGwIds.has(gc.payment_gateway_id.toString());

    if (code === "NGN") {
      if (isMoneyOut) hasNgnMoneyOut = true;
      const needsRateFix = Math.abs(curRate - 1) > 0.0001;
      const needsLimitFix =
        curRate > 10 || (Number(gc.max_limit || 0) <= 10000 && Number(gc.min_limit || 0) < 50);
      if (needsRateFix || needsLimitFix) {
        updates.push(
          PaymentGatewayCurrency.findByIdAndUpdate(gc._id, {
            rate: 1,
            currency_symbol: "₦",
            ...(needsLimitFix
              ? {
                  min_limit: 500,
                  max_limit: 5000000,
                  fixed_charge: Number(gc.fixed_charge || 0) <= 5 ? 100 : Number(gc.fixed_charge),
                }
              : {}),
          })
        );
      }
    } else if (code === "USD" && (curRate <= 0 || curRate >= 0.05)) {
      updates.push(PaymentGatewayCurrency.findByIdAndUpdate(gc._id, { rate: usdRate }));
    } else if (["INR", "NPR", "PKR"].includes(code) && curRate > 10) {
      updates.push(
        PaymentGatewayCurrency.findByIdAndUpdate(gc._id, {
          rate: Number((curRate * usdRate).toFixed(6)),
        })
      );
    }
  }

  if (updates.length > 0) {
    await Promise.all(updates);
  }

  if (!hasNgnMoneyOut) {
    const bankGw = await PaymentGateway.findOneAndUpdate(
      { alias: "bank-transfer-ngn-manual" },
      {
        slug: PaymentGatewayConst.MONEYOUT_SLUG,
        code: 201,
        type: PaymentGatewayConst.MANUAL,
        name: "Bank Transfer (NGN)",
        title: "Nigerian Bank Transfer Payout",
        alias: "bank-transfer-ngn-manual",
        desc: "<p>Enter your Nigerian bank account details to receive Naira (NGN) payouts directly to your hospital bank account.</p>",
        input_fields: [
          {
            type: "text",
            label: "Bank Name",
            name: "bank_name",
            required: true,
            validation: { min: 2, max: 100, mimes: [], options: [], required: true },
          },
          {
            type: "text",
            label: "Account Number",
            name: "account_number",
            required: true,
            validation: { min: 8, max: 20, mimes: [], options: [], required: true },
          },
          {
            type: "text",
            label: "Account Name",
            name: "account_name",
            required: true,
            validation: { min: 2, max: 120, mimes: [], options: [], required: true },
          },
        ],
        supported_currencies: ["NGN"],
        status: true,
      },
      { upsert: true, new: true }
    );
    await PaymentGatewayCurrency.findOneAndUpdate(
      { alias: "money-out-bank-transfer-ngn-manual" },
      {
        payment_gateway_id: bankGw._id,
        name: "Bank Transfer NGN",
        alias: "money-out-bank-transfer-ngn-manual",
        currency_code: "NGN",
        currency_symbol: "₦",
        min_limit: 500,
        max_limit: 5000000,
        percent_charge: 1.5,
        fixed_charge: 100,
        rate: 1,
      },
      { upsert: true }
    );
  }
}

export function getCredentialValue(
  gateway: IPaymentGateway,
  keys: string[]
): string {
  const creds = gateway.credentials || [];
  for (const k of keys) {
    const found = creds.find(
      (c) =>
        c.name.toLowerCase() === k.toLowerCase() ||
        c.name.toLowerCase().replace(/-/g, "_") === k.toLowerCase().replace(/-/g, "_")
    );
    if (found?.value) return found.value;
  }
  return "";
}

export function verifyPerfectMoneyV2Hash(params: {
  paymentId: string;
  payeeAccount: string;
  paymentAmount: string;
  paymentUnits: string;
  paymentBatchNum: string;
  payerAccount: string;
  passphrase: string;
  timestampGmt: string;
  receivedHash: string;
}): boolean {
  const altPassHash = crypto
    .createHash("md5")
    .update(params.passphrase)
    .digest("hex")
    .toUpperCase();
  const raw = [
    params.paymentId,
    params.payeeAccount,
    params.paymentAmount,
    params.paymentUnits,
    params.paymentBatchNum,
    params.payerAccount,
    altPassHash,
    params.timestampGmt,
  ].join(":");
  const computed = crypto.createHash("md5").update(raw).digest("hex").toUpperCase();
  return computed === (params.receivedHash || "").toUpperCase();
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  secretKey: string,
  signature: string
): boolean {
  const expected = crypto
    .createHmac("sha256", secretKey)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return expected === signature;
}

export interface InitiateOnlinePaymentResult {
  action: "redirect" | "html_form" | "razorpay_btn";
  redirectUrl: string;
  token: string;
  gatewayAlias: string;
}

const SUPPORTED_CHECKOUT_GATEWAYS = new Set<string>([
  PaymentGatewayConst.STRIPE,
  PaymentGatewayConst.PAYPAL,
  PaymentGatewayConst.FLUTTERWAVE,
  PaymentGatewayConst.PAYSTACK,
  PaymentGatewayConst.RAZORPAY,
  PaymentGatewayConst.SSLCOMMERZ,
  PaymentGatewayConst.COIN_GATE,
  PaymentGatewayConst.QRPAY,
  PaymentGatewayConst.PERFECT_MONEY,
]);

export function isSupportedOnlineCheckoutGateway(alias: string): boolean {
  return SUPPORTED_CHECKOUT_GATEWAYS.has(alias);
}

/**
 * Shared gateway checkout initializer used by both patient online bookings
 * and hospital online cash-commission settlements.
 */
async function dispatchGatewayCheckout(params: {
  gateway: IPaymentGateway;
  gwCurrency: IPaymentGatewayCurrency;
  gatewayPayable: number;
  token: string;
  appUrl: string;
  itemTitle: string;
  customerEmail: string;
  customerName: string;
  source?: "WEB" | "APP";
  unsupportedMessage: string;
}): Promise<{
  action: InitiateOnlinePaymentResult["action"];
  redirectUrl: string;
  gatewayResponse: Record<string, unknown>;
}> {
  const { gateway, gwCurrency, gatewayPayable, token, appUrl, itemTitle } = params;
  const rSource = params.source === "APP" ? "&r-source=APP" : "";
  const successUrl = `${appUrl}/api/payments/success/${gateway.alias}?token=${token}${rSource}`;
  const cancelUrl = `${appUrl}/api/payments/cancel/${gateway.alias}?token=${token}${rSource}`;
  const callbackUrl = `${appUrl}/api/payments/callback/${gateway.alias}`;

  let action: InitiateOnlinePaymentResult["action"] = "redirect";
  let redirectUrl = successUrl;
  let gatewayResponse: Record<string, unknown> = {};

  switch (gateway.alias) {
    case PaymentGatewayConst.STRIPE: {
      const secretKey = getCredentialValue(gateway, ["secret_key", "test_secret_key", "live_secret_key"]);
      if (!secretKey) throw new Error("Stripe secret key is not configured in Admin -> Payment Methods.");
      const stripe = new Stripe(secretKey);
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: params.customerEmail,
        line_items: [
          {
            price_data: {
              currency: gwCurrency.currency_code.toLowerCase(),
              unit_amount: Math.round(gatewayPayable * 100),
              product_data: {
                name: itemTitle,
              },
            },
            quantity: 1,
          },
        ],
        success_url: successUrl,
        cancel_url: cancelUrl,
      });
      redirectUrl = session.url || successUrl;
      gatewayResponse = { session_id: session.id };
      break;
    }

    case PaymentGatewayConst.PAYPAL: {
      const clientId = getCredentialValue(gateway, ["client_id", "client-id"]);
      const clientSecret = getCredentialValue(gateway, ["client_secret", "secret_id", "secret-id"]);
      if (!clientId || !clientSecret) throw new Error("PayPal credentials are not configured.");
      const base =
        gateway.env === PaymentGatewayConst.ENV_PRODUCTION
          ? "https://api-m.paypal.com"
          : "https://api-m.sandbox.paypal.com";
      const authRes = await fetch(`${base}/v1/oauth2/token`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
      });
      const authJson = (await authRes.json()) as { access_token?: string };
      if (!authJson.access_token) throw new Error("PayPal authentication failed.");
      const orderRes = await fetch(`${base}/v2/checkout/orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${authJson.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [
            {
              amount: {
                currency_code: gwCurrency.currency_code,
                value: gatewayPayable.toFixed(2),
              },
            },
          ],
          application_context: {
            return_url: successUrl,
            cancel_url: cancelUrl,
          },
        }),
      });
      const orderJson = (await orderRes.json()) as {
        id?: string;
        links?: Array<{ rel: string; href: string }>;
      };
      const approve = orderJson.links?.find((l) => l.rel === "approve");
      if (!approve?.href) throw new Error("PayPal order creation failed.");
      redirectUrl = approve.href;
      gatewayResponse = { order_id: orderJson.id };
      break;
    }

    case PaymentGatewayConst.FLUTTERWAVE: {
      const secretKey = getCredentialValue(gateway, ["secret_key", "secret-key"]);
      if (!secretKey) throw new Error("Flutterwave secret key is not configured.");
      const flwRes = await fetch("https://api.flutterwave.com/v3/payments", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tx_ref: token,
          amount: gatewayPayable,
          currency: gwCurrency.currency_code,
          redirect_url: successUrl,
          customer: { email: params.customerEmail, name: params.customerName },
          customizations: { title: `MedicsOnline - ${itemTitle}` },
        }),
      });
      const flwJson = (await flwRes.json()) as { data?: { link?: string } };
      if (!flwJson.data?.link) throw new Error("Flutterwave initialization failed.");
      redirectUrl = flwJson.data.link;
      gatewayResponse = flwJson.data;
      break;
    }

    case PaymentGatewayConst.PAYSTACK: {
      const secretKey = getCredentialValue(gateway, ["secret_key", "secret-key"]);
      if (!secretKey) throw new Error("Paystack secret key is not configured.");
      const psCallback = `${appUrl}/api/payments/paystack/callback?token=${token}${rSource}`;
      const psRes = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: params.customerEmail,
          amount: Math.round(gatewayPayable * 100),
          currency: gwCurrency.currency_code,
          callback_url: psCallback,
          reference: token.slice(0, 32),
        }),
      });
      const psJson = (await psRes.json()) as {
        status?: boolean;
        data?: { authorization_url?: string; reference?: string };
      };
      if (!psJson.status || !psJson.data?.authorization_url) {
        throw new Error("Paystack initialization failed.");
      }
      redirectUrl = psJson.data.authorization_url;
      gatewayResponse = psJson.data;
      break;
    }

    case PaymentGatewayConst.RAZORPAY: {
      const keyId = getCredentialValue(gateway, ["key_id", "key-id"]);
      const secretKey = getCredentialValue(gateway, ["secret_key", "secret-key"]);
      if (!keyId || !secretKey) throw new Error("Razorpay credentials are not configured.");
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${keyId}:${secretKey}`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: Math.round(gatewayPayable * 100),
          currency: gwCurrency.currency_code,
          receipt: token.slice(0, 35),
        }),
      });
      const rzpOrder = (await rzpRes.json()) as { id?: string };
      if (!rzpOrder.id) throw new Error("Razorpay order creation failed.");
      action = "razorpay_btn";
      redirectUrl = `${appUrl}/payment-gateway/btn-pay/razorpay?token=${token}`;
      gatewayResponse = {
        key_id: keyId,
        order_id: rzpOrder.id,
        amount: Math.round(gatewayPayable * 100),
        currency: gwCurrency.currency_code,
        success_url: successUrl,
        cancel_url: cancelUrl,
        customer_name: params.customerName,
        customer_email: params.customerEmail,
      };
      break;
    }

    case PaymentGatewayConst.SSLCOMMERZ: {
      const storeId = getCredentialValue(gateway, ["store_id", "store-id"]);
      const storePass = getCredentialValue(gateway, ["secret_key", "secret-key", "store_passwd"]);
      if (!storeId || !storePass) throw new Error("SSLCommerz credentials are not configured.");
      const sslUrl =
        gateway.env === PaymentGatewayConst.ENV_PRODUCTION
          ? "https://securepay.sslcommerz.com/gwprocess/v4/api.php"
          : "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";
      const formBody = new URLSearchParams({
        store_id: storeId,
        store_passwd: storePass,
        total_amount: gatewayPayable.toFixed(2),
        currency: gwCurrency.currency_code,
        tran_id: token.slice(0, 30),
        success_url: successUrl,
        fail_url: cancelUrl,
        cancel_url: cancelUrl,
        ipn_url: callbackUrl,
        cus_name: params.customerName,
        cus_email: params.customerEmail,
        cus_phone: "0000000000",
        cus_add1: "N/A",
        cus_city: "N/A",
        cus_country: "Bangladesh",
        shipping_method: "NO",
        product_name: itemTitle,
        product_category: "Healthcare",
        product_profile: "general",
      });
      const sslRes = await fetch(sslUrl, {
        method: "POST",
        body: formBody,
      });
      const sslJson = (await sslRes.json()) as { GatewayPageURL?: string };
      if (!sslJson.GatewayPageURL) throw new Error("SSLCommerz initialization failed.");
      redirectUrl = sslJson.GatewayPageURL;
      gatewayResponse = sslJson;
      break;
    }

    case PaymentGatewayConst.COIN_GATE: {
      const isProd = gateway.env === PaymentGatewayConst.ENV_PRODUCTION;
      const baseUrl = getCredentialValue(
        gateway,
        isProd ? ["production_url", "production-url"] : ["sandbox_url", "sandbox-url"]
      );
      const appToken = getCredentialValue(
        gateway,
        isProd ? ["production_app_token", "production-app-token"] : ["sandbox_app_token", "sandbox-app-token"]
      );
      if (!baseUrl || !appToken) throw new Error("CoinGate credentials are not configured.");
      const cgRes = await fetch(`${baseUrl.replace(/\/+$/, "")}/orders`, {
        method: "POST",
        headers: {
          Authorization: `Token ${appToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          order_id: token,
          price_amount: gatewayPayable,
          price_currency: gwCurrency.currency_code,
          receive_currency: gwCurrency.currency_code,
          callback_url: callbackUrl,
          cancel_url: cancelUrl,
          success_url: successUrl,
        }),
      });
      const cgJson = (await cgRes.json()) as { payment_url?: string; id?: number };
      if (!cgJson.payment_url) throw new Error("CoinGate order creation failed.");
      redirectUrl = cgJson.payment_url;
      gatewayResponse = cgJson;
      break;
    }

    case PaymentGatewayConst.QRPAY: {
      const isProd = gateway.env === PaymentGatewayConst.ENV_PRODUCTION;
      const baseUrl = getCredentialValue(
        gateway,
        isProd ? ["production_url", "production-url"] : ["sandbox_url", "sandbox-url"]
      );
      const clientId = getCredentialValue(gateway, ["client_id", "client-id"]);
      const secretId = getCredentialValue(gateway, ["secret_id", "secret-id"]);
      if (!baseUrl || !clientId || !secretId) throw new Error("QRPay credentials are not configured.");
      const tokRes = await fetch(`${baseUrl.replace(/\/+$/, "")}/authentication/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: clientId, secret_id: secretId }),
      });
      const tokJson = (await tokRes.json()) as { data?: { access_token?: string } };
      const accessToken = tokJson.data?.access_token;
      if (!accessToken) throw new Error("QRPay token request failed.");
      const payRes = await fetch(`${baseUrl.replace(/\/+$/, "")}/payment/create`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: gatewayPayable,
          currency: gwCurrency.currency_code,
          return_url: successUrl,
          cancel_url: cancelUrl,
          custom: token,
        }),
      });
      const payJson = (await payRes.json()) as { data?: { payment_url?: string } };
      if (!payJson.data?.payment_url) throw new Error("QRPay payment creation failed.");
      redirectUrl = payJson.data.payment_url;
      gatewayResponse = payJson.data;
      break;
    }

    case PaymentGatewayConst.PERFECT_MONEY: {
      const account = getCredentialValue(gateway, ["account_usd", "account_eur", "account"]);
      if (!account) throw new Error("Perfect Money account is not configured.");
      action = "html_form";
      redirectUrl = `${appUrl}/payment-gateway/redirect-form/perfect-money?token=${token}`;
      gatewayResponse = {
        action_url: "https://perfectmoney.com/api/step1.asp",
        method: "POST",
        fields: {
          PAYEE_ACCOUNT: account,
          PAYEE_NAME: "MedicsOnline",
          PAYMENT_ID: token.slice(0, 32),
          PAYMENT_AMOUNT: gatewayPayable.toFixed(2),
          PAYMENT_UNITS: gwCurrency.currency_code,
          STATUS_URL: callbackUrl,
          PAYMENT_URL: successUrl,
          NOPAYMENT_URL: cancelUrl,
        },
      };
      break;
    }

    default:
      throw new Error(params.unsupportedMessage);
  }

  return { action, redirectUrl, gatewayResponse };
}

export async function initiateOnlineBookingPayment(params: {
  bookingTempUuid: string;
  gatewayCurrencyAlias: string;
  userId: string;
  userEmail: string;
  userName: string;
  source?: "WEB" | "APP";
  appOrigin?: string;
}): Promise<InitiateOnlinePaymentResult> {
  await connectDB();
  const tempBooking = await BookingTempData.findOne({ uuid: params.bookingTempUuid });
  if (!tempBooking) throw new Error("Booking session expired or not found.");

  const gwCurrency = (await PaymentGatewayCurrency.findOne({
    alias: params.gatewayCurrencyAlias,
  })) as IPaymentGatewayCurrency | null;
  if (!gwCurrency) throw new Error("Invalid payment gateway currency selected.");

  const gateway = (await PaymentGateway.findById(
    gwCurrency.payment_gateway_id
  )) as IPaymentGateway | null;
  if (!gateway || !gateway.status) throw new Error("Payment gateway is unavailable.");

  const bData = tempBooking.data as Record<string, unknown>;
  const bookingKind = (String(bData.booking_kind || (tempBooking.doctor_id ? "doctor" : "home-service"))) as
    | "doctor"
    | "home-service"
    | "health-package";
  const payablePrice = Number(bData.payable_price || bData.price || 0);
  const price = Number(bData.price || 0);
  const totalCharge = Number(bData.total_charge || 0);
  const gatewayPayable = Number((gwCurrency.rate * payablePrice).toFixed(2));

  if (
    gwCurrency.min_limit > 0 &&
    gatewayPayable < gwCurrency.min_limit
  ) {
    throw new Error(
      `Minimum payment for ${gwCurrency.currency_code} is ${gwCurrency.min_limit} ${gwCurrency.currency_code}.`
    );
  }
  if (
    gwCurrency.max_limit > 0 &&
    gatewayPayable > gwCurrency.max_limit
  ) {
    throw new Error(
      `Maximum payment for ${gwCurrency.currency_code} is ${gwCurrency.max_limit} ${gwCurrency.currency_code}.`
    );
  }

  const doctor = tempBooking.doctor_id ? await Doctor.findById(tempBooking.doctor_id) : null;
  if (bookingKind === "doctor" && !doctor) throw new Error("Doctor not found.");

  const resolvedHospitalId = doctor?.hospital_id?.toString() || String(bData.hospital_id || "");
  if (!resolvedHospitalId) throw new Error("Hospital not found.");
  const hospitalDoc = await Hospital.findById(resolvedHospitalId).select("hospital_name").lean();

  const itemTitle =
    bookingKind === "doctor"
      ? `Doctor Appointment - ${doctor?.name || "Doctor"}`
      : bookingKind === "health-package"
        ? `Health Package - ${String(bData.package_name || hospitalDoc?.hospital_name || "Package")}`
        : `Home Service - ${String(bData.hospital_name || hospitalDoc?.hospital_name || "Service")}`;

  const defaultCur = await getDefaultCurrency();
  const wallet = await HospitalWallet.findOne({
    hospital_id: resolvedHospitalId,
    currency_id: defaultCur._id,
  });

  const appUrl = (
    params.appOrigin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://medicsonlineng.vercel.app"
  ).replace(/\/+$/, "");
  const token = generateRandomToken(60);

  const tempPayload = {
    booking_kind: bookingKind,
    gateway_id: gateway._id.toString(),
    gateway_alias: gateway.alias,
    gateway_name: gateway.name,
    gateway_currency_id: gwCurrency._id.toString(),
    gateway_currency_code: gwCurrency.currency_code,
    booking_temp_uuid: tempBooking.uuid,
    doctor_id: doctor?._id?.toString() || null,
    health_package_id: bData.health_package_id ? String(bData.health_package_id) : null,
    hospital_id: resolvedHospitalId,
    wallet_id: wallet?._id?.toString() || null,
    user_id: params.userId,
    price,
    total_charge: totalCharge,
    payable_price: payablePrice,
    coupon_code: bData.coupon_code ? String(bData.coupon_code) : null,
    discount_amount: Number(bData.discount_amount || 0),
    gateway_payable_price: gatewayPayable,
    source: params.source || "WEB",
  };

  const { action, redirectUrl, gatewayResponse } = await dispatchGatewayCheckout({
    gateway,
    gwCurrency,
    gatewayPayable,
    token,
    appUrl,
    itemTitle,
    customerEmail: params.userEmail,
    customerName: params.userName,
    source: params.source,
    unsupportedMessage: `Payment gateway '${gateway.alias}' is not supported for online booking.`,
  });

  await TemporaryData.create({
    type: PaymentGatewayConst.PAYMENTMETHOD,
    identifier: token,
    gateway_code: gateway.alias,
    currency_code: gwCurrency.currency_code,
    data: { ...tempPayload, response: gatewayResponse },
  });

  return { action, redirectUrl, token, gatewayAlias: gateway.alias };
}

/**
 * Atomically finalizes an online DoctorBooking on verified payment callback:
 * 1) Idempotent check via callback_ref
 * 2) Enforces schedule capacity (< max_client excluding canceled)
 * 3) Inserts DoctorBooking (type="online", status=PENDING)
 * 4) Credits HospitalWallet.balance += base doctor fee (platform retains total_charge)
 * 5) Cleans TemporaryData + BookingTempData, creates UserNotification & sends receipt email
 */
export async function finalizeOnlineBooking(params: {
  token: string;
  gatewayResponse: Record<string, unknown>;
  device?: Record<string, string>;
  creditWalletNow?: boolean;
}) {
  await connectDB();
  const existingDoc = await DoctorBooking.findOne({ callback_ref: params.token });
  if (existingDoc) return { booking: existingDoc, kind: "doctor" as const };
  const existingService = await ServiceBooking.findOne({ callback_ref: params.token });
  if (existingService) {
    return {
      booking: existingService,
      kind: (existingService.booking_type || "home-service") as "home-service" | "health-package",
    };
  }

  const tempData = await TemporaryData.findOne({ identifier: params.token });
  if (!tempData) throw new Error("Payment session expired or already processed.");

  const td = tempData.data as Record<string, unknown>;
  const bookingKind = (String(td.booking_kind || (td.doctor_id ? "doctor" : "home-service"))) as
    | "doctor"
    | "home-service"
    | "health-package";
  const bookingTemp = await BookingTempData.findOne({
    uuid: String(td.booking_temp_uuid || ""),
  });
  if (!bookingTemp) throw new Error("Booking temporary record expired.");

  const bData = bookingTemp.data as Record<string, unknown>;

  if (bookingKind === "home-service" || bookingKind === "health-package") {
    const hospitalId = String(td.hospital_id || bData.hospital_id || "");
    const hospitalDoc = await Hospital.findById(hospitalId).select("hospital_name").lean();
    const hospitalName = String(bData.hospital_name || hospitalDoc?.hospital_name || "Hospital");
    const prefix = bookingKind === "health-package" ? "HP" : "PB";

    const createdService = await withTransaction(async (session) => {
      if (bookingKind === "home-service") {
        const conflict = await ServiceBooking.countDocuments({
          hospital_id: hospitalId,
          date: String(bData.date || ""),
          "booking_data.data.time": String(bData.time || ""),
          booking_type: { $ne: "health-package" },
          status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
        }).session(session || null);
        if (conflict > 0) {
          throw new Error("This home service time slot was just booked. Please select another time.");
        }
      }

      const trxId = generateTrxId(prefix, 8);
      const [created] = await ServiceBooking.create(
        [
          {
            booking_type: bookingKind,
            health_package_id: td.health_package_id || bData.health_package_id || null,
            user_id: bookingTemp.user_id,
            hospital_id: hospitalId,
            booking_data: { data: bData },
            payment_gateway_currency_id: td.gateway_currency_id || null,
            trx_id: trxId,
            date: String(bData.date || ""),
            payment_method: String(td.gateway_name || "Online"),
            slug: bookingTemp.slug,
            uuid: uuidv4(),
            price: Number(td.price || 0),
            total_charge: Number(td.total_charge || 0),
            payable_price: Number(td.payable_price || td.price || 0),
            coupon_code: td.coupon_code ? String(td.coupon_code) : bData.coupon_code ? String(bData.coupon_code) : null,
            discount_amount: Number(td.discount_amount || bData.discount_amount || 0),
            gateway_payable_price: Number(td.gateway_payable_price || 0),
            payment_currency: String(td.gateway_currency_code || "NGN"),
            message: String(bData.message || ""),
            type: GlobalConst.ONLINE_PAYMENT,
            remark: String(td.gateway_alias || "online"),
            details: { gateway_response: params.gatewayResponse },
            status: PaymentGatewayConst.STATUS_PENDING,
            callback_ref: params.token,
            device: params.device || null,
          },
        ],
        { session }
      );

      if (params.creditWalletNow !== false) {
        if (td.wallet_id) {
          await HospitalWallet.findByIdAndUpdate(
            td.wallet_id,
            { $inc: { balance: Number(td.price || 0) } },
            { session }
          );
        } else {
          const defCur = await Currency.findOne({ default: true }).session(session || null);
          if (defCur) {
            await HospitalWallet.findOneAndUpdate(
              { hospital_id: hospitalId, currency_id: defCur._id },
              { $inc: { balance: Number(td.price || 0) } },
              { upsert: true, session }
            );
          }
        }
      }

      await TemporaryData.deleteOne({ _id: tempData._id }).session(session || null);
      await BookingTempData.deleteOne({ _id: bookingTemp._id }).session(session || null);
      return created;
    });

    const titleLabel =
      bookingKind === "health-package" ? "Health Package Order" : "Home Service Booking";
    if (createdService.coupon_code) {
      await recordCouponRedemption(createdService.coupon_code);
    }
    const subjectLabel =
      bookingKind === "health-package"
        ? String(bData.package_name || hospitalName)
        : hospitalName;

    await Promise.all([
      UserNotification.create({
        user_id: bookingTemp.user_id,
        message: {
          title: titleLabel,
          doctor: subjectLabel,
          date: createdService.date,
          from_time: String(bData.time || ""),
          to_time: String(bData.shift || ""),
          success: "Successfully Booked.",
        },
      }),
      broadcastUserNotification(bookingTemp.user_id.toString(), {
        title: `${titleLabel} Confirmed (${createdService.trx_id})`,
        subtitle: `${subjectLabel} · ${createdService.date}`,
        href: "/user/service-booking",
      }),
      broadcastHospitalNotification(hospitalId, {
        title: `Paid ${titleLabel} (${createdService.trx_id})`,
        subtitle: `${String(bData.name || "Patient")} · ${subjectLabel} · ${createdService.date}`,
        href: "/hospitals/home-service-request",
      }),
      notifyAdminEvent({
        type: "BOOKING",
        kind: "booking",
        title: `Online ${titleLabel} #${createdService.trx_id} (${createdService.payment_method})`,
        subtitle: `${subjectLabel} · ${createdService.date}`,
        href: "/admin/booking-log?type=home-service",
      }),
    ]);

    const settings = await getBasicSettings();
    if (settings.email_notification && bData.email) {
      const defCur = await getDefaultCurrency();
      await sendEmail({
        to: String(bData.email),
        subject: `${titleLabel} Confirmation - ${createdService.trx_id}`,
        html: renderBrandedEmailHtml({
          siteName: settings.site_name,
          greeting: `Hello <strong>${String(bData.name || "Patient")}</strong>,`,
          title: `${titleLabel} Confirmed`,
          bodyHtml: `<p>Your online payment for <strong>${subjectLabel}</strong> with ${hospitalName} has been confirmed.</p>`,
          details: [
            ["Booking ID", createdService.trx_id],
            ["Hospital", hospitalName],
            ["Service / Package", subjectLabel],
            ["Schedule Date", createdService.date],
            ["Shift / Time", `${String(bData.shift || "")} ${String(bData.time || "")}`.trim()],
            ["Base Fee", `${Number(createdService.price || 0).toFixed(2)} ${defCur.code}`],
            ["Platform Charge", `${Number(createdService.total_charge || 0).toFixed(2)} ${defCur.code}`],
            ["Total Paid", `${Number(createdService.payable_price || createdService.price || 0).toFixed(2)} ${defCur.code}`],
            ["Payment Method", createdService.payment_method],
          ],
        }),
      }).catch(() => {});
    }

    return { booking: createdService, kind: bookingKind };
  }

  const schedule = await DoctorSchedule.findById(bookingTemp.schedule_id);
  const doctor = await Doctor.findById(bookingTemp.doctor_id);
  if (!doctor || !schedule) throw new Error("Doctor or schedule no longer exists.");

  const createdBooking = await withTransaction(async (session) => {
    const activeCount = await DoctorBooking.countDocuments({
      doctor_id: doctor._id,
      schedule_id: schedule._id,
      date: String(bData.date || ""),
      status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
    }).session(session || null);

    if (activeCount >= schedule.max_client) {
      throw new Error("Selected schedule slot is already full.");
    }

    const trxId = generateTrxId("PB", 8);
    const [booking] = await DoctorBooking.create(
      [
        {
          doctor_id: doctor._id,
          schedule_id: schedule._id,
          user_id: bookingTemp.user_id,
          hospital_id: doctor.hospital_id,
          booking_data: { data: bData },
          payment_gateway_currency_id: td.gateway_currency_id,
          trx_id: trxId,
          date: String(bData.date || ""),
          payment_method: String(td.gateway_name || "Online"),
          slug: bookingTemp.slug,
          uuid: uuidv4(),
          total_charge: Number(td.total_charge || 0),
          price: Number(td.price || 0),
          payable_price: Number(td.payable_price || 0),
          coupon_code: td.coupon_code ? String(td.coupon_code) : bData.coupon_code ? String(bData.coupon_code) : null,
          discount_amount: Number(td.discount_amount || bData.discount_amount || 0),
          gateway_payable_price: Number(td.gateway_payable_price || 0),
          message: String(bData.message || ""),
          type: GlobalConst.ONLINE_PAYMENT,
          payment_currency: String(td.gateway_currency_code || "NGN"),
          remark: String(td.gateway_alias || "online"),
          details: { gateway_response: params.gatewayResponse },
          status: PaymentGatewayConst.STATUS_PENDING,
          callback_ref: params.token,
          device: params.device || null,
        },
      ],
      { session }
    );

    if (params.creditWalletNow !== false) {
      // Fix Paystack/legacy bug: always locate HospitalWallet by _id OR (hospital_id + default currency)
      if (td.wallet_id) {
        await HospitalWallet.findByIdAndUpdate(
          td.wallet_id,
          { $inc: { balance: Number(td.price || 0) } },
          { session }
        );
      } else {
        const defCur = await Currency.findOne({ default: true }).session(session || null);
        if (defCur) {
          await HospitalWallet.findOneAndUpdate(
            { hospital_id: doctor.hospital_id, currency_id: defCur._id },
            { $inc: { balance: Number(td.price || 0) } },
            { upsert: true, session }
          );
        }
      }
    }

    await TemporaryData.deleteOne({ _id: tempData._id }).session(session || null);
    await BookingTempData.deleteOne({ _id: bookingTemp._id }).session(session || null);
    return booking;
  });

  if (createdBooking.coupon_code) {
    await recordCouponRedemption(createdBooking.coupon_code);
  }

  await Promise.all([
    UserNotification.create({
      user_id: bookingTemp.user_id,
      message: {
        title: "Your Booking",
        doctor: doctor.name,
        date: String(bData.date || ""),
        from_time: schedule.from_time,
        to_time: schedule.to_time,
        success: "Successfully Booked.",
      },
    }),
    broadcastUserNotification(bookingTemp.user_id.toString(), {
      title: `Online Payment Confirmed (${createdBooking.trx_id})`,
      subtitle: `${doctor.name} · ${createdBooking.date} (${schedule.from_time} - ${schedule.to_time})`,
      href: "/user/my-booking",
    }),
    broadcastHospitalNotification(doctor.hospital_id.toString(), {
      title: `Paid Booking Received (${createdBooking.trx_id})`,
      subtitle: `${String(bData.name || "Patient")} · ${doctor.name} · ${createdBooking.date}`,
      href: "/hospitals/booking-request",
    }),
    notifyAdminEvent({
      type: "BOOKING",
      kind: "booking",
      title: `Online Booking #${createdBooking.trx_id} (${createdBooking.payment_method})`,
      subtitle: `${doctor.name} · ${createdBooking.date}`,
      href: "/admin/booking-log",
    }),
  ]);

  const settings = await getBasicSettings();
  if (settings.email_notification && bData.email) {
    const defCur = await getDefaultCurrency();
    await sendEmail({
      to: String(bData.email),
      subject: `Booking Confirmation - ${createdBooking.trx_id}`,
      html: renderBookingConfirmationHtml({
        siteName: settings.site_name,
        trxId: createdBooking.trx_id,
        patientName: String(bData.name || "Patient"),
        doctorName: doctor.name,
        doctorContact: doctor.contact || undefined,
        doctorAddress: doctor.address || undefined,
        supportEmail: settings.mail_config?.from || undefined,
        date: createdBooking.date,
        scheduleTime: `${schedule.from_time} - ${schedule.to_time}`,
        fees: `${createdBooking.price.toFixed(2)} ${defCur.code}`,
        charge: `${createdBooking.total_charge.toFixed(2)} ${defCur.code}`,
        payable: `${createdBooking.payable_price.toFixed(2)} ${defCur.code}`,
        paymentMethod: createdBooking.payment_method,
        status: "Pending",
      }),
    });
  }

  return { booking: createdBooking, kind: "doctor" as const };
}

export async function finalizeOnlineDoctorBooking(params: {
  token: string;
  gatewayResponse: Record<string, unknown>;
  device?: Record<string, string>;
  creditWalletNow?: boolean;
}) {
  const res = await finalizeOnlineBooking(params);
  return res.booking;
}

const DEFAULT_TRX_SETTINGS = [
  {
    slug: "doctor",
    title: "Doctor Booking Charges",
    fixed_charge: 2,
    percent_charge: 1,
    min_limit: 0,
    max_limit: 0,
    monthly_limit: 0,
    daily_limit: 0,
    status: true,
  },
  {
    slug: "home-service",
    title: "Home Service Charges",
    fixed_charge: 0,
    percent_charge: 0,
    min_limit: 0,
    max_limit: 0,
    monthly_limit: 0,
    daily_limit: 0,
    status: true,
  },
  {
    slug: "health-package",
    title: "Health Package Charges",
    fixed_charge: 0,
    percent_charge: 0,
    min_limit: 0,
    max_limit: 0,
    monthly_limit: 0,
    daily_limit: 0,
    status: true,
  },
];

export async function ensureTransactionSettings() {
  await connectDB();
  for (const def of DEFAULT_TRX_SETTINGS) {
    await TransactionSetting.findOneAndUpdate(
      { slug: def.slug },
      { $setOnInsert: def },
      { upsert: true }
    ).catch(() => {});
  }
  return TransactionSetting.find().sort({ createdAt: 1 }).lean();
}

export async function getTransactionSettingBySlug(
  slug: "doctor" | "home-service" | "health-package"
) {
  await connectDB();
  const doc = await TransactionSetting.findOne({ slug }).lean();
  if (doc) return doc;
  const fallback = DEFAULT_TRX_SETTINGS.find((d) => d.slug === slug) || DEFAULT_TRX_SETTINGS[0];
  await TransactionSetting.findOneAndUpdate(
    { slug },
    { $setOnInsert: fallback },
    { upsert: true }
  ).catch(() => {});
  return fallback;
}

export async function getTransactionDoctorSetting() {
  return getTransactionSettingBySlug("doctor");
}

export interface HospitalCashCommissionItem {
  id: string;
  kind: "doctor" | "home-service" | "health-package";
  trx_id: string;
  label: string;
  date: string;
  base_fee: number;
  commission: number;
  payable_price: number;
  createdAt: string;
}

export interface HospitalCashCommissionSummary {
  totalAccruedCommission: number;
  pendingUpcomingCommission: number;
  totalSettledCommission: number;
  pendingSettlementAmount: number;
  outstandingCommission: number;
  availableToSettle: number;
  completedCashCount: number;
  cashItems: HospitalCashCommissionItem[];
}

export async function getHospitalCashCommissionSummary(
  hospitalId: string | Types.ObjectId,
  session?: ClientSession | null
): Promise<HospitalCashCommissionSummary> {
  await connectDB();
  const hid = typeof hospitalId === "string" ? new Types.ObjectId(hospitalId) : hospitalId;

  const [cashDocBookings, cashSvcBookings, pendingDocCash, pendingSvcCash, settlementTrxs] =
    await Promise.all([
      DoctorBooking.find({ hospital_id: hid, payment_method: "cash", status: 1 })
        .populate("doctor_id", "name")
        .select("trx_id date price total_charge payable_price doctor_id createdAt")
        .session(session || null)
        .sort({ createdAt: -1 })
        .lean(),
      ServiceBooking.find({ hospital_id: hid, payment_method: "cash", status: 1 })
        .select("trx_id date booking_type price total_charge payable_price details createdAt")
        .session(session || null)
        .sort({ createdAt: -1 })
        .lean(),
      DoctorBooking.find({ hospital_id: hid, payment_method: "cash", status: 2 })
        .select("total_charge")
        .session(session || null)
        .lean(),
      ServiceBooking.find({ hospital_id: hid, payment_method: "cash", status: 2 })
        .select("total_charge")
        .session(session || null)
        .lean(),
      Transaction.find({
        hospital_id: hid,
        type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
      })
        .select("request_amount status")
        .session(session || null)
        .lean(),
    ]);

  let totalAccrued = 0;
  const cashItems: HospitalCashCommissionItem[] = [];

  for (const b of cashDocBookings) {
    const commission = Number(b.total_charge || 0);
    totalAccrued += commission;
    const docName = (b.doctor_id as { name?: string } | null)?.name || "Doctor Appointment";
    cashItems.push({
      id: b._id.toString(),
      kind: "doctor",
      trx_id: b.trx_id,
      label: docName,
      date: b.date,
      base_fee: Number(b.price || 0),
      commission,
      payable_price: Number(b.payable_price || 0),
      createdAt: b.createdAt ? new Date(b.createdAt).toISOString() : "",
    });
  }

  for (const s of cashSvcBookings) {
    const commission = Number(s.total_charge || 0);
    totalAccrued += commission;
    const kind = (s.booking_type || "home-service") as "home-service" | "health-package";
    const sData = (s.details?.data || {}) as {
      package_name?: string;
      investigations?: Array<{ name?: string }>;
    };
    const label =
      kind === "health-package"
        ? sData.package_name || "Health Package"
        : (sData.investigations || []).map((i) => i.name).filter(Boolean).join(", ") ||
          "Home Service";
    cashItems.push({
      id: s._id.toString(),
      kind,
      trx_id: s.trx_id,
      label,
      date: s.date,
      base_fee: Number(s.price || 0),
      commission,
      payable_price: Number(s.payable_price || 0),
      createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : "",
    });
  }

  cashItems.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));

  const pendingUpcomingCommission = Number(
    (
      pendingDocCash.reduce((sum, b) => sum + Number(b.total_charge || 0), 0) +
      pendingSvcCash.reduce((sum, s) => sum + Number(s.total_charge || 0), 0)
    ).toFixed(2)
  );

  let totalSettled = 0;
  let pendingSettlement = 0;
  for (const t of settlementTrxs) {
    if (t.status === PaymentGatewayConst.STATUS_SUCCESS) {
      totalSettled += Number(t.request_amount || 0);
    } else if (t.status === PaymentGatewayConst.STATUS_PENDING) {
      pendingSettlement += Number(t.request_amount || 0);
    }
  }

  const totalAccruedCommission = Number(totalAccrued.toFixed(2));
  const totalSettledCommission = Number(totalSettled.toFixed(2));
  const pendingSettlementAmount = Number(pendingSettlement.toFixed(2));
  const outstandingCommission = Math.max(
    0,
    Number((totalAccruedCommission - totalSettledCommission).toFixed(2))
  );
  const availableToSettle = Math.max(
    0,
    Number((outstandingCommission - pendingSettlementAmount).toFixed(2))
  );

  return {
    totalAccruedCommission,
    pendingUpcomingCommission,
    totalSettledCommission,
    pendingSettlementAmount,
    outstandingCommission,
    availableToSettle,
    completedCashCount: cashDocBookings.length + cashSvcBookings.length,
    cashItems,
  };
}

export async function initiateCommissionSettlementPayment(params: {
  hospitalId: string;
  hospitalEmail: string;
  hospitalName: string;
  amount: number;
  gatewayCurrencyAlias: string;
  appOrigin?: string;
  source?: "WEB" | "APP";
}): Promise<InitiateOnlinePaymentResult> {
  await connectDB();
  await normalizeGatewayRatesForBaseCurrency();

  const summary = await getHospitalCashCommissionSummary(params.hospitalId);
  const settleAmt = Number(Number(params.amount || 0).toFixed(2));
  if (!Number.isFinite(settleAmt) || settleAmt <= 0) {
    throw new Error("Enter a valid commission settlement amount.");
  }
  if (settleAmt > summary.availableToSettle + 0.009) {
    throw new Error(
      `Settlement amount exceeds available unpaid cash commission (${summary.availableToSettle.toFixed(2)}).`
    );
  }

  const gwCurrency = (await PaymentGatewayCurrency.findOne({
    alias: params.gatewayCurrencyAlias,
  })) as IPaymentGatewayCurrency | null;
  if (!gwCurrency) throw new Error("Invalid payment gateway currency selected.");

  const gateway = (await PaymentGateway.findById(
    gwCurrency.payment_gateway_id
  )) as IPaymentGateway | null;
  if (!gateway || !gateway.status || gateway.type !== PaymentGatewayConst.AUTOMATIC) {
    throw new Error("Selected payment gateway is unavailable.");
  }

  const gatewayPayable = Number((gwCurrency.rate * settleAmt).toFixed(2));
  if (gwCurrency.min_limit > 0 && gatewayPayable < gwCurrency.min_limit) {
    throw new Error(
      `Minimum gateway payment for ${gwCurrency.currency_code} is ${gwCurrency.min_limit} ${gwCurrency.currency_code}.`
    );
  }
  if (gwCurrency.max_limit > 0 && gatewayPayable > gwCurrency.max_limit) {
    throw new Error(
      `Maximum gateway payment for ${gwCurrency.currency_code} is ${gwCurrency.max_limit} ${gwCurrency.currency_code}.`
    );
  }

  const appUrl = (
    params.appOrigin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://medicsonlineng.vercel.app"
  ).replace(/\/+$/, "");
  const token = generateRandomToken(60);

  const { action, redirectUrl, gatewayResponse } = await dispatchGatewayCheckout({
    gateway,
    gwCurrency,
    gatewayPayable,
    token,
    appUrl,
    itemTitle: `Cash Commission Settlement - ${params.hospitalName}`,
    customerEmail: params.hospitalEmail,
    customerName: params.hospitalName,
    source: params.source || "WEB",
    unsupportedMessage: `Payment gateway '${gateway.alias}' is not supported for online commission settlement.`,
  });

  await TemporaryData.create({
    type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
    identifier: token,
    gateway_code: gateway.alias,
    currency_code: gwCurrency.currency_code,
    data: {
      settlement_kind: "cash_commission",
      hospital_id: params.hospitalId,
      hospital_name: params.hospitalName,
      gateway_id: gateway._id.toString(),
      gateway_alias: gateway.alias,
      gateway_name: gateway.name,
      gateway_currency_id: gwCurrency._id.toString(),
      gateway_currency_code: gwCurrency.currency_code,
      request_amount: settleAmt,
      gateway_payable_price: gatewayPayable,
      exchange_rate: gwCurrency.rate,
      source: "WEB",
      response: gatewayResponse,
    },
  });

  return { action, redirectUrl, token, gatewayAlias: gateway.alias };
}

export async function finalizeCommissionSettlement(params: {
  token: string;
  gatewayResponse: Record<string, unknown>;
  status?: number;
}) {
  await connectDB();
  const existing = await Transaction.findOne({
    callback_ref: params.token,
    type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
  });
  if (existing) return { transaction: existing };

  const tempData = await TemporaryData.findOne({
    identifier: params.token,
    type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
  });
  if (!tempData) throw new Error("Commission settlement session expired or not found.");

  const td = tempData.data as Record<string, unknown>;
  const hospitalId = String(td.hospital_id || "");
  if (!hospitalId) throw new Error("Invalid settlement hospital reference.");

  const defCur = await getDefaultCurrency();
  const created = await withTransaction(async (session) => {
    const alreadyInTx = await Transaction.findOne({
      callback_ref: params.token,
      type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
    }).session(session || null);
    if (alreadyInTx) return alreadyInTx;

    const wallet = defCur._id
      ? await HospitalWallet.findOne({
          hospital_id: hospitalId,
          currency_id: defCur._id,
        }).session(session || null)
      : await HospitalWallet.findOne({ hospital_id: hospitalId }).session(session || null);

    const reqAmt = Number(Number(td.request_amount || 0).toFixed(2));
    const trxStatus = params.status ?? PaymentGatewayConst.STATUS_SUCCESS;

    const [trx] = await Transaction.create(
      [
        {
          type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
          trx_id: generateTrxId("CS", 16),
          user_type: GlobalConst.HOSPITAL,
          hospital_id: hospitalId,
          wallet_id: wallet?._id || null,
          payment_gateway_currency_id: td.gateway_currency_id || null,
          request_amount: reqAmt,
          request_currency: defCur.code || "NGN",
          exchange_rate: Number(td.exchange_rate || 1),
          percent_charge: 0,
          fixed_charge: 0,
          total_charge: 0,
          total_payable: Number(td.gateway_payable_price || reqAmt),
          receive_amount: reqAmt,
          receiver_type: "ADMIN",
          available_balance: Number((wallet?.balance || 0).toFixed(2)),
          payment_currency: String(td.gateway_currency_code || defCur.code || "NGN"),
          remark: `Cash commission settled via ${String(td.gateway_name || "Online Gateway")}`,
          details: {
            mode: "gateway",
            gateway_alias: td.gateway_alias,
            gateway_name: td.gateway_name,
            gateway_response: params.gatewayResponse,
          },
          status: trxStatus,
          callback_ref: params.token,
        },
      ],
      { session }
    );

    await TemporaryData.deleteOne({ _id: tempData._id }).session(session || null);
    return trx;
  });

  const hospitalDoc = await Hospital.findById(hospitalId)
    .select("hospital_name email")
    .lean();
  const hospName = hospitalDoc?.hospital_name || String(td.hospital_name || "Hospital");
  const amtText = `${Number(created.request_amount).toFixed(2)} ${defCur.code || "NGN"}`;

  await Promise.all([
    broadcastHospitalNotification(hospitalId, {
      title: `Cash Commission Settled (#${created.trx_id})`,
      subtitle: `${amtText} remitted via ${String(td.gateway_name || "Gateway")}`,
      href: "/hospitals/cash-settlement",
    }),
    notifyAdminEvent({
      type: "COMMISSION_SETTLEMENT",
      kind: "withdraw",
      title: `Cash Commission Settled #${created.trx_id} (${hospName})`,
      subtitle: `${amtText} via ${String(td.gateway_name || "Online Gateway")}`,
      href: "/admin/commission-settlements",
    }),
  ]);

  const settings = await getBasicSettings();
  if (settings.email_notification && hospitalDoc?.email) {
    const subject = `Cash Commission Settlement Confirmed - ${created.trx_id}`;
    const html = renderBrandedEmailHtml({
      siteName: settings.site_name,
      greeting: `Hello <strong>${hospName}</strong>,`,
      title: "Cash Commission Remittance Confirmed",
      bodyHtml: `<p>Your online platform commission settlement for Cash bookings has been received and applied to your account.</p>`,
      details: [
        ["Transaction ID", created.trx_id],
        ["Amount Settled", amtText],
        ["Payment Gateway", String(td.gateway_name || "Online Gateway")],
        [
          "Gateway Paid",
          `${Number(created.total_payable).toFixed(2)} ${String(created.payment_currency || defCur.code)}`,
        ],
        ["Status", "Settled"],
      ],
    });
    await Promise.all([
      HospitalMailLog.create({
        hospital_id: hospitalId,
        method: "SMTP",
        subject,
        message: html,
      }).catch(() => {}),
      sendEmail({ to: hospitalDoc.email, subject, html }).catch(() => {}),
    ]);
  }

  return { transaction: created };
}

export async function settleCashCommissionFromWallet(params: {
  hospitalId: string;
  amount: number;
  initiatedBy: "hospital" | "admin";
  adminId?: string;
  note?: string;
}) {
  await connectDB();
  const settleAmt = Number(Number(params.amount || 0).toFixed(2));
  if (!Number.isFinite(settleAmt) || settleAmt <= 0) {
    throw new Error("Enter a valid positive settlement amount.");
  }

  const defCur = await getDefaultCurrency();
  const { transaction, summary, hospital } = await withTransaction(async (session) => {
    const hospitalDoc = await Hospital.findById(params.hospitalId)
      .select("hospital_name email")
      .session(session || null)
      .lean();
    if (!hospitalDoc) throw new Error("Hospital not found.");

    const curSummary = await getHospitalCashCommissionSummary(params.hospitalId, session);
    if (curSummary.availableToSettle <= 0) {
      throw new Error("No unsettled cash commission balance is currently due.");
    }
    if (settleAmt > curSummary.availableToSettle + 0.009) {
      throw new Error(
        `Settlement amount (${settleAmt.toFixed(2)}) exceeds available unsettled balance (${curSummary.availableToSettle.toFixed(2)} ${defCur.code}).`
      );
    }

    const curId =
      defCur._id ||
      (await Currency.findOne({ default: true }).select("_id").session(session || null).lean())?._id;
    const updatedWallet = await HospitalWallet.findOneAndUpdate(
      {
        hospital_id: params.hospitalId,
        ...(curId ? { currency_id: curId } : {}),
        balance: { $gte: settleAmt },
      },
      { $inc: { balance: -settleAmt } },
      { session, new: true }
    );
    if (!updatedWallet) {
      throw new Error("Insufficient hospital online wallet balance for this settlement.");
    }

    const cleanBalance = Number(Math.max(0, updatedWallet.balance).toFixed(2));
    if (Math.abs(updatedWallet.balance - cleanBalance) > 0.0001) {
      updatedWallet.balance = cleanBalance;
      await updatedWallet.save({ session });
    }

    const trxId = generateTrxId("CS", 16);
    const [createdTrx] = await Transaction.create(
      [
        {
          type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
          trx_id: trxId,
          user_type: GlobalConst.HOSPITAL,
          hospital_id: params.hospitalId,
          wallet_id: updatedWallet._id,
          request_amount: settleAmt,
          request_currency: defCur.code || "NGN",
          exchange_rate: 1,
          percent_charge: 0,
          fixed_charge: 0,
          total_charge: 0,
          total_payable: settleAmt,
          receive_amount: settleAmt,
          receiver_type: "ADMIN",
          available_balance: cleanBalance,
          payment_currency: defCur.code || "NGN",
          remark:
            params.note?.trim() ||
            (params.initiatedBy === "admin"
              ? "Cash commission deducted from hospital online wallet by Admin"
              : "Cash commission settled from hospital online wallet"),
          details: {
            mode: "wallet",
            initiated_by: params.initiatedBy,
            admin_id: params.adminId || null,
            note: params.note?.trim() || "",
          },
          status: PaymentGatewayConst.STATUS_SUCCESS,
        },
      ],
      { session }
    );

    const nextSummary = await getHospitalCashCommissionSummary(params.hospitalId, session);
    return { transaction: createdTrx, summary: nextSummary, hospital: hospitalDoc };
  });

  const amtText = `${settleAmt.toFixed(2)} ${defCur.code || "NGN"}`;
  const sourceLabel =
    params.initiatedBy === "admin" ? "Deducted by Admin from Online Wallet" : "Hospital Online Wallet";

  await Promise.all([
    broadcastHospitalNotification(params.hospitalId, {
      title: `Cash Commission Settled (#${transaction.trx_id})`,
      subtitle: `${amtText} · ${sourceLabel}`,
      href: "/hospitals/cash-settlement",
    }),
    ...(params.initiatedBy === "hospital"
      ? [
          notifyAdminEvent({
            type: "COMMISSION_SETTLEMENT",
            kind: "withdraw",
            title: `Cash Commission Settled #${transaction.trx_id} (${hospital.hospital_name})`,
            subtitle: `${amtText} deducted from online wallet`,
            href: "/admin/commission-settlements",
          }),
        ]
      : []),
  ]);

  const settings = await getBasicSettings();
  if (settings.email_notification && hospital.email) {
    const subject = `Cash Commission Settled via Wallet - ${transaction.trx_id}`;
    const html = renderBrandedEmailHtml({
      siteName: settings.site_name,
      greeting: `Hello <strong>${hospital.hospital_name}</strong>,`,
      title: "Cash Commission Settled from Online Wallet",
      bodyHtml: `<p>${amtText} has been settled toward your accrued platform commission on completed Cash bookings.</p>`,
      details: [
        ["Transaction ID", transaction.trx_id],
        ["Settled Amount", amtText],
        ["Method", sourceLabel],
        ["Remaining Wallet Balance", `${Number(transaction.available_balance).toFixed(2)} ${defCur.code}`],
        ["Remaining Cash Commission Due", `${summary.outstandingCommission.toFixed(2)} ${defCur.code}`],
      ],
    });
    await Promise.all([
      HospitalMailLog.create({
        hospital_id: params.hospitalId,
        method: "SMTP",
        subject,
        message: html,
      }).catch(() => {}),
      sendEmail({ to: hospital.email, subject, html }).catch(() => {}),
    ]);
  }

  return { transaction, summary };
}

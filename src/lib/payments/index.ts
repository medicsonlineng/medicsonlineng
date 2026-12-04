import crypto from "node:crypto";
import Stripe from "stripe";
import { v4 as uuidv4 } from "uuid";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  BookingTempData,
  Currency,
  Doctor,
  DoctorBooking,
  DoctorSchedule,
  HospitalWallet,
  IPaymentGateway,
  IPaymentGatewayCurrency,
  PaymentGateway,
  PaymentGatewayCurrency,
  TemporaryData,
  TransactionSetting,
  UserNotification,
} from "@/lib/models";
import { GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import { generateRandomToken, generateTrxId } from "@/lib/auth/helpers";
import { renderBookingConfirmationHtml, sendEmail } from "@/lib/mail/mailer";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import {
  broadcastHospitalNotification,
  broadcastUserNotification,
  notifyAdminEvent,
} from "@/lib/realtime/pusher";

export function calculateDoctorBookingCharges(
  doctorFees: number,
  setting?: { fixed_charge?: number; percent_charge?: number } | null
) {
  const price = Number(doctorFees) || 0;
  const fixed = Number(setting?.fixed_charge ?? 2);
  const percent = Number(setting?.percent_charge ?? 1);
  const percentCharge = (percent / 100) * price;
  const totalCharge = Number((fixed + percentCharge).toFixed(2));
  const payablePrice = Number((price + totalCharge).toFixed(2));
  return { price, fixedCharge: fixed, percentCharge, totalCharge, payablePrice };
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
  const payablePrice = Number(bData.payable_price || 0);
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

  const doctor = await Doctor.findById(tempBooking.doctor_id);
  if (!doctor) throw new Error("Doctor not found.");

  const defaultCur = await getDefaultCurrency();
  const wallet = await HospitalWallet.findOne({
    hospital_id: doctor.hospital_id,
    currency_id: defaultCur._id,
  });

  const appUrl = (
    params.appOrigin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://medicsonlineng.vercel.app"
  ).replace(/\/+$/, "");
  const token = generateRandomToken(60);
  const rSource = params.source === "APP" ? "&r-source=APP" : "";
  const successUrl = `${appUrl}/api/payments/success/${gateway.alias}?token=${token}${rSource}`;
  const cancelUrl = `${appUrl}/api/payments/cancel/${gateway.alias}?token=${token}${rSource}`;
  const callbackUrl = `${appUrl}/api/payments/callback/${gateway.alias}`;

  const tempPayload = {
    gateway_id: gateway._id.toString(),
    gateway_alias: gateway.alias,
    gateway_name: gateway.name,
    gateway_currency_id: gwCurrency._id.toString(),
    gateway_currency_code: gwCurrency.currency_code,
    booking_temp_uuid: tempBooking.uuid,
    doctor_id: doctor._id.toString(),
    hospital_id: doctor.hospital_id.toString(),
    wallet_id: wallet?._id?.toString() || null,
    user_id: params.userId,
    price,
    total_charge: totalCharge,
    payable_price: payablePrice,
    gateway_payable_price: gatewayPayable,
    source: params.source || "WEB",
  };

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
        customer_email: params.userEmail,
        line_items: [
          {
            price_data: {
              currency: gwCurrency.currency_code.toLowerCase(),
              unit_amount: Math.round(gatewayPayable * 100),
              product_data: {
                name: `Doctor Appointment - ${doctor.name}`,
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
          customer: { email: params.userEmail, name: params.userName },
          customizations: { title: "MedicsOnline Appointment Payment" },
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
          email: params.userEmail,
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
        customer_name: params.userName,
        customer_email: params.userEmail,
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
        cus_name: params.userName,
        cus_email: params.userEmail,
        cus_phone: "0000000000",
        cus_add1: "N/A",
        cus_city: "N/A",
        cus_country: "Bangladesh",
        shipping_method: "NO",
        product_name: `Doctor Appointment - ${doctor.name}`,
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
      throw new Error(`Payment gateway '${gateway.alias}' is not supported for online booking.`);
  }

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
export async function finalizeOnlineDoctorBooking(params: {
  token: string;
  gatewayResponse: Record<string, unknown>;
  device?: Record<string, string>;
  creditWalletNow?: boolean;
}) {
  await connectDB();
  const existing = await DoctorBooking.findOne({ callback_ref: params.token });
  if (existing) return existing;

  const tempData = await TemporaryData.findOne({ identifier: params.token });
  if (!tempData) throw new Error("Payment session expired or already processed.");

  const td = tempData.data as Record<string, unknown>;
  const bookingTemp = await BookingTempData.findOne({
    uuid: String(td.booking_temp_uuid || ""),
  });
  if (!bookingTemp) throw new Error("Booking temporary record expired.");

  const bData = bookingTemp.data as Record<string, unknown>;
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

  return createdBooking;
}

export async function getTransactionDoctorSetting() {
  await connectDB();
  return (
    (await TransactionSetting.findOne({ slug: "doctor", status: true }).lean()) || {
      fixed_charge: 0,
      percent_charge: 0,
    }
  );
}

import Stripe from "stripe";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { getSettingsMap, getPrimaryCurrency } from "@/lib/settings";
import { calculateCancellationCharge, recordAppointmentCommissions } from "@/lib/pricing";
import { dispatchNotification } from "@/lib/notifications";
import { provisionAppointmentTelemed, cancelAppointmentTelemedEvent } from "@/lib/telemed";
import {
  Appointment,
  AppointmentTransaction,
  CommissionEarning,
  Wallet,
  WalletHistory,
  BillingRecord,
  User,
  Clinic,
  ClinicsService,
  createWithAutoId,
} from "@/models";

export interface PaymentInitRequest {
  appointmentId: number;
  userId: number;
  amount: number;
  method: string; // cash, Wallet, Stripe, Razor, Paystack, PayPal, Flutterwave, Airtel, PhonePay, Midtrans, Cinet, Sadad
  isAdvance?: boolean;
  isRemainingPayment?: boolean;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  origin?: string;
  returnTo?: "quick_booking" | "mobile_app" | "mobile_app_web";
}

export interface PaymentInitResponse {
  status: boolean;
  mode: "completed" | "redirect" | "razorpay_checkout";
  redirectUrl?: string;
  orderId?: string;
  razorpayKey?: string;
  amount?: number;
  currency?: string;
  message?: string;
  transactionId?: string;
}

export interface WalletTopupInitRequest {
  userId: number;
  amount: number;
  method: string;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  origin?: string;
}

function getCallbackSigningSecret(): string {
  return process.env.JWT_SECRET || process.env.APP_KEY || "medicsonline_payment_sig_secret";
}

export function signCallbackToken(params: {
  purpose: "appointment" | "wallet_topup";
  id: number;
  gateway: string;
  amount: number;
  advance?: number;
}): string {
  const payload = `${params.purpose}|${params.id}|${params.gateway.toLowerCase()}|${params.amount.toFixed(2)}|${params.advance ? 1 : 0}`;
  return crypto.createHmac("sha256", getCallbackSigningSecret()).update(payload).digest("hex").slice(0, 32);
}

export function verifyCallbackToken(params: {
  purpose: "appointment" | "wallet_topup";
  id: number;
  gateway: string;
  amount: number;
  advance?: number;
  sig: string | null;
}): boolean {
  if (!params.sig) return false;
  const expected = signCallbackToken(params);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(params.sig), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function getOrCreateWallet(userId: number): Promise<{ id: number; amount: number }> {
  await connectDB();
  let wallet = await Wallet.findOne({ user_id: userId, deleted_at: null }).lean<{
    id: number;
    amount: number;
  }>();
  if (!wallet) {
    const created = await createWithAutoId(Wallet, "wallets", {
      title: "Patient Wallet",
      user_id: userId,
      amount: 0,
      status: 1,
    });
    wallet = { id: Number(created.id), amount: 0 };
  }
  return { id: Number(wallet.id), amount: Number(wallet.amount || 0) };
}

export async function creditWallet(opts: {
  userId: number;
  amount: number;
  activityType: string;
  activityMessage: string;
  appointmentId?: number;
  externalTransactionId?: string;
  paymentMethod?: string;
  cancellationChargeAmount?: number;
  cancellationReason?: string;
}): Promise<number> {
  await connectDB();
  const wallet = await getOrCreateWallet(opts.userId);
  const newBalance = Math.round((wallet.amount + opts.amount) * 100) / 100;
  await Wallet.updateOne({ id: wallet.id }, { $set: { amount: newBalance, updated_at: new Date() } });
  await createWithAutoId(WalletHistory, "wallet_histories", {
    datetime: new Date().toISOString().replace("T", " ").slice(0, 19),
    user_id: opts.userId,
    activity_type: opts.activityType,
    activity_message: opts.activityMessage,
    activity_data: JSON.stringify({
      title: opts.activityMessage,
      user_id: opts.userId,
      amount: newBalance,
      credit_debit_amount: opts.amount,
      transaction_type: "credit",
      appointment_id: opts.appointmentId ?? null,
      ...(opts.externalTransactionId ? { external_transaction_id: opts.externalTransactionId } : {}),
      ...(opts.paymentMethod ? { payment_method: opts.paymentMethod } : {}),
      ...(opts.cancellationChargeAmount !== undefined ? { cancellation_charge_amount: opts.cancellationChargeAmount } : {}),
      ...(opts.cancellationReason ? { cancellation_reason: opts.cancellationReason } : {}),
    }),
  });
  return newBalance;
}

export async function finalizeWalletTopup(opts: {
  userId: number;
  amount: number;
  gateway: string;
  externalTransactionId: string;
}): Promise<{ balance: number; duplicate: boolean }> {
  await connectDB();
  const escapedTx = opts.externalTransactionId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const existing = await WalletHistory.findOne({
    user_id: opts.userId,
    activity_type: "wallet_topup",
    activity_data: { $regex: escapedTx },
  }).lean();
  if (existing) {
    const w = await getOrCreateWallet(opts.userId);
    return { balance: w.amount, duplicate: true };
  }

  const newBalance = await creditWallet({
    userId: opts.userId,
    amount: opts.amount,
    activityType: "wallet_topup",
    activityMessage: `Wallet top-up via ${opts.gateway}`,
    externalTransactionId: opts.externalTransactionId,
    paymentMethod: opts.gateway.toLowerCase(),
  });

  await dispatchNotification({
    type: "wallet_topup",
    recipientUserIds: [opts.userId],
    variables: {
      user_id: opts.userId,
      amount: opts.amount,
      payment_method: opts.gateway,
      external_transaction_id: opts.externalTransactionId,
    },
  });

  return { balance: newBalance, duplicate: false };
}

export async function debitWallet(opts: {
  userId: number;
  amount: number;
  activityType: string;
  activityMessage: string;
  appointmentId?: number;
  cancellationChargeAmount?: number;
  cancellationReason?: string;
}): Promise<{ ok: boolean; balance: number; message?: string }> {
  await connectDB();
  const wallet = await getOrCreateWallet(opts.userId);
  if (wallet.amount < opts.amount) {
    return { ok: false, balance: wallet.amount, message: "Insufficient wallet balance." };
  }
  const newBalance = Math.round((wallet.amount - opts.amount) * 100) / 100;
  await Wallet.updateOne({ id: wallet.id }, { $set: { amount: newBalance, updated_at: new Date() } });
  await createWithAutoId(WalletHistory, "wallet_histories", {
    datetime: new Date().toISOString().replace("T", " ").slice(0, 19),
    user_id: opts.userId,
    activity_type: opts.activityType,
    activity_message: opts.activityMessage,
    activity_data: JSON.stringify({
      title: opts.activityMessage,
      user_id: opts.userId,
      amount: newBalance,
      credit_debit_amount: opts.amount,
      transaction_type: "debit",
      appointment_id: opts.appointmentId ?? null,
      ...(opts.cancellationChargeAmount !== undefined ? { cancellation_charge_amount: opts.cancellationChargeAmount } : {}),
      ...(opts.cancellationReason ? { cancellation_reason: opts.cancellationReason } : {}),
    }),
  });
  return { ok: true, balance: newBalance };
}

export interface CancellationPreview {
  totalAmount: number;
  paymentStatus: number;
  advancePaid: number;
  paidAmount: number;
  chargeAmount: number;
  chargeType: string;
  chargeValue: number;
  refundAmount: number;
  walletDeduct: number;
}

/**
 * Computes exact PHP KiviCare cancellation charge, refund amount, and wallet deduction preview.
 */
export async function previewAppointmentCancellation(
  appt: Record<string, unknown>,
  tx: Record<string, unknown> | null
): Promise<CancellationPreview> {
  const totalAmount = Number(appt.total_amount || 0);
  const paymentStatus = Number(tx?.payment_status ?? 0);
  const advancePaid = Number(appt.advance_paid_amount || 0);
  const paidAmount = paymentStatus === 1 ? totalAmount : advancePaid;

  const calc = await calculateCancellationCharge(
    totalAmount,
    String(appt.start_date_time || `${appt.appointment_date || ""} ${appt.appointment_time || ""}`)
  );

  let refundAmount = 0;
  let walletDeduct = 0;

  if (paymentStatus === 0 || advancePaid > 0) {
    if (advancePaid >= calc.chargeAmount) {
      refundAmount = Math.round((advancePaid - calc.chargeAmount) * 100) / 100;
    } else {
      walletDeduct = Math.round((calc.chargeAmount - advancePaid) * 100) / 100;
      refundAmount = 0;
    }
  } else {
    refundAmount = Math.max(0, Math.round((totalAmount - calc.chargeAmount) * 100) / 100);
  }

  return {
    totalAmount,
    paymentStatus,
    advancePaid,
    paidAmount,
    chargeAmount: calc.chargeAmount,
    chargeType: calc.chargeType,
    chargeValue: calc.chargeValue,
    refundAmount,
    walletDeduct,
  };
}

/**
 * Exact PHP KiviCare cancellation, wallet refund / deduction, and unpaid commission reversal flow.
 */
export async function processAppointmentCancellation(opts: {
  appointmentId: number;
  reason?: string;
  actorId: number;
  actorName?: string;
}): Promise<{
  ok: boolean;
  statusCode?: number;
  message: string;
  refundAmount: number;
  walletDeduct: number;
  cancellationChargeAmount: number;
}> {
  await connectDB();
  const appt = await Appointment.findOne({ id: opts.appointmentId, deleted_at: null }).lean<Record<string, unknown>>();
  if (!appt) {
    return { ok: false, statusCode: 404, message: "Appointment not found.", refundAmount: 0, walletDeduct: 0, cancellationChargeAmount: 0 };
  }
  if (String(appt.status) === "cancelled") {
    return { ok: false, statusCode: 409, message: "Appointment is already cancelled.", refundAmount: 0, walletDeduct: 0, cancellationChargeAmount: 0 };
  }

  const patientId = Number(appt.user_id || 0);
  const tx = await AppointmentTransaction.findOne({ appointment_id: opts.appointmentId }).lean<Record<string, unknown>>();
  const preview = await previewAppointmentCancellation(appt, tx);
  const reason = (opts.reason || "Cancelled").trim();
  const wallet = await getOrCreateWallet(patientId);

  let actualDeduct = 0;
  if (preview.walletDeduct > 0 && wallet.amount >= preview.walletDeduct) {
    const deb = await debitWallet({
      userId: patientId,
      amount: preview.walletDeduct,
      activityType: "wallet_deduction",
      activityMessage: `Cancellation fee deducted for Appointment #${opts.appointmentId}`,
      appointmentId: opts.appointmentId,
      cancellationChargeAmount: preview.chargeAmount,
      cancellationReason: reason,
    });
    if (deb.ok) actualDeduct = preview.walletDeduct;
  }

  if (preview.refundAmount > 0) {
    await creditWallet({
      userId: patientId,
      amount: preview.refundAmount,
      activityType: "wallet_refund",
      activityMessage: `Refund for cancelled Appointment #${opts.appointmentId}`,
      appointmentId: opts.appointmentId,
      cancellationChargeAmount: preview.chargeAmount,
      cancellationReason: reason,
    });
  }

  await Appointment.updateOne(
    { id: opts.appointmentId },
    {
      $set: {
        status: "cancelled",
        cancellation_charge: preview.chargeValue,
        cancellation_type: preview.chargeType,
        cancellation_charge_amount: preview.chargeAmount,
        reason,
        updated_at: new Date(),
        updated_by: opts.actorId,
      },
    }
  );

  // Reverse non-paid commission accruals tied to this appointment
  await CommissionEarning.deleteMany({
    commissionable_id: opts.appointmentId,
    commissionable_type: "Modules\\Appointment\\Models\\Appointment",
    commission_status: { $ne: "paid" },
  });

  // Clean up Google Calendar / Meet event if provisioned
  await cancelAppointmentTelemedEvent(opts.appointmentId).catch(() => undefined);

  if (preview.refundAmount > 0) {
    await dispatchNotification({
      type: "wallet_refund",
      recipientUserIds: [patientId],
      variables: {
        user_id: patientId,
        user_name: opts.actorName || "Patient",
        refund_amount: preview.refundAmount,
        appointment_id: opts.appointmentId,
      },
    });
  }

  await dispatchNotification({
    type: "cancel_appointment",
    recipientUserIds: [patientId, Number(appt.doctor_id || 0)].filter(Boolean),
    includeTemplateRoles: true,
    variables: {
      id: opts.appointmentId,
      appointment_id: opts.appointmentId,
      user_id: patientId,
      user_name: opts.actorName || "Patient",
      doctor_id: Number(appt.doctor_id || 0),
      clinic_id: Number(appt.clinic_id || 0),
      service_id: Number(appt.service_id || 0),
      appointment_date: String(appt.appointment_date || ""),
      appointment_time: String(appt.appointment_time || ""),
    },
  });

  const msg =
    preview.refundAmount > 0
      ? `Appointment cancelled. ₦${preview.refundAmount.toLocaleString("en-NG", { minimumFractionDigits: 2 })} refunded to wallet.`
      : actualDeduct > 0
      ? `Appointment cancelled. ₦${actualDeduct.toLocaleString("en-NG", { minimumFractionDigits: 2 })} cancellation fee deducted from wallet.`
      : "Appointment cancelled successfully.";

  return {
    ok: true,
    message: msg,
    refundAmount: preview.refundAmount,
    walletDeduct: actualDeduct,
    cancellationChargeAmount: preview.chargeAmount,
  };
}

export async function finalizeAppointmentPayment(opts: {
  appointmentId: number;
  transactionType: string;
  externalTransactionId: string;
  paidAmount: number;
  isAdvance?: boolean;
  isCash?: boolean;
}): Promise<void> {
  await connectDB();
  const appt = await Appointment.findOne({ id: opts.appointmentId }).lean<Record<string, unknown>>();
  if (!appt) return;

  const isPaid = opts.isCash ? 0 : opts.isAdvance ? 0 : 1;
  const advStatus = !opts.isCash && opts.isAdvance ? 1 : 0;

  if (opts.isAdvance && !opts.isCash) {
    await Appointment.updateOne(
      { id: opts.appointmentId },
      {
        $set: {
          advance_paid_amount: opts.paidAmount,
          status: appt.status === "pending" ? "confirmed" : appt.status,
          updated_at: new Date(),
        },
      }
    );
  } else if (!opts.isCash) {
    await Appointment.updateOne(
      { id: opts.appointmentId },
      {
        $set: {
          status: appt.status === "pending" ? "confirmed" : appt.status,
          updated_at: new Date(),
        },
      }
    );
  }

  const existingTx = await AppointmentTransaction.findOne({
    appointment_id: opts.appointmentId,
  }).lean<{ id: number }>();

  const txUpdate = {
    transaction_type: opts.transactionType.toLowerCase(),
    external_transaction_id: opts.externalTransactionId,
    payment_status: isPaid,
    advance_payment_status: advStatus,
    updated_at: new Date(),
  };

  if (existingTx) {
    await AppointmentTransaction.updateOne({ id: existingTx.id }, { $set: txUpdate });
  } else {
    await createWithAutoId(AppointmentTransaction, "appointment_transactions", {
      appointment_id: opts.appointmentId,
      total_amount: Number(appt.total_amount || opts.paidAmount),
      ...txUpdate,
    });
  }

  // Update billing record if exists
  if (isPaid === 1) {
    await BillingRecord.updateMany(
      { appointment_id: opts.appointmentId },
      { $set: { payment_status: 1, updated_at: new Date() } }
    );
  }

  // Ensure Telemed (Google Meet / Zoom) link is provisioned for video consultations on payment confirmation
  if (!opts.isCash || opts.transactionType.toLowerCase() === "wallet") {
    await provisionAppointmentTelemed(opts.appointmentId).catch(() => undefined);
  }

  // Record commission ledger
  await recordAppointmentCommissions({
    appointmentId: opts.appointmentId,
    doctorId: Number(appt.doctor_id || 0),
    clinicId: Number(appt.clinic_id || 0),
    finalTotalAmount: Number(appt.total_amount || opts.paidAmount),
    paymentStatus: isPaid,
  });

  // Notify stakeholders
  const [patient, doctor, clinic, service] = await Promise.all([
    User.findOne({ id: appt.user_id }).lean<Record<string, unknown>>(),
    User.findOne({ id: appt.doctor_id }).lean<Record<string, unknown>>(),
    Clinic.findOne({ id: appt.clinic_id }).lean<Record<string, unknown>>(),
    ClinicsService.findOne({ id: appt.service_id }).lean<Record<string, unknown>>(),
  ]);

  await dispatchNotification({
    type: "new_appointment",
    includeTemplateRoles: true,
    variables: {
      id: opts.appointmentId,
      appointment_id: opts.appointmentId,
      user_id: Number(appt.user_id || 0),
      user_name: patient ? `${patient.first_name || ""} ${patient.last_name || ""}`.trim() : "Patient",
      doctor_id: Number(appt.doctor_id || 0),
      doctor_name: doctor ? `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() : "Doctor",
      clinic_id: Number(appt.clinic_id || 0),
      clinic_name: String(clinic?.name || ""),
      venue_address: String(clinic?.address || clinic?.name || ""),
      vendor_id: Number(clinic?.vendor_id || 0),
      service_id: Number(appt.service_id || 0),
      appointment_date: String(appt.appointment_date || ""),
      appointment_time: String(appt.appointment_time || ""),
      appointment_services_names: String(service?.name || ""),
      appointment_duration: String(appt.duration || 30),
    },
  });
}

/**
 * Initiates payment across all 12 KiviCare payment gateways.
 */
async function initiateDigitalGatewayCheckout(opts: {
  purpose: "appointment" | "wallet_topup";
  referenceEntityId: number;
  userId: number;
  amount: number;
  method: string;
  isAdvance?: boolean;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  origin?: string;
  returnTo?: "quick_booking" | "mobile_app" | "mobile_app_web";
}): Promise<PaymentInitResponse> {
  const settings = await getSettingsMap();
  const currency = await getPrimaryCurrency();
  const baseUrl = (opts.origin || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  const method = opts.method.toLowerCase();
  const adv = opts.isAdvance ? 1 : 0;
  const sig = signCallbackToken({
    purpose: opts.purpose,
    id: opts.referenceEntityId,
    gateway: method,
    amount: opts.amount,
    advance: adv,
  });

  const returnParam = opts.returnTo ? `&return_to=${encodeURIComponent(opts.returnTo)}` : "";
  const cancelUrl =
    opts.purpose === "wallet_topup"
      ? `${baseUrl}/wallet-history?payment=cancelled`
      : opts.returnTo === "mobile_app" || opts.returnTo === "mobile_app_web"
      ? `${baseUrl}/api/v1/payment/complete?status=error&msg=${encodeURIComponent("Payment was cancelled.")}&platform=${opts.returnTo === "mobile_app_web" ? "web" : "app"}`
      : opts.returnTo === "quick_booking"
      ? `${baseUrl}/quick-booking?payment=cancelled&appointment_id=${opts.referenceEntityId}`
      : `${baseUrl}/appointment-details/${opts.referenceEntityId}?payment=cancelled`;

  const successBase =
    opts.purpose === "wallet_topup"
      ? `${baseUrl}/api/frontend/payment-success?purpose=wallet_topup&user_id=${opts.userId}&gateway=${encodeURIComponent(method)}&amount=${opts.amount.toFixed(2)}&sig=${sig}`
      : `${baseUrl}/api/frontend/payment-success?purpose=appointment&appointment_id=${opts.referenceEntityId}&gateway=${encodeURIComponent(method)}&advance=${adv}&amount=${opts.amount.toFixed(2)}&sig=${sig}${returnParam}`;

  const itemTitle =
    opts.purpose === "wallet_topup"
      ? `MedicsOnline Wallet Top-Up`
      : `MedicsOnline Appointment #${opts.referenceEntityId}`;

  // STRIPE
  if (method === "stripe") {
    const secretKey = settings.stripe_secretkey || process.env.STRIPE_SECRET_KEY;
    if (!secretKey) return { status: false, mode: "completed", message: "Stripe secret key is not configured by Admin." };
    const stripe = new Stripe(secretKey);
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      customer_email: opts.customerEmail,
      line_items: [
        {
          price_data: {
            currency: currency.currency_code.toLowerCase(),
            product_data: { name: itemTitle },
            unit_amount: Math.round(opts.amount * 100),
          },
          quantity: 1,
        },
      ],
      success_url: `${successBase}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: cancelUrl,
    });
    return { status: true, mode: "redirect", redirectUrl: session.url || undefined, transactionId: session.id };
  }

  // PAYSTACK
  if (method === "paystack") {
    const secretKey = settings.paystack_secretkey || process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) return { status: false, mode: "completed", message: "Paystack secret key is not configured by Admin." };
    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: opts.customerEmail,
        amount: Math.round(opts.amount * 100),
        currency: currency.currency_code.toUpperCase(),
        callback_url: successBase,
        metadata: {
          purpose: opts.purpose,
          ...(opts.purpose === "wallet_topup"
            ? { user_id: opts.userId }
            : { appointment_id: opts.referenceEntityId }),
        },
      }),
    });
    const json = (await res.json()) as { status?: boolean; data?: { authorization_url?: string; reference?: string }; message?: string };
    if (!json.status || !json.data?.authorization_url) {
      return { status: false, mode: "completed", message: json.message || "Paystack initialization failed." };
    }
    return { status: true, mode: "redirect", redirectUrl: json.data.authorization_url, transactionId: json.data.reference };
  }

  // FLUTTERWAVE
  if (method === "flutterwave") {
    const secretKey = settings.flutterwave_secretkey || process.env.FLUTTERWAVE_SECRET_KEY;
    if (!secretKey) return { status: false, mode: "completed", message: "Flutterwave secret key is not configured by Admin." };
    const txRef = `MO-${opts.purpose === "wallet_topup" ? "WALLET" : "APPT"}-${opts.referenceEntityId}-${Date.now()}`;
    const res = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tx_ref: txRef,
        amount: opts.amount,
        currency: currency.currency_code.toUpperCase(),
        redirect_url: successBase,
        customer: { email: opts.customerEmail, name: opts.customerName, phonenumber: opts.customerPhone || "" },
        customizations: { title: "MedicsOnline", description: itemTitle },
      }),
    });
    const json = (await res.json()) as { status?: string; data?: { link?: string }; message?: string };
    if (json.status !== "success" || !json.data?.link) {
      return { status: false, mode: "completed", message: json.message || "Flutterwave initialization failed." };
    }
    return { status: true, mode: "redirect", redirectUrl: json.data.link, transactionId: txRef };
  }

  // PAYPAL
  if (method === "paypal") {
    const clientId = settings.paypal_clientid;
    const secret = settings.paypal_secretkey;
    if (!clientId || !secret) return { status: false, mode: "completed", message: "PayPal credentials not configured by Admin." };
    const ppBase = process.env.APP_MODE === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
    const auth = Buffer.from(`${clientId}:${secret}`).toString("base64");
    const tokRes = await fetch(`${ppBase}/v1/oauth2/token`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    });
    const tokJson = (await tokRes.json()) as { access_token?: string };
    if (!tokJson.access_token) return { status: false, mode: "completed", message: "PayPal auth failed." };

    const orderRes = await fetch(`${ppBase}/v2/checkout/orders`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokJson.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{ amount: { currency_code: currency.currency_code.toUpperCase(), value: opts.amount.toFixed(2) } }],
        application_context: {
          return_url: successBase,
          cancel_url: cancelUrl,
        },
      }),
    });
    const orderJson = (await orderRes.json()) as { id?: string; links?: Array<{ rel: string; href: string }> };
    const approve = orderJson.links?.find((l) => l.rel === "approve")?.href;
    if (!approve) return { status: false, mode: "completed", message: "PayPal order creation failed." };
    return { status: true, mode: "redirect", redirectUrl: approve, transactionId: orderJson.id };
  }

  // RAZORPAY (Real Razorpay Checkout JS -> signature verification)
  if (method === "razor" || method === "razorpay") {
    const keyId = settings.razorpay_publickey;
    const keySecret = settings.razorpay_secretkey;
    if (!keyId || !keySecret) return { status: false, mode: "completed", message: "Razorpay keys not configured by Admin." };
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const orderRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Math.round(opts.amount * 100),
        currency: currency.currency_code.toUpperCase(),
        receipt: `${opts.purpose}_${opts.referenceEntityId}_${Date.now()}`,
      }),
    });
    const orderJson = (await orderRes.json()) as { id?: string; error?: { description?: string } };
    if (!orderJson.id) {
      return { status: false, mode: "completed", message: orderJson.error?.description || "Razorpay order failed." };
    }
    const qs = new URLSearchParams({
      purpose: opts.purpose,
      ...(opts.purpose === "wallet_topup"
        ? { user_id: String(opts.userId) }
        : { appointment_id: String(opts.referenceEntityId) }),
      amount: opts.amount.toFixed(2),
      advance: String(adv),
      currency: currency.currency_code.toUpperCase(),
      key: keyId,
      name: opts.customerName,
      email: opts.customerEmail,
      sig,
    });
    return {
      status: true,
      mode: "razorpay_checkout",
      orderId: orderJson.id,
      razorpayKey: keyId,
      amount: Math.round(opts.amount * 100),
      currency: currency.currency_code.toUpperCase(),
      redirectUrl: `${baseUrl}/razorpay/payment/${orderJson.id}?${qs.toString()}`,
    };
  }

  // MIDTRANS
  if (method === "midtrans") {
    const serverKey = settings.midtrans_server_key || settings.midtrans_clientid;
    if (!serverKey) return { status: false, mode: "completed", message: "Midtrans credentials not configured by Admin." };
    const orderId = `MO-${opts.purpose === "wallet_topup" ? "WAL" : "APT"}-${opts.referenceEntityId}-${Date.now()}`;
    const snapUrl = process.env.APP_MODE === "live"
      ? "https://app.midtrans.com/snap/v1/transactions"
      : "https://app.sandbox.midtrans.com/snap/v1/transactions";
    const res = await fetch(snapUrl, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        transaction_details: { order_id: orderId, gross_amount: Math.round(opts.amount) },
        customer_details: { first_name: opts.customerName, email: opts.customerEmail },
        callbacks: { finish: successBase },
      }),
    });
    const json = (await res.json()) as { redirect_url?: string; error_messages?: string[] };
    if (!json.redirect_url) {
      return { status: false, mode: "completed", message: json.error_messages?.[0] || "Midtrans failed." };
    }
    return { status: true, mode: "redirect", redirectUrl: json.redirect_url, transactionId: orderId };
  }

  // CINETPAY
  if (method === "cinet") {
    const apiKey = settings.cinet_apikey;
    const siteId = settings.cinet_siteid;
    if (!apiKey || !siteId) return { status: false, mode: "completed", message: "CinetPay credentials not configured by Admin." };
    const txId = `CINET-${opts.referenceEntityId}-${Date.now()}`;
    const res = await fetch("https://api-checkout.cinetpay.com/v2/payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apikey: apiKey,
        site_id: siteId,
        transaction_id: txId,
        amount: Math.round(opts.amount),
        currency: currency.currency_code.toUpperCase(),
        description: itemTitle,
        return_url: successBase,
        notify_url: successBase,
        channels: "ALL",
      }),
    });
    const json = (await res.json()) as { data?: { payment_url?: string }; message?: string };
    if (!json.data?.payment_url) return { status: false, mode: "completed", message: json.message || "CinetPay failed." };
    return { status: true, mode: "redirect", redirectUrl: json.data.payment_url, transactionId: txId };
  }

  // PHONEPE
  if (method === "phonepay" || method === "phonepe") {
    const merchantId = settings.phonepay_merchant_id;
    const saltKey = settings.phonepay_salt_key;
    const saltIndex = settings.phonepay_salt_index || "1";
    if (!merchantId || !saltKey) return { status: false, mode: "completed", message: "PhonePe credentials not configured by Admin." };
    const txId = `PP${opts.referenceEntityId}${Date.now()}`;
    const payload = {
      merchantId,
      merchantTransactionId: txId,
      merchantUserId: `U${opts.userId}`,
      amount: Math.round(opts.amount * 100),
      redirectUrl: successBase,
      redirectMode: "REDIRECT",
      callbackUrl: successBase,
      paymentInstrument: { type: "PAY_PAGE" },
    };
    const b64 = Buffer.from(JSON.stringify(payload)).toString("base64");
    const checksum = crypto.createHash("sha256").update(`${b64}/pg/v1/pay${saltKey}`).digest("hex") + `###${saltIndex}`;
    const endpoint = process.env.APP_MODE === "live"
      ? "https://api.phonepe.com/apis/hermes/pg/v1/pay"
      : "https://api-preprod.phonepe.com/apis/pg-sandbox/pg/v1/pay";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-VERIFY": checksum },
      body: JSON.stringify({ request: b64 }),
    });
    const json = (await res.json()) as { data?: { instrumentResponse?: { redirectInfo?: { url?: string } } }; message?: string };
    const url = json.data?.instrumentResponse?.redirectInfo?.url;
    if (!url) return { status: false, mode: "completed", message: json.message || "PhonePe failed." };
    return { status: true, mode: "redirect", redirectUrl: url, transactionId: txId };
  }

  // AIRTEL MONEY & SADAD require real merchant integration (never simulate success)
  if (method === "airtel" || method === "sadad") {
    return {
      status: false,
      mode: "completed",
      message: `${method.toUpperCase()} real-time hosted web redirect is not supported without live merchant endpoint configuration. Please select Paystack, Flutterwave, Stripe, PayPal, or Razorpay.`,
    };
  }

  return { status: false, mode: "completed", message: `Unsupported payment method: ${opts.method}` };
}

/**
 * Initiates appointment payment (Cash, Wallet, or Real-Time Digital Gateways).
 */
export async function initiatePaymentGateway(
  req: PaymentInitRequest
): Promise<PaymentInitResponse> {
  const settings = await getSettingsMap();
  const method = req.method.toLowerCase();

  // 1. CASH
  if (method === "cash") {
    if (settings.cash === "0") {
      return { status: false, mode: "completed", message: "Cash payment is currently disabled by administrator." };
    }
    const txId = `CASH-${req.appointmentId}-${Date.now()}`;
    await finalizeAppointmentPayment({
      appointmentId: req.appointmentId,
      transactionType: "cash",
      externalTransactionId: txId,
      paidAmount: req.amount,
      isAdvance: req.isAdvance,
      isCash: true,
    });
    return { status: true, mode: "completed", transactionId: txId, message: "Appointment confirmed (Cash payment)." };
  }

  // 2. WALLET
  if (method === "wallet") {
    if (settings.wallet === "0") {
      return { status: false, mode: "completed", message: "Wallet payment is currently disabled by administrator." };
    }
    const debit = await debitWallet({
      userId: req.userId,
      amount: req.amount,
      activityType: "paid_for_appointment",
      activityMessage: `Paid for Appointment #${req.appointmentId}`,
      appointmentId: req.appointmentId,
    });
    if (!debit.ok) {
      return { status: false, mode: "completed", message: debit.message };
    }
    const txId = `WALLET-${req.appointmentId}-${Date.now()}`;
    await finalizeAppointmentPayment({
      appointmentId: req.appointmentId,
      transactionType: "wallet",
      externalTransactionId: txId,
      paidAmount: req.amount,
      isAdvance: req.isAdvance,
      isCash: false,
    });
    return { status: true, mode: "completed", transactionId: txId, message: "Paid via Wallet." };
  }

  return initiateDigitalGatewayCheckout({
    purpose: "appointment",
    referenceEntityId: req.appointmentId,
    userId: req.userId,
    amount: req.amount,
    method: req.method,
    isAdvance: req.isAdvance,
    customerEmail: req.customerEmail,
    customerName: req.customerName,
    customerPhone: req.customerPhone,
    origin: req.origin,
    returnTo: req.returnTo,
  });
}

/**
 * Initiates a REAL-TIME payment gateway session for Wallet Funding (never dummy-credits locally).
 */
export async function initiateWalletTopupGateway(
  req: WalletTopupInitRequest
): Promise<PaymentInitResponse> {
  const m = req.method.toLowerCase();
  if (m === "cash" || m === "wallet") {
    return {
      status: false,
      mode: "completed",
      message: "Wallet funding requires an admin-approved online payment gateway.",
    };
  }
  return initiateDigitalGatewayCheckout({
    purpose: "wallet_topup",
    referenceEntityId: req.userId,
    userId: req.userId,
    amount: req.amount,
    method: req.method,
    isAdvance: false,
    customerEmail: req.customerEmail,
    customerName: req.customerName,
    customerPhone: req.customerPhone,
    origin: req.origin,
  });
}

/**
 * Server-to-server real-time verification against each payment gateway before crediting wallet or marking paid.
 */
export async function verifyGatewayTransaction(opts: {
  gateway: string;
  searchParams: URLSearchParams;
  expectedAmount: number;
}): Promise<{ verified: boolean; externalTransactionId?: string; paidAmount?: number; reason?: string }> {
  const settings = await getSettingsMap();
  const gw = opts.gateway.toLowerCase();
  const sp = opts.searchParams;

  try {
    // 1. PAYSTACK
    if (gw === "paystack") {
      const secretKey = settings.paystack_secretkey || process.env.PAYSTACK_SECRET_KEY;
      const reference = sp.get("reference") || sp.get("trxref") || "";
      if (!secretKey || !reference) return { verified: false, reason: "Missing Paystack reference or secret key." };
      const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${secretKey}` },
        cache: "no-store",
      });
      const json = (await res.json()) as {
        status?: boolean;
        data?: { status?: string; amount?: number; reference?: string };
        message?: string;
      };
      if (!json.status || json.data?.status !== "success") {
        return { verified: false, reason: json.message || "Paystack transaction was not successful." };
      }
      const paidMajor = Math.round(Number(json.data.amount || 0)) / 100;
      if (opts.expectedAmount > 0 && paidMajor + 0.01 < opts.expectedAmount) {
        return { verified: false, reason: "Verified Paystack amount is less than expected." };
      }
      return {
        verified: true,
        externalTransactionId: json.data.reference || reference,
        paidAmount: paidMajor || opts.expectedAmount,
      };
    }

    // 2. FLUTTERWAVE
    if (gw === "flutterwave") {
      const secretKey = settings.flutterwave_secretkey || process.env.FLUTTERWAVE_SECRET_KEY;
      const statusParam = String(sp.get("status") || "").toLowerCase();
      if (statusParam === "cancelled" || statusParam === "failed") {
        return { verified: false, reason: "Flutterwave payment was cancelled or failed." };
      }
      const txId = sp.get("transaction_id") || "";
      const txRef = sp.get("tx_ref") || "";
      if (!secretKey || (!txId && !txRef)) {
        return { verified: false, reason: "Missing Flutterwave transaction identifier or secret key." };
      }
      const verifyUrl = txId
        ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(txId)}/verify`
        : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`;
      const res = await fetch(verifyUrl, {
        headers: { Authorization: `Bearer ${secretKey}` },
        cache: "no-store",
      });
      const json = (await res.json()) as {
        status?: string;
        data?: { id?: number; tx_ref?: string; status?: string; amount?: number; charged_amount?: number };
        message?: string;
      };
      if (json.status !== "success" || json.data?.status !== "successful") {
        return { verified: false, reason: json.message || "Flutterwave payment could not be verified." };
      }
      const paid = Number(json.data.charged_amount ?? json.data.amount ?? 0);
      if (opts.expectedAmount > 0 && paid + 0.01 < opts.expectedAmount) {
        return { verified: false, reason: "Verified Flutterwave amount is less than expected." };
      }
      return {
        verified: true,
        externalTransactionId: String(json.data.id || json.data.tx_ref || txId || txRef),
        paidAmount: paid || opts.expectedAmount,
      };
    }

    // 3. STRIPE
    if (gw === "stripe") {
      const secretKey = settings.stripe_secretkey || process.env.STRIPE_SECRET_KEY;
      const sessionId = sp.get("session_id") || "";
      if (!secretKey || !sessionId) return { verified: false, reason: "Missing Stripe session or secret key." };
      const stripe = new Stripe(secretKey);
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.payment_status !== "paid") {
        return { verified: false, reason: `Stripe payment status is ${session.payment_status}.` };
      }
      const paidMajor = Math.round(Number(session.amount_total || 0)) / 100;
      if (opts.expectedAmount > 0 && paidMajor + 0.01 < opts.expectedAmount) {
        return { verified: false, reason: "Verified Stripe amount is less than expected." };
      }
      return {
        verified: true,
        externalTransactionId: String(session.payment_intent || session.id),
        paidAmount: paidMajor || opts.expectedAmount,
      };
    }

    // 4. PAYPAL
    if (gw === "paypal") {
      const clientId = settings.paypal_clientid;
      const secret = settings.paypal_secretkey;
      const orderId = sp.get("token") || "";
      if (!clientId || !secret || !orderId) {
        return { verified: false, reason: "Missing PayPal token or credentials." };
      }
      const ppBase = process.env.APP_MODE === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
      const auth = Buffer.from(`${clientId}:${secret}`).toString("base64");
      const tokRes = await fetch(`${ppBase}/v1/oauth2/token`, {
        method: "POST",
        headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: "grant_type=client_credentials",
      });
      const tokJson = (await tokRes.json()) as { access_token?: string };
      if (!tokJson.access_token) return { verified: false, reason: "PayPal OAuth failed during verification." };

      const capRes = await fetch(`${ppBase}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokJson.access_token}`, "Content-Type": "application/json" },
      });
      const capJson = (await capRes.json()) as {
        id?: string;
        status?: string;
        purchase_units?: Array<{ payments?: { captures?: Array<{ id?: string; status?: string; amount?: { value?: string } }> } }>;
      };
      let status = capJson.status;
      let txRef = capJson.purchase_units?.[0]?.payments?.captures?.[0]?.id || orderId;
      if (status !== "COMPLETED") {
        const checkRes = await fetch(`${ppBase}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
          headers: { Authorization: `Bearer ${tokJson.access_token}` },
        });
        const checkJson = (await checkRes.json()) as { status?: string; id?: string };
        status = checkJson.status;
        if (checkJson.id) txRef = checkJson.id;
      }
      if (status !== "COMPLETED") {
        return { verified: false, reason: `PayPal order status is ${status || "unpaid"}.` };
      }
      return { verified: true, externalTransactionId: txRef, paidAmount: opts.expectedAmount };
    }

    // 5. RAZORPAY
    if (gw === "razor" || gw === "razorpay") {
      const keyId = settings.razorpay_publickey;
      const keySecret = settings.razorpay_secretkey;
      const paymentId = sp.get("razorpay_payment_id") || "";
      const orderId = sp.get("razorpay_order_id") || "";
      const rzpSig = sp.get("razorpay_signature") || "";
      if (!keyId || !keySecret || !paymentId || !orderId || !rzpSig) {
        return { verified: false, reason: "Missing Razorpay payment signature or credentials." };
      }
      const expectedSig = crypto
        .createHmac("sha256", keySecret)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");
      const a = Buffer.from(expectedSig, "utf8");
      const b = Buffer.from(rzpSig, "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return { verified: false, reason: "Razorpay signature verification failed." };
      }
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: `Basic ${auth}` },
        cache: "no-store",
      });
      const payJson = (await payRes.json()) as { status?: string; amount?: number };
      if (!["captured", "authorized"].includes(String(payJson.status || ""))) {
        return { verified: false, reason: `Razorpay payment status is ${payJson.status || "invalid"}.` };
      }
      return {
        verified: true,
        externalTransactionId: paymentId,
        paidAmount: payJson.amount ? Number(payJson.amount) / 100 : opts.expectedAmount,
      };
    }

    // 6. MIDTRANS
    if (gw === "midtrans") {
      const serverKey = settings.midtrans_server_key || settings.midtrans_clientid;
      const orderId = sp.get("order_id") || "";
      if (!serverKey || !orderId) return { verified: false, reason: "Missing Midtrans order_id or server key." };
      const apiBase = process.env.APP_MODE === "live" ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com";
      const res = await fetch(`${apiBase}/v2/${encodeURIComponent(orderId)}/status`, {
        headers: { Authorization: `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}` },
        cache: "no-store",
      });
      const json = (await res.json()) as { transaction_status?: string; gross_amount?: string; transaction_id?: string };
      if (!["capture", "settlement"].includes(String(json.transaction_status || ""))) {
        return { verified: false, reason: `Midtrans status is ${json.transaction_status || "unpaid"}.` };
      }
      return {
        verified: true,
        externalTransactionId: json.transaction_id || orderId,
        paidAmount: Number(json.gross_amount || opts.expectedAmount),
      };
    }

    // 7. CINETPAY
    if (gw === "cinet") {
      const apiKey = settings.cinet_apikey;
      const siteId = settings.cinet_siteid;
      const txId = sp.get("transaction_id") || sp.get("cpm_trans_id") || "";
      if (!apiKey || !siteId || !txId) return { verified: false, reason: "Missing CinetPay transaction ID." };
      const res = await fetch("https://api-checkout.cinetpay.com/v2/payment/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apikey: apiKey, site_id: siteId, transaction_id: txId }),
      });
      const json = (await res.json()) as { data?: { status?: string; amount?: string } };
      if (json.data?.status !== "ACCEPTED") {
        return { verified: false, reason: `CinetPay status is ${json.data?.status || "unpaid"}.` };
      }
      return {
        verified: true,
        externalTransactionId: txId,
        paidAmount: Number(json.data.amount || opts.expectedAmount),
      };
    }

    // 8. PHONEPE
    if (gw === "phonepay" || gw === "phonepe") {
      const merchantId = settings.phonepay_merchant_id;
      const saltKey = settings.phonepay_salt_key;
      const saltIndex = settings.phonepay_salt_index || "1";
      const txId = sp.get("transactionId") || sp.get("merchantTransactionId") || "";
      if (!merchantId || !saltKey || !txId) return { verified: false, reason: "Missing PhonePe transaction reference." };
      const checksum = crypto.createHash("sha256").update(`/pg/v1/status/${merchantId}/${txId}${saltKey}`).digest("hex") + `###${saltIndex}`;
      const base = process.env.APP_MODE === "live"
        ? "https://api.phonepe.com/apis/hermes"
        : "https://api-preprod.phonepe.com/apis/pg-sandbox";
      const res = await fetch(`${base}/pg/v1/status/${merchantId}/${encodeURIComponent(txId)}`, {
        headers: { "X-VERIFY": checksum, "X-MERCHANT-ID": merchantId },
      });
      const json = (await res.json()) as { code?: string };
      if (json.code !== "PAYMENT_SUCCESS") {
        return { verified: false, reason: `PhonePe verification status is ${json.code || "failed"}.` };
      }
      return { verified: true, externalTransactionId: txId, paidAmount: opts.expectedAmount };
    }

    return { verified: false, reason: `Live verification not available for gateway: ${opts.gateway}` };
  } catch (err) {
    console.error(`[Verify Gateway ${gw}]`, err);
    return { verified: false, reason: "Gateway verification request failed." };
  }
}

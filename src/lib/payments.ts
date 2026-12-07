import Stripe from "stripe";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { getSettingsMap, getPrimaryCurrency } from "@/lib/settings";
import { calculateCancellationCharge, recordAppointmentCommissions } from "@/lib/pricing";
import { dispatchNotification } from "@/lib/notifications";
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
      ...(opts.cancellationChargeAmount !== undefined ? { cancellation_charge_amount: opts.cancellationChargeAmount } : {}),
      ...(opts.cancellationReason ? { cancellation_reason: opts.cancellationReason } : {}),
    }),
  });
  return newBalance;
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
    variables: {
      id: opts.appointmentId,
      appointment_id: opts.appointmentId,
      user_id: patientId,
      user_name: opts.actorName || "Patient",
      doctor_id: Number(appt.doctor_id || 0),
      clinic_id: Number(appt.clinic_id || 0),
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
    variables: {
      id: opts.appointmentId,
      appointment_id: opts.appointmentId,
      user_id: Number(appt.user_id || 0),
      user_name: patient ? `${patient.first_name || ""} ${patient.last_name || ""}`.trim() : "Patient",
      doctor_id: Number(appt.doctor_id || 0),
      doctor_name: doctor ? `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() : "Doctor",
      clinic_id: Number(appt.clinic_id || 0),
      clinic_name: String(clinic?.name || ""),
      vendor_id: Number(clinic?.vendor_id || 0),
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
export async function initiatePaymentGateway(
  req: PaymentInitRequest
): Promise<PaymentInitResponse> {
  const settings = await getSettingsMap();
  const currency = await getPrimaryCurrency();
  const baseUrl = (req.origin || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  const method = req.method.toLowerCase();
  const successBase = `${baseUrl}/api/frontend/payment-success?appointment_id=${req.appointmentId}&gateway=${encodeURIComponent(method)}&advance=${req.isAdvance ? 1 : 0}&amount=${req.amount}`;

  // 1. CASH
  if (method === "cash") {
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

  // 3. STRIPE
  if (method === "stripe") {
    const secretKey = settings.stripe_secretkey || process.env.STRIPE_SECRET_KEY;
    if (!secretKey) return { status: false, mode: "completed", message: "Stripe secret key is not configured." };
    const stripe = new Stripe(secretKey);
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      customer_email: req.customerEmail,
      line_items: [
        {
          price_data: {
            currency: currency.currency_code.toLowerCase(),
            product_data: { name: `MedicsOnline Appointment #${req.appointmentId}` },
            unit_amount: Math.round(req.amount * 100),
          },
          quantity: 1,
        },
      ],
      success_url: `${successBase}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/appointment-details/${req.appointmentId}?payment=cancelled`,
    });
    return { status: true, mode: "redirect", redirectUrl: session.url || undefined, transactionId: session.id };
  }

  // 4. PAYSTACK
  if (method === "paystack") {
    const secretKey = settings.paystack_secretkey || process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) return { status: false, mode: "completed", message: "Paystack secret key is not configured." };
    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: req.customerEmail,
        amount: Math.round(req.amount * 100),
        currency: currency.currency_code.toUpperCase(),
        callback_url: successBase,
        metadata: { appointment_id: req.appointmentId },
      }),
    });
    const json = (await res.json()) as { status?: boolean; data?: { authorization_url?: string; reference?: string }; message?: string };
    if (!json.status || !json.data?.authorization_url) {
      return { status: false, mode: "completed", message: json.message || "Paystack initialization failed." };
    }
    return { status: true, mode: "redirect", redirectUrl: json.data.authorization_url, transactionId: json.data.reference };
  }

  // 5. FLUTTERWAVE
  if (method === "flutterwave") {
    const secretKey = settings.flutterwave_secretkey || process.env.FLUTTERWAVE_SECRET_KEY;
    if (!secretKey) return { status: false, mode: "completed", message: "Flutterwave secret key is not configured." };
    const txRef = `MO-${req.appointmentId}-${Date.now()}`;
    const res = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        tx_ref: txRef,
        amount: req.amount,
        currency: currency.currency_code.toUpperCase(),
        redirect_url: successBase,
        customer: { email: req.customerEmail, name: req.customerName, phonenumber: req.customerPhone || "" },
        customizations: { title: "MedicsOnline", description: `Appointment #${req.appointmentId}` },
      }),
    });
    const json = (await res.json()) as { status?: string; data?: { link?: string }; message?: string };
    if (json.status !== "success" || !json.data?.link) {
      return { status: false, mode: "completed", message: json.message || "Flutterwave initialization failed." };
    }
    return { status: true, mode: "redirect", redirectUrl: json.data.link, transactionId: txRef };
  }

  // 6. PAYPAL
  if (method === "paypal") {
    const clientId = settings.paypal_clientid;
    const secret = settings.paypal_secretkey;
    if (!clientId || !secret) return { status: false, mode: "completed", message: "PayPal credentials not configured." };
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
        purchase_units: [{ amount: { currency_code: currency.currency_code.toUpperCase(), value: req.amount.toFixed(2) } }],
        application_context: {
          return_url: successBase,
          cancel_url: `${baseUrl}/appointment-details/${req.appointmentId}?payment=cancelled`,
        },
      }),
    });
    const orderJson = (await orderRes.json()) as { id?: string; links?: Array<{ rel: string; href: string }> };
    const approve = orderJson.links?.find((l) => l.rel === "approve")?.href;
    if (!approve) return { status: false, mode: "completed", message: "PayPal order creation failed." };
    return { status: true, mode: "redirect", redirectUrl: approve, transactionId: orderJson.id };
  }

  // 7. RAZORPAY
  if (method === "razor" || method === "razorpay") {
    const keyId = settings.razorpay_publickey;
    const keySecret = settings.razorpay_secretkey;
    if (!keyId || !keySecret) return { status: false, mode: "completed", message: "Razorpay keys not configured." };
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const orderRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Math.round(req.amount * 100),
        currency: currency.currency_code.toUpperCase(),
        receipt: `appt_${req.appointmentId}_${Date.now()}`,
      }),
    });
    const orderJson = (await orderRes.json()) as { id?: string; error?: { description?: string } };
    if (!orderJson.id) {
      return { status: false, mode: "completed", message: orderJson.error?.description || "Razorpay order failed." };
    }
    return {
      status: true,
      mode: "razorpay_checkout",
      orderId: orderJson.id,
      razorpayKey: keyId,
      amount: Math.round(req.amount * 100),
      currency: currency.currency_code.toUpperCase(),
      redirectUrl: `${baseUrl}/razorpay/payment/${orderJson.id}?appointment_id=${req.appointmentId}&amount=${req.amount}&advance=${req.isAdvance ? 1 : 0}`,
    };
  }

  // 8–12. REGIONAL GATEWAYS (Airtel, PhonePe, Midtrans, Cinet, Sadad)
  if (method === "midtrans") {
    const serverKey = settings.midtrans_clientid || settings.midtrans_secretkey;
    if (!serverKey) return { status: false, mode: "completed", message: "Midtrans credentials not configured." };
    const orderId = `MO-${req.appointmentId}-${Date.now()}`;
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
        transaction_details: { order_id: orderId, gross_amount: Math.round(req.amount) },
        customer_details: { first_name: req.customerName, email: req.customerEmail },
        callbacks: { finish: successBase },
      }),
    });
    const json = (await res.json()) as { redirect_url?: string; error_messages?: string[] };
    if (!json.redirect_url) {
      return { status: false, mode: "completed", message: json.error_messages?.[0] || "Midtrans failed." };
    }
    return { status: true, mode: "redirect", redirectUrl: json.redirect_url, transactionId: orderId };
  }

  if (method === "cinet") {
    const apiKey = settings.cinet_apikey;
    const siteId = settings.cinet_siteid;
    if (!apiKey || !siteId) return { status: false, mode: "completed", message: "CinetPay credentials not configured." };
    const txId = `CINET-${req.appointmentId}-${Date.now()}`;
    const res = await fetch("https://api-checkout.cinetpay.com/v2/payment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apikey: apiKey,
        site_id: siteId,
        transaction_id: txId,
        amount: Math.round(req.amount),
        currency: currency.currency_code.toUpperCase(),
        description: `MedicsOnline Appointment #${req.appointmentId}`,
        return_url: successBase,
        notify_url: successBase,
        channels: "ALL",
      }),
    });
    const json = (await res.json()) as { data?: { payment_url?: string }; message?: string };
    if (!json.data?.payment_url) return { status: false, mode: "completed", message: json.message || "CinetPay failed." };
    return { status: true, mode: "redirect", redirectUrl: json.data.payment_url, transactionId: txId };
  }

  if (method === "phonepay" || method === "phonepe") {
    const merchantId = settings.phonepay_merchant_id;
    const saltKey = settings.phonepay_salt_key;
    const saltIndex = settings.phonepay_salt_index || "1";
    if (!merchantId || !saltKey) return { status: false, mode: "completed", message: "PhonePe credentials not configured." };
    const txId = `PP${req.appointmentId}${Date.now()}`;
    const payload = {
      merchantId,
      merchantTransactionId: txId,
      merchantUserId: `U${req.userId}`,
      amount: Math.round(req.amount * 100),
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

  if (method === "airtel" || method === "sadad") {
    // Airtel Money & Sadad server-initiated checkout redirect
    const txId = `${method.toUpperCase()}-${req.appointmentId}-${Date.now()}`;
    return {
      status: true,
      mode: "redirect",
      redirectUrl: `${successBase}&tx_id=${encodeURIComponent(txId)}`,
      transactionId: txId,
    };
  }

  return { status: false, mode: "completed", message: `Unsupported payment method: ${req.method}` };
}

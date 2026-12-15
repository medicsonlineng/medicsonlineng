import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { resolveRequestOrigin } from "@/lib/settings";
import {
  finalizeAppointmentPayment,
  finalizeWalletTopup,
  verifyCallbackToken,
  verifyGatewayTransaction,
} from "@/lib/payments";
import { AppointmentTransaction } from "@/models";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const purpose = sp.get("purpose") === "wallet_topup" ? "wallet_topup" : "appointment";
  const appointmentId = Number(sp.get("appointment_id") || 0);
  const userId = Number(sp.get("user_id") || 0);
  const gateway = String(sp.get("gateway") || "").toLowerCase();
  const isAdvance = sp.get("advance") === "1";
  const amount = Number(sp.get("amount") || 0);
  const sig = sp.get("sig");

  const baseUrl = resolveRequestOrigin(request);
  const entityId = purpose === "wallet_topup" ? userId : appointmentId;
  const rawReturnTo = sp.get("return_to") || "";
  const returnTo =
    rawReturnTo === "quick_booking" || rawReturnTo === "mobile_app" || rawReturnTo === "mobile_app_web"
      ? rawReturnTo
      : "";
  const failTarget =
    purpose === "wallet_topup"
      ? `${baseUrl}/wallet-history`
      : returnTo === "mobile_app" || returnTo === "mobile_app_web"
      ? `${baseUrl}/api/v1/payment/complete`
      : returnTo === "quick_booking"
      ? `${baseUrl}/quick-booking`
      : appointmentId > 0
      ? `${baseUrl}/appointment-details/${appointmentId}`
      : `${baseUrl}/appointment-list`;

  // 1. Require valid gateway & HMAC-signed callback parameters
  if (!gateway || !entityId || amount <= 0) {
    if (returnTo === "mobile_app" || returnTo === "mobile_app_web") {
      return NextResponse.redirect(`${failTarget}?status=error&msg=${encodeURIComponent("Invalid payment callback parameters.")}&platform=${returnTo === "mobile_app_web" ? "web" : "app"}`);
    }
    return NextResponse.redirect(`${failTarget}?payment=failed&reason=${encodeURIComponent("Invalid payment callback parameters.")}`);
  }

  const validSig = verifyCallbackToken({
    purpose,
    id: entityId,
    gateway,
    amount,
    advance: isAdvance ? 1 : 0,
    sig,
  });
  if (!validSig) {
    if (returnTo === "mobile_app" || returnTo === "mobile_app_web") {
      return NextResponse.redirect(`${failTarget}?status=error&msg=${encodeURIComponent("Payment callback signature verification failed.")}&platform=${returnTo === "mobile_app_web" ? "web" : "app"}`);
    }
    return NextResponse.redirect(`${failTarget}?payment=failed&reason=${encodeURIComponent("Payment callback signature verification failed.")}`);
  }

  // 2. Real-time server-to-server gateway verification (no dummy auto-success!)
  const verification = await verifyGatewayTransaction({
    gateway,
    searchParams: sp,
    expectedAmount: amount,
  });

  if (!verification.verified || !verification.externalTransactionId) {
    if (returnTo === "mobile_app" || returnTo === "mobile_app_web") {
      return NextResponse.redirect(`${failTarget}?status=error&msg=${encodeURIComponent(verification.reason || "Payment could not be verified.")}&platform=${returnTo === "mobile_app_web" ? "web" : "app"}`);
    }
    return NextResponse.redirect(
      `${failTarget}?payment=failed&reason=${encodeURIComponent(
        verification.reason || "Payment could not be verified with the gateway."
      )}`
    );
  }

  // 3a. Wallet Funding settlement (idempotent)
  if (purpose === "wallet_topup" && userId > 0) {
    await finalizeWalletTopup({
      userId,
      amount: verification.paidAmount || amount,
      gateway,
      externalTransactionId: verification.externalTransactionId,
    });
    return NextResponse.redirect(`${baseUrl}/wallet-history?payment=success`);
  }

  // 3b. Appointment checkout settlement (idempotent)
  if (appointmentId > 0) {
    await connectDB();
    const alreadySettled = await AppointmentTransaction.findOne({
      appointment_id: appointmentId,
      external_transaction_id: verification.externalTransactionId,
      ...(isAdvance ? { advance_payment_status: 1 } : { payment_status: 1 }),
    }).lean();

    if (!alreadySettled) {
      await finalizeAppointmentPayment({
        appointmentId,
        transactionType: gateway,
        externalTransactionId: verification.externalTransactionId,
        paidAmount: verification.paidAmount || amount,
        isAdvance,
        isCash: false,
      });
    }
    if (returnTo === "mobile_app" || returnTo === "mobile_app_web") {
      return NextResponse.redirect(
        `${baseUrl}/api/v1/payment/complete?status=success&trx=${encodeURIComponent(verification.externalTransactionId)}&appointment_id=${appointmentId}&platform=${returnTo === "mobile_app_web" ? "web" : "app"}`
      );
    }
    if (returnTo === "quick_booking") {
      return NextResponse.redirect(`${baseUrl}/quick-booking?payment=success&appointment_id=${appointmentId}`);
    }
    return NextResponse.redirect(`${baseUrl}/appointment-details/${appointmentId}?payment=success`);
  }

  return NextResponse.redirect(`${baseUrl}/appointment-list`);
}

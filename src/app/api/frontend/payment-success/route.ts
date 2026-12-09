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
  const returnTo = sp.get("return_to") === "quick_booking" ? "quick_booking" : "";
  const failTarget =
    purpose === "wallet_topup"
      ? `${baseUrl}/wallet-history`
      : returnTo === "quick_booking"
      ? `${baseUrl}/quick-booking`
      : appointmentId > 0
      ? `${baseUrl}/appointment-details/${appointmentId}`
      : `${baseUrl}/appointment-list`;

  // 1. Require valid gateway & HMAC-signed callback parameters
  if (!gateway || !entityId || amount <= 0) {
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
    return NextResponse.redirect(`${failTarget}?payment=failed&reason=${encodeURIComponent("Payment callback signature verification failed.")}`);
  }

  // 2. Real-time server-to-server gateway verification (no dummy auto-success!)
  const verification = await verifyGatewayTransaction({
    gateway,
    searchParams: sp,
    expectedAmount: amount,
  });

  if (!verification.verified || !verification.externalTransactionId) {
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
    if (returnTo === "quick_booking") {
      return NextResponse.redirect(`${baseUrl}/quick-booking?payment=success&appointment_id=${appointmentId}`);
    }
    return NextResponse.redirect(`${baseUrl}/appointment-details/${appointmentId}?payment=success`);
  }

  return NextResponse.redirect(`${baseUrl}/appointment-list`);
}

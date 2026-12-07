import { NextRequest, NextResponse } from "next/server";
import { finalizeAppointmentPayment } from "@/lib/payments";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const appointmentId = Number(sp.get("appointment_id") || 0);
  const gateway = String(sp.get("gateway") || "online");
  const isAdvance = sp.get("advance") === "1";
  const amount = Number(sp.get("amount") || 0);
  const txId =
    sp.get("session_id") ||
    sp.get("reference") ||
    sp.get("transaction_id") ||
    sp.get("token") ||
    sp.get("razorpay_payment_id") ||
    sp.get("tx_id") ||
    `${gateway.toUpperCase()}-${Date.now()}`;

  const baseUrl = (request.nextUrl.origin || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");

  if (appointmentId > 0) {
    await finalizeAppointmentPayment({
      appointmentId,
      transactionType: gateway,
      externalTransactionId: txId,
      paidAmount: amount,
      isAdvance,
      isCash: false,
    });
    return NextResponse.redirect(`${baseUrl}/appointment-details/${appointmentId}?payment=success`);
  }
  return NextResponse.redirect(`${baseUrl}/appointment-list`);
}

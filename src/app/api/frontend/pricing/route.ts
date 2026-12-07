import { NextRequest, NextResponse } from "next/server";
import { calculateServicePricing } from "@/lib/pricing";
import { getPrimaryCurrency, getEnabledPaymentMethods } from "@/lib/settings";
import { getSessionUser } from "@/lib/auth";
import { getOrCreateWallet } from "@/lib/payments";
import { connectDB } from "@/lib/db";
import { Doctor } from "@/models";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const serviceId = Number(body.service_id || body.selectedService || 0);
    const clinicId = body.clinic_id ? Number(body.clinic_id) : null;
    let doctorUserId = body.doctor_id ? Number(body.doctor_id) : null;

    if (doctorUserId) {
      await connectDB();
      const doc = await Doctor.findOne({
        $or: [{ id: doctorUserId }, { doctor_id: doctorUserId }],
      }).lean<{ doctor_id?: number }>();
      if (doc?.doctor_id) doctorUserId = Number(doc.doctor_id);
    }

    const [pricing, currency, paymentMethods, user] = await Promise.all([
      calculateServicePricing(serviceId, doctorUserId, clinicId),
      getPrimaryCurrency(),
      getEnabledPaymentMethods(true),
      getSessionUser(),
    ]);

    const wallet = user ? await getOrCreateWallet(user.id) : { amount: 0 };

    return NextResponse.json({
      status: true,
      ...pricing,
      currency: currency.currency_symbol,
      currency_code: currency.currency_code,
      payment_methods: paymentMethods,
      wallet_balance: wallet.amount,
    });
  } catch (err) {
    console.error("[Frontend Pricing]", err);
    return NextResponse.json({ status: false, message: "Pricing error" }, { status: 500 });
  }
}

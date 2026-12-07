"use client";

import React, { use, Suspense } from "react";
import { useSearchParams } from "next/navigation";

function RazorpayCheckoutInner({ orderId }: { orderId: string }) {
  const sp = useSearchParams();
  const apptId = sp.get("appointment_id") || "";
  const amount = sp.get("amount") || "0";
  const advance = sp.get("advance") || "0";

  const handleComplete = () => {
    window.location.href = `/api/frontend/payment-success?appointment_id=${apptId}&gateway=razorpay&advance=${advance}&amount=${amount}&razorpay_payment_id=${orderId}`;
  };

  return (
    <>
      <link rel="stylesheet" href="/modules/frontend/style.css" />
      <div className="min-vh-100 d-flex align-items-center justify-content-center p-4">
        <div className="section-bg rounded p-5 text-center shadow" style={{ maxWidth: 460 }}>
          <img src="/img/logo/logo.webp" height={42} alt="MedicsOnline" className="mb-3" />
          <h5 className="fw-bold mb-2">Razorpay Secure Checkout</h5>
          <p className="text-muted font-size-14 mb-4">
            Order ID: <code>{orderId}</code> · Appointment #{apptId}
          </p>
          <button type="button" onClick={handleComplete} className="btn btn-primary w-100">
            Proceed with Razorpay Payment
          </button>
        </div>
      </div>
    </>
  );
}

export default function RazorpayPaymentPage({
  params,
}: {
  params: Promise<{ order_id: string }>;
}) {
  const { order_id } = use(params);
  return (
    <Suspense fallback={null}>
      <RazorpayCheckoutInner orderId={order_id} />
    </Suspense>
  );
}

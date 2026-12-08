"use client";

import React, { use, useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function RazorpayCheckoutInner({ orderId }: { orderId: string }) {
  const sp = useSearchParams();
  const purpose = sp.get("purpose") === "wallet_topup" ? "wallet_topup" : "appointment";
  const apptId = sp.get("appointment_id") || "";
  const userId = sp.get("user_id") || "";
  const amount = sp.get("amount") || "0";
  const advance = sp.get("advance") || "0";
  const currency = sp.get("currency") || "NGN";
  const key = sp.get("key") || "";
  const customerName = sp.get("name") || "MedicsOnline Patient";
  const customerEmail = sp.get("email") || "";
  const sig = sp.get("sig") || "";

  const [sdkReady, setSdkReady] = useState(false);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (window.Razorpay) {
      setSdkReady(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => setSdkReady(true);
    script.onerror = () => toast.error("Failed to load Razorpay Checkout SDK.");
    document.body.appendChild(script);
  }, []);

  const cancelHref =
    purpose === "wallet_topup"
      ? "/wallet-history?payment=cancelled"
      : apptId
      ? `/appointment-details/${apptId}?payment=cancelled`
      : "/appointment-list";

  const openRazorpay = () => {
    if (!window.Razorpay || !key || !sig) {
      toast.error("Razorpay checkout configuration incomplete.");
      return;
    }
    setOpening(true);
    const rzp = new window.Razorpay({
      key,
      order_id: orderId,
      amount: Math.round(Number(amount || 0) * 100),
      currency,
      name: "MedicsOnline",
      description: purpose === "wallet_topup" ? "Wallet Top-Up" : `Appointment #${apptId}`,
      prefill: { name: customerName, email: customerEmail },
      handler: (response: {
        razorpay_payment_id: string;
        razorpay_order_id: string;
        razorpay_signature: string;
      }) => {
        const qs = new URLSearchParams({
          purpose,
          ...(purpose === "wallet_topup" ? { user_id: userId } : { appointment_id: apptId }),
          gateway: "razor",
          advance,
          amount: Number(amount).toFixed(2),
          sig,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_order_id: response.razorpay_order_id,
          razorpay_signature: response.razorpay_signature,
        });
        window.location.href = `/api/frontend/payment-success?${qs.toString()}`;
      },
      modal: {
        ondismiss: () => setOpening(false),
      },
    });
    rzp.open();
  };

  return (
    <>
      <link rel="stylesheet" href="/modules/frontend/style.css" />
      <div className="min-vh-100 d-flex align-items-center justify-content-center p-4">
        <div className="section-bg rounded p-5 text-center shadow" style={{ maxWidth: 460 }}>
          <img src="/img/logo/logo.webp" height={42} alt="MedicsOnline" className="mb-3" />
          <h5 className="fw-bold mb-2">Razorpay Secure Checkout</h5>
          <p className="text-muted font-size-14 mb-4">
            Order ID: <code>{orderId}</code> ·{" "}
            {purpose === "wallet_topup" ? "Wallet Funding" : `Appointment #${apptId}`} ({currency} {Number(amount).toFixed(2)})
          </p>
          <div className="d-flex flex-column gap-2">
            <button
              type="button"
              onClick={openRazorpay}
              disabled={!sdkReady || opening || !key}
              className="btn btn-primary w-100"
            >
              {opening ? "Waiting for Razorpay..." : sdkReady ? "Launch Razorpay Checkout" : "Loading Razorpay SDK..."}
            </button>
            <Link href={cancelHref} className="btn btn-light w-100">
              Cancel Payment
            </Link>
          </div>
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

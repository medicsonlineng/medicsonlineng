"use client";

import { useEffect } from "react";
import Script from "next/script";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export default function RazorpayCheckoutClient(props: {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
  customerName: string;
  customerEmail: string;
  siteName: string;
  logo: string;
  themeColor: string;
}) {
  const openCheckout = () => {
    if (!window.Razorpay) return;
    const rzp = new window.Razorpay({
      key: props.keyId,
      amount: props.amount,
      currency: props.currency,
      name: props.siteName,
      image: props.logo,
      order_id: props.orderId,
      prefill: {
        name: props.customerName,
        email: props.customerEmail,
      },
      theme: { color: props.themeColor },
      handler: (response: {
        razorpay_payment_id: string;
        razorpay_order_id: string;
        razorpay_signature: string;
      }) => {
        const sep = props.successUrl.includes("?") ? "&" : "?";
        window.location.href = `${props.successUrl}${sep}razorpay_payment_id=${encodeURIComponent(
          response.razorpay_payment_id
        )}&razorpay_order_id=${encodeURIComponent(
          response.razorpay_order_id
        )}&razorpay_signature=${encodeURIComponent(response.razorpay_signature)}`;
      },
      modal: {
        ondismiss: () => {
          window.location.href = props.cancelUrl;
        },
      },
    });
    rzp.open();
  };

  useEffect(() => {
    if (window.Razorpay) openCheckout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "14px" }}>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" onLoad={openCheckout} />
      <p>Launching Razorpay Checkout...</p>
      <button type="button" onClick={openCheckout} style={{ padding: "10px 24px", borderRadius: "6px", background: props.themeColor, color: "#fff", border: "none", cursor: "pointer" }}>
        Pay Now
      </button>
    </div>
  );
}

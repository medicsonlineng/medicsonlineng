export interface PaymentGatewaySpec {
  id: string;
  toggleKey: string;
  label: string;
  description: string;
  icon: string;
  isDigital: boolean;
  requiredSettingKeys: string[];
  requiredEnvKeys?: string[];
}

export const PAYMENT_GATEWAY_SPECS: PaymentGatewaySpec[] = [
  {
    id: "cash",
    toggleKey: "cash",
    label: "Cash / Pay at Clinic",
    description: "Pay in person at hospital reception desk",
    icon: "/dummy-images/payment_icons/cash.svg",
    isDigital: false,
    requiredSettingKeys: [],
  },
  {
    id: "Wallet",
    toggleKey: "wallet",
    label: "Patient Wallet",
    description: "Instant payment from your MedicsOnline wallet balance",
    icon: "/dummy-images/payment_icons/wallet.svg",
    isDigital: false,
    requiredSettingKeys: [],
  },
  {
    id: "Paystack",
    toggleKey: "paystack_payment_method",
    label: "Paystack",
    description: "Card, Bank Transfer, USSD & NQR",
    icon: "/dummy-images/payment_icons/paystack.svg",
    isDigital: true,
    requiredSettingKeys: ["paystack_secretkey"],
    requiredEnvKeys: ["PAYSTACK_SECRET_KEY"],
  },
  {
    id: "Flutterwave",
    toggleKey: "flutterwave_payment_method",
    label: "Flutterwave",
    description: "African cards, bank transfer & mobile money",
    icon: "/dummy-images/payment_icons/flutterwave.svg",
    isDigital: true,
    requiredSettingKeys: ["flutterwave_secretkey"],
    requiredEnvKeys: ["FLUTTERWAVE_SECRET_KEY"],
  },
  {
    id: "Stripe",
    toggleKey: "str_payment_method",
    label: "Stripe",
    description: "International debit & credit cards",
    icon: "/dummy-images/payment_icons/stripe.svg",
    isDigital: true,
    requiredSettingKeys: ["stripe_secretkey"],
    requiredEnvKeys: ["STRIPE_SECRET_KEY"],
  },
  {
    id: "PayPal",
    toggleKey: "paypal_payment_method",
    label: "PayPal",
    description: "PayPal wallet & international checkout",
    icon: "/dummy-images/payment_icons/paypal.svg",
    isDigital: true,
    requiredSettingKeys: ["paypal_clientid", "paypal_secretkey"],
  },
  {
    id: "Razor",
    toggleKey: "razor_payment_method",
    label: "Razorpay",
    description: "Razorpay Cards, UPI & NetBanking",
    icon: "/dummy-images/payment_icons/razor.svg",
    isDigital: true,
    requiredSettingKeys: ["razorpay_publickey", "razorpay_secretkey"],
  },
  {
    id: "Airtel",
    toggleKey: "airtel_payment_method",
    label: "Airtel Money",
    description: "Airtel Mobile Money checkout",
    icon: "/dummy-images/payment_icons/airtel.svg",
    isDigital: true,
    requiredSettingKeys: ["airtel_clientid", "airtel_secretkey"],
  },
  {
    id: "PhonePay",
    toggleKey: "phonepay_payment_method",
    label: "PhonePe",
    description: "PhonePe UPI & wallet checkout",
    icon: "/dummy-images/payment_icons/phonepay.svg",
    isDigital: true,
    requiredSettingKeys: ["phonepay_merchant_id", "phonepay_salt_key"],
  },
  {
    id: "Midtrans",
    toggleKey: "midtrans_payment_method",
    label: "Midtrans",
    description: "Midtrans Snap online payment",
    icon: "/dummy-images/payment_icons/midtrans.svg",
    isDigital: true,
    requiredSettingKeys: ["midtrans_server_key"],
  },
  {
    id: "Cinet",
    toggleKey: "cinet_payment_method",
    label: "CinetPay",
    description: "West & Central Africa mobile & card checkout",
    icon: "/dummy-images/payment_icons/cinet.svg",
    isDigital: true,
    requiredSettingKeys: ["cinet_apikey", "cinet_siteid"],
  },
  {
    id: "Sadad",
    toggleKey: "sadad_payment_method",
    label: "Sadad",
    description: "Sadad online payment",
    icon: "/dummy-images/payment_icons/sadad.svg",
    isDigital: true,
    requiredSettingKeys: ["sadad_id", "sadad_key"],
  },
];

export function findGatewaySpec(rawMethod: string): PaymentGatewaySpec | undefined {
  const m = String(rawMethod || "").trim().toLowerCase();
  if (m === "razorpay") return PAYMENT_GATEWAY_SPECS.find((g) => g.id === "Razor");
  if (m === "phonepe") return PAYMENT_GATEWAY_SPECS.find((g) => g.id === "PhonePay");
  return PAYMENT_GATEWAY_SPECS.find(
    (g) => g.id.toLowerCase() === m || g.toggleKey.toLowerCase() === m
  );
}

export function getGatewayIconUrl(rawMethod: string): string {
  const spec = findGatewaySpec(rawMethod);
  if (spec) return spec.icon;
  return "/dummy-images/payment_icons/wallet.svg";
}

export function getGatewayDisplayLabel(rawMethod: string): string {
  const spec = findGatewaySpec(rawMethod);
  return spec?.label || rawMethod;
}

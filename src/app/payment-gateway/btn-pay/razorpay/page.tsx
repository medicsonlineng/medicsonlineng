import { connectDB } from "@/lib/db/mongoose";
import { TemporaryData } from "@/lib/models";
import { getBasicSettings } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import RazorpayCheckoutClient from "./RazorpayCheckoutClient";

export const dynamic = "force-dynamic";

export default async function RazorpayBtnPayPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  await connectDB();
  const [temp, settings] = await Promise.all([
    token ? TemporaryData.findOne({ identifier: token }).lean() : null,
    getBasicSettings(),
  ]);

  const resp = (temp?.data as {
    response?: {
      key_id: string;
      order_id: string;
      amount: number;
      currency: string;
      success_url: string;
      cancel_url: string;
      customer_name: string;
      customer_email: string;
    };
  } | undefined)?.response;

  if (!resp?.order_id) {
    return (
      <div className="container py-5 text-center">
        <h4>Razorpay checkout session expired.</h4>
      </div>
    );
  }

  return (
    <RazorpayCheckoutClient
      keyId={resp.key_id}
      orderId={resp.order_id}
      amount={resp.amount}
      currency={resp.currency}
      successUrl={resp.success_url}
      cancelUrl={resp.cancel_url}
      customerName={resp.customer_name}
      customerEmail={resp.customer_email}
      siteName={settings.site_name}
      logo={getPublicAssetUrl(settings.site_logo, "image-assets")}
      themeColor={settings.base_color || "#637DFE"}
    />
  );
}

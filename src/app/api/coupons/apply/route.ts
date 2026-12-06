import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/mongoose";
import { apiError, apiSuccess, getAuthenticatedUser } from "@/lib/auth/helpers";
import { evaluateCouponCode, type CouponScope } from "@/lib/booking/engagement";
import { getDefaultCurrency } from "@/lib/data/site-data";

export async function POST(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) return apiError("Please log in to apply a promo code.", null, 401);

  await connectDB();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const code = String(body.code || body.coupon_code || "").trim();
  const subtotal = Number(body.subtotal || 0);
  const totalCharge = Number(body.total_charge || 0);
  const rawScope = String(body.scope || "doctor");
  const scope: CouponScope =
    rawScope === "home-service" || rawScope === "health-package" ? rawScope : "doctor";

  const [res, currency] = await Promise.all([
    evaluateCouponCode({ rawCode: code, subtotal, totalCharge, scope }),
    getDefaultCurrency(),
  ]);

  if (!res.valid) {
    return apiError(res.error || "Invalid coupon code.", null, 422);
  }

  return apiSuccess(`Promo code ${res.code} applied!`, {
    ...res,
    currency,
  });
}

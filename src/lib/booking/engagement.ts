import { Types } from "mongoose";
import { Coupon, Doctor, DoctorReview } from "@/lib/models";

export type CouponScope = "doctor" | "home-service" | "health-package";

export interface CouponEvalResult {
  valid: boolean;
  error?: string;
  couponId?: string;
  code?: string;
  title?: string;
  type?: "percent" | "fixed";
  value?: number;
  discountAmount: number;
  finalPayable: number;
}

/**
 * Validates a promo/coupon code against subtotal + scope and calculates discount cleanly.
 */
export async function evaluateCouponCode(params: {
  rawCode?: unknown;
  subtotal: number;
  totalCharge: number;
  scope: CouponScope;
}): Promise<CouponEvalResult> {
  const grossPayable = Number((params.subtotal + params.totalCharge).toFixed(2));
  const code = String(params.rawCode || "").trim().toUpperCase();
  if (!code) {
    return { valid: false, error: "Please enter a coupon code.", discountAmount: 0, finalPayable: grossPayable };
  }

  const coupon = await Coupon.findOne({ code }).lean();
  if (!coupon || !coupon.status) {
    return { valid: false, error: "Invalid or inactive coupon code.", discountAmount: 0, finalPayable: grossPayable };
  }

  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
    return { valid: false, error: "This coupon code has expired.", discountAmount: 0, finalPayable: grossPayable };
  }

  if (coupon.max_uses && coupon.max_uses > 0 && coupon.used_count >= coupon.max_uses) {
    return { valid: false, error: "This coupon has reached its maximum usage limit.", discountAmount: 0, finalPayable: grossPayable };
  }

  if (coupon.applies_to !== "all" && coupon.applies_to !== params.scope) {
    return {
      valid: false,
      error: `This coupon is only valid for ${coupon.applies_to.replace("-", " ")} bookings.`,
      discountAmount: 0,
      finalPayable: grossPayable,
    };
  }

  if (coupon.min_amount > 0 && params.subtotal < coupon.min_amount) {
    return {
      valid: false,
      error: `Minimum booking amount of ${coupon.min_amount.toFixed(2)} is required for this coupon.`,
      discountAmount: 0,
      finalPayable: grossPayable,
    };
  }

  let discount =
    coupon.type === "percent"
      ? (params.subtotal * Number(coupon.value || 0)) / 100
      : Number(coupon.value || 0);

  if (coupon.max_discount != null && coupon.max_discount > 0) {
    discount = Math.min(discount, Number(coupon.max_discount));
  }
  discount = Math.max(0, Math.min(Number(discount.toFixed(2)), grossPayable));
  const finalPayable = Number(Math.max(0, grossPayable - discount).toFixed(2));

  return {
    valid: true,
    couponId: coupon._id.toString(),
    code: coupon.code,
    title: coupon.title || coupon.code,
    type: coupon.type,
    value: coupon.value,
    discountAmount: discount,
    finalPayable,
  };
}

export async function recordCouponRedemption(code?: string | null): Promise<void> {
  const clean = String(code || "").trim().toUpperCase();
  if (!clean) return;
  await Coupon.updateOne({ code: clean }, { $inc: { used_count: 1 } }).catch(() => {});
}

/**
 * Recomputes and stores avg_rating & review_count on the Doctor document.
 */
export async function recomputeDoctorRating(doctorId: string | Types.ObjectId): Promise<{
  avgRating: number;
  reviewCount: number;
}> {
  const objId = typeof doctorId === "string" ? new Types.ObjectId(doctorId) : doctorId;
  const stats = await DoctorReview.aggregate([
    { $match: { doctor_id: objId, status: true } },
    {
      $group: {
        _id: "$doctor_id",
        avgRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  const avgRating = stats[0] ? Number(Number(stats[0].avgRating).toFixed(1)) : 0;
  const reviewCount = stats[0] ? Number(stats[0].reviewCount) : 0;

  await Doctor.updateOne(
    { _id: objId },
    { $set: { avg_rating: avgRating, review_count: reviewCount } }
  );

  return { avgRating, reviewCount };
}

export function formatUserAddressLine(addr: {
  address1?: string;
  address2?: string;
  area?: string;
  lga?: string;
  landmark?: string;
  city?: string;
  state?: string;
}): string {
  return [
    addr.address1,
    addr.address2,
    addr.area,
    addr.lga ? `${addr.lga} LGA` : "",
    addr.landmark ? `Near ${addr.landmark}` : "",
    addr.city,
    addr.state,
  ]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join(", ");
}

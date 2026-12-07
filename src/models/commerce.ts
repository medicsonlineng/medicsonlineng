import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const Product = createKiviModel(
  "Product",
  "products",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "slug": { type: String, default: null },
    "short_description": { type: String, default: null },
    "description": { type: String, default: null },
    "brand_id": { type: Number, default: null },
    "unit_id": { type: Number, default: null },
    "product_tags": { type: String, default: null },
    "min_price": { type: Number, default: null },
    "max_price": { type: Number, default: null },
    "discount_value": { type: Number, default: null },
    "discount_type": { type: String, default: null },
    "discount_start_date": { type: Number, default: null },
    "discount_end_date": { type: Number, default: null },
    "sell_target": { type: Number, default: null },
    "stock_qty": { type: Number, default: null },
    "status": { type: Number, default: null },
    "is_featured": { type: Number, default: null },
    "min_purchase_qty": { type: Number, default: null },
    "max_purchase_qty": { type: Number, default: null },
    "has_variation": { type: Number, default: null },
    "has_warranty": { type: Number, default: null },
    "total_sale_count": { type: Number, default: null },
    "standard_delivery_hours": { type: Number, default: null },
    "express_delivery_hours": { type: Number, default: null },
    "size_guide": { type: String, default: null },
    "reward_points": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductCategory = createKiviModel(
  "ProductCategory",
  "product_categories",
  {
    "id": { type: Number, default: null },
    "slug": { type: String, default: null },
    "name": { type: String, default: null },
    "parent_id": { type: Number, default: null },
    "sorting_order_level": { type: Number, default: null },
    "is_featured": { type: Number, default: null },
    "is_top": { type: Number, default: null },
    "total_sale_count": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductCategoryBrand = createKiviModel(
  "ProductCategoryBrand",
  "product_category_brands",
  {
    "id": { type: Number, default: null },
    "category_id": { type: Number, default: null },
    "brand_id": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductCategoryMapping = createKiviModel(
  "ProductCategoryMapping",
  "product_category_mappings",
  {
    "id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "category_id": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductGallery = createKiviModel(
  "ProductGallery",
  "product_galleries",
  {
    "id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "full_url": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductReview = createKiviModel(
  "ProductReview",
  "product_review",
  {
    "id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "product_variation_id": { type: Number, default: null },
    "rating": { type: Number, default: null },
    "review_msg": { type: String, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const ProductTag = createKiviModel(
  "ProductTag",
  "product_tags",
  {
    "id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "tag_id": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductTax = createKiviModel(
  "ProductTax",
  "product_tax",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductTaxMapping = createKiviModel(
  "ProductTaxMapping",
  "product_tax_mappings",
  {
    "id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "tax_id": { type: Number, default: null },
    "tax_value": { type: Number, default: null },
    "tax_type": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductVariation = createKiviModel(
  "ProductVariation",
  "product_variations",
  {
    "id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "variation_key": { type: String, default: null },
    "sku": { type: String, default: null },
    "code": { type: String, default: null },
    "price": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductVariationCombination = createKiviModel(
  "ProductVariationCombination",
  "product_variation_combinations",
  {
    "id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "product_variation_id": { type: Number, default: null },
    "variation_id": { type: Number, default: null },
    "variation_value_id": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductVariationStock = createKiviModel(
  "ProductVariationStock",
  "product_variation_stocks",
  {
    "id": { type: Number, default: null },
    "product_variation_id": { type: Number, default: null },
    "location_id": { type: Number, default: null },
    "stock_qty": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ProductVariationValue = createKiviModel(
  "ProductVariationValue",
  "product_variations_values",
  {
    "id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "variation_value_id": { type: Number, default: null },
    "image": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Variation = createKiviModel(
  "Variation",
  "variations",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "type": { type: String, default: null },
    "is_fixed": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const VariationValue = createKiviModel(
  "VariationValue",
  "variation_values",
  {
    "id": { type: Number, default: null },
    "variation_id": { type: Number, default: null },
    "value": { type: String, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Brand = createKiviModel(
  "Brand",
  "brands",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "slug": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Unit = createKiviModel(
  "Unit",
  "units",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "slug": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Tag = createKiviModel(
  "Tag",
  "tags",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const ReviewGallery = createKiviModel(
  "ReviewGallery",
  "review_galleries",
  {
    "id": { type: Number, default: null },
    "review_id": { type: Number, default: null },
    "status": { type: Number, default: null },
    "full_url": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Cart = createKiviModel(
  "Cart",
  "carts",
  {
    "id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "guest_user_id": { type: Number, default: null },
    "location_id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "product_variation_id": { type: Number, default: null },
    "qty": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Wishlist = createKiviModel(
  "Wishlist",
  "wishlist",
  {
    "id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "guest_user_id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Order = createKiviModel(
  "Order",
  "orders",
  {
    "id": { type: Number, default: null },
    "order_group_id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "guest_user_id": { type: Number, default: null },
    "location_id": { type: Number, default: null },
    "delivery_status": { type: String, default: null },
    "payment_status": { type: String, default: null },
    "applied_coupon_code": { type: String, default: null },
    "coupon_discount_amount": { type: Number, default: null },
    "admin_earning_percentage": { type: Number, default: null },
    "total_admin_earnings": { type: Number, default: null },
    "logistic_id": { type: Number, default: null },
    "logistic_name": { type: String, default: null },
    "pickup_or_delivery": { type: String, default: null },
    "pickup_hub_id": { type: Number, default: null },
    "shipping_cost": { type: Number, default: null },
    "tips_amount": { type: Number, default: null },
    "reward_points": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const OrderGroup = createKiviModel(
  "OrderGroup",
  "order_groups",
  {
    "id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "guest_user_id": { type: Number, default: null },
    "order_code": { type: Number, default: null },
    "shipping_address_id": { type: Number, default: null },
    "billing_address_id": { type: Number, default: null },
    "location_id": { type: Number, default: null },
    "phone_no": { type: String, default: null },
    "alternative_phone_no": { type: String, default: null },
    "sub_total_amount": { type: Number, default: null },
    "total_tax_amount": { type: Number, default: null },
    "total_coupon_discount_amount": { type: Number, default: null },
    "total_shipping_cost": { type: Number, default: null },
    "grand_total_amount": { type: Number, default: null },
    "payment_method": { type: String, default: null },
    "payment_status": { type: String, default: null },
    "payment_details": { type: String, default: null },
    "is_manual_payment": { type: Number, default: null },
    "manual_payment_details": { type: String, default: null },
    "pos_order_address": { type: String, default: null },
    "additional_discount_value": { type: Number, default: null },
    "additional_discount_type": { type: String, default: null },
    "total_discount_amount": { type: Number, default: null },
    "total_tips_amount": { type: Number, default: null },
    "type": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const OrderItem = createKiviModel(
  "OrderItem",
  "order_items",
  {
    "id": { type: Number, default: null },
    "order_id": { type: Number, default: null },
    "product_variation_id": { type: Number, default: null },
    "qty": { type: Number, default: null },
    "location_id": { type: Number, default: null },
    "unit_price": { type: Number, default: null },
    "total_tax": { type: Number, default: null },
    "total_price": { type: Number, default: null },
    "reward_points": { type: Number, default: null },
    "is_refunded": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const OrderUpdate = createKiviModel(
  "OrderUpdate",
  "order_updates",
  {
    "id": { type: Number, default: null },
    "order_id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "note": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Location = createKiviModel(
  "Location",
  "locations",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "banner": { type: String, default: null },
    "address_line_1": { type: String, default: null },
    "address_line_2": { type: String, default: null },
    "latitude": { type: String, default: null },
    "longitude": { type: String, default: null },
    "is_default": { type: Number, default: null },
    "status": { type: Number, default: null },
    "country": { type: Number, default: null },
    "state": { type: Number, default: null },
    "city": { type: Number, default: null },
    "pincode": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Logistic = createKiviModel(
  "Logistic",
  "logistics",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const LogisticZone = createKiviModel(
  "LogisticZone",
  "logistic_zones",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "logistic_id": { type: Number, default: null },
    "country_id": { type: Number, default: null },
    "state_id": { type: Number, default: null },
    "standard_delivery_charge": { type: Number, default: null },
    "express_delivery_charge": { type: Number, default: null },
    "standard_delivery_time": { type: String, default: null },
    "express_delivery_time": { type: String, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const LogisticZoneCity = createKiviModel(
  "LogisticZoneCity",
  "logistic_zone_city",
  {
    "id": { type: Number, default: null },
    "logistic_id": { type: Number, default: null },
    "logistic_zone_id": { type: Number, default: null },
    "city_id": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Promotion = createKiviModel(
  "Promotion",
  "promotions",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "description": { type: String, default: null },
    "start_date_time": { type: Schema.Types.Mixed, default: null },
    "end_date_time": { type: Schema.Types.Mixed, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const PromotionCoupon = createKiviModel(
  "PromotionCoupon",
  "promotions_coupon",
  {
    "id": { type: Number, default: null },
    "coupon_code": { type: String, default: null },
    "start_date_time": { type: Schema.Types.Mixed, default: null },
    "end_date_time": { type: Schema.Types.Mixed, default: null },
    "is_expired": { type: Number, default: null },
    "discount_type": { type: String, default: null },
    "discount_percentage": { type: Number, default: null },
    "discount_amount": { type: Number, default: null },
    "use_limit": { type: Number, default: null },
    "used_by": { type: Number, default: null },
    "promotion_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const UserCouponRedeem = createKiviModel(
  "UserCouponRedeem",
  "user_coupon_redeem",
  {
    "id": { type: Number, default: null },
    "coupon_code": { type: String, default: null },
    "discount": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "coupon_id": { type: Number, default: null },
    "booking_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Plan = createKiviModel(
  "Plan",
  "plan",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "type": { type: String, default: null },
    "duration": { type: Number, default: null },
    "amount": { type: Number, default: null },
    "identifier": { type: String, default: null },
    "status": { type: Number, default: null },
    "trial_period": { type: Number, default: null },
    "planlimitation": { type: String, default: null },
    "description": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const PlanLimitation = createKiviModel(
  "PlanLimitation",
  "planlimitation",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "limit": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const PlanLimitationMapping = createKiviModel(
  "PlanLimitationMapping",
  "planlimitation_mapping",
  {
    "id": { type: Number, default: null },
    "plan_id": { type: Number, default: null },
    "planlimitation_id": { type: Number, default: null },
    "limit": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Subscription = createKiviModel(
  "Subscription",
  "subscriptions",
  {
    "id": { type: Number, default: null },
    "plan_id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "start_date": { type: Schema.Types.Mixed, default: null },
    "end_date": { type: Schema.Types.Mixed, default: null },
    "status": { type: String, default: null },
    "amount": { type: Number, default: null },
    "name": { type: String, default: null },
    "identifier": { type: String, default: null },
    "type": { type: String, default: null },
    "duration": { type: Number, default: null },
    "plan_type": { type: String, default: null },
    "payment_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const SubscriptionTransaction = createKiviModel(
  "SubscriptionTransaction",
  "subscriptions_transactions",
  {
    "id": { type: Number, default: null },
    "subscriptions_id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "amount": { type: Number, default: null },
    "payment_type": { type: String, default: null },
    "payment_status": { type: String, default: null },
    "other_transactions_details": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const Tax = createKiviModel(
  "Tax",
  "taxes",
  {
    "id": { type: Number, default: null },
    "title": { type: String, default: null },
    "category": { type: String, default: null },
    "type": { type: String, default: null },
    "value": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
    "module_type": { type: String, default: null },
    "tax_type": { type: String, default: null },
  },
  []
);

export const Commission = createKiviModel(
  "Commission",
  "commissions",
  {
    "id": { type: Number, default: null },
    "title": { type: String, default: null },
    "commission_type": { type: String, default: null },
    "commission_value": { type: Number, default: null },
    "type": { type: String, default: null },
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

export const CommissionEarning = createKiviModel(
  "CommissionEarning",
  "commission_earnings",
  {
    "id": { type: Number, default: null },
    "employee_id": { type: Number, default: null },
    "commissionable_type": { type: String, default: null },
    "commissionable_id": { type: Number, default: null },
    "commission_amount": { type: Number, default: null },
    "user_type": { type: String, default: null },
    "commission_status": { type: String, default: null },
    "commissions": { type: String, default: null },
    "payment_date": { type: Schema.Types.Mixed, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{"fields":{"employee_id":1,"user_type":1,"commission_status":1}}]
);

export const EmployeeCommission = createKiviModel(
  "EmployeeCommission",
  "employee_commissions",
  {
    "id": { type: Number, default: null },
    "employee_id": { type: Number, default: null },
    "commission_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const VendorCommission = createKiviModel(
  "VendorCommission",
  "vendor_commissions",
  {
    "id": { type: Number, default: null },
    "vendor_id": { type: Number, default: null },
    "commission_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Earning = createKiviModel(
  "Earning",
  "earnings",
  {
    "id": { type: Number, default: null },
    "payment_method": { type: String, default: null },
    "description": { type: String, default: null },
    "amount": { type: String, default: null },
    "type": { type: String, default: null },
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

export const EmployeeEarning = createKiviModel(
  "EmployeeEarning",
  "employee_earnings",
  {
    "id": { type: Number, default: null },
    "employee_id": { type: Number, default: null },
    "description": { type: String, default: null },
    "total_amount": { type: Number, default: null },
    "commission_amount": { type: Number, default: null },
    "tip_amount": { type: Number, default: null },
    "payment_date": { type: Schema.Types.Mixed, default: null },
    "payment_type": { type: String, default: null },
    "user_type": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const TipEarning = createKiviModel(
  "TipEarning",
  "tip_earnings",
  {
    "id": { type: Number, default: null },
    "employee_id": { type: Number, default: null },
    "tippable_type": { type: String, default: null },
    "tippable_id": { type: Number, default: null },
    "tip_amount": { type: Number, default: null },
    "tip_status": { type: String, default: null },
    "payment_date": { type: Schema.Types.Mixed, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const Wallet = createKiviModel(
  "Wallet",
  "wallets",
  {
    "id": { type: Number, default: null },
    "title": { type: String, default: null },
    "user_id": { type: Number, default: null },
    "amount": { type: Number, default: null },
    "status": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  [{"fields":{"user_id":1}}]
);

export const WalletHistory = createKiviModel(
  "WalletHistory",
  "wallet_histories",
  {
    "id": { type: Number, default: null },
    "user_id": { type: Number, default: null },
    "datetime": { type: Schema.Types.Mixed, default: null },
    "activity_type": { type: String, default: null },
    "activity_message": { type: String, default: null },
    "activity_data": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  [{"fields":{"user_id":1}}]
);

export const Currency = createKiviModel(
  "Currency",
  "currencies",
  {
    "id": { type: Number, default: null },
    "currency_name": { type: String, default: null },
    "currency_symbol": { type: String, default: null },
    "currency_code": { type: String, default: null },
    "is_primary": { type: Number, default: null },
    "currency_position": { type: String, default: null },
    "no_of_decimal": { type: Number, default: null },
    "thousand_separator": { type: String, default: null },
    "decimal_separator": { type: String, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

export const PayoutRequest = createKiviModel(
  "PayoutRequest",
  "payout_requests",
  {
    "id": { type: Number, default: null },
    "employee_id": { type: Number, default: null },
    "user_type": { type: String, default: null },
    "clinic_id": { type: Number, default: null },
    "requested_amount": { type: Number, default: null },
    "currency_symbol": { type: String, default: null },
    "payout_method": { type: String, default: null },
    "bank_name": { type: String, default: null },
    "account_number": { type: String, default: null },
    "account_name": { type: String, default: null },
    "bank_code": { type: String, default: null },
    "notes": { type: String, default: null },
    "status": { type: String, default: "pending" },
    "rejection_reason": { type: String, default: null },
    "processed_by": { type: Number, default: null },
    "processed_at": { type: Date, default: null },
    "employee_earning_id": { type: Number, default: null },
    "created_by": { type: Number, default: null },
    "updated_by": { type: Number, default: null },
    "deleted_by": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  [{ fields: { employee_id: 1, user_type: 1, status: 1 } }]
);

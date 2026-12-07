import { Schema } from "mongoose";
import { createKiviModel } from "./factory";

export const Medicine = createKiviModel(
  "Medicine",
  "medicines",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "dosage": { type: String, default: null },
    "pharma_id": { type: Number, default: null },
    "category_id": { type: Number, default: null },
    "form_id": { type: Number, default: null },
    "expiry_date": { type: Schema.Types.Mixed, default: null },
    "note": { type: String, default: null },
    "supplier_id": { type: Number, default: null },
    "contact_number": { type: String, default: null },
    "payment_terms": { type: String, default: null },
    "quntity": { type: String, default: null },
    "re_order_level": { type: String, default: null },
    "manufacturer_id": { type: Number, default: null },
    "batch_no": { type: String, default: null },
    "start_serial_no": { type: String, default: null },
    "end_serial_no": { type: String, default: null },
    "purchase_price": { type: String, default: null },
    "selling_price": { type: String, default: null },
    "is_inclusive_tax": { type: Number, default: null },
    "stock_value": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  [{"fields":{"expiry_date":1}},{"fields":{"pharma_id":1}}]
);

export const MedicineCategory = createKiviModel(
  "MedicineCategory",
  "medicine_categories",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const MedicineForm = createKiviModel(
  "MedicineForm",
  "medicine_forms",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const MedicineHistory = createKiviModel(
  "MedicineHistory",
  "medicine_history",
  {
    "id": { type: Number, default: null },
    "medicine_id": { type: Number, default: null },
    "batch_no": { type: String, default: null },
    "quntity": { type: String, default: null },
    "start_serial_no": { type: String, default: null },
    "end_serial_no": { type: String, default: null },
    "stock_value": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Manufacturer = createKiviModel(
  "Manufacturer",
  "manufacturers",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "pharma_id": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const Supplier = createKiviModel(
  "Supplier",
  "suppliers",
  {
    "id": { type: Number, default: null },
    "first_name": { type: String, default: null },
    "last_name": { type: String, default: null },
    "email": { type: String, default: null },
    "contact_number": { type: String, default: null },
    "pharma_id": { type: Number, default: null },
    "supplier_type_id": { type: Number, default: null },
    "payment_terms": { type: String, default: null },
    "status": { type: String, default: null },
    "deleted_at": { type: Date, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const SupplierType = createKiviModel(
  "SupplierType",
  "supplier_types",
  {
    "id": { type: Number, default: null },
    "name": { type: String, default: null },
    "status": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const PurchasedOrder = createKiviModel(
  "PurchasedOrder",
  "purchased_orders",
  {
    "id": { type: Number, default: null },
    "medicine_id": { type: Number, default: null },
    "pharma_id": { type: Number, default: null },
    "quantity": { type: String, default: null },
    "delivery_date": { type: String, default: null },
    "payment_status": { type: String, default: null },
    "order_status": { type: String, default: null },
    "total_amount": { type: String, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
  },
  []
);

export const StockLog = createKiviModel(
  "StockLog",
  "stock_logs",
  {
    "id": { type: Number, default: null },
    "type": { type: String, default: null },
    "quantity": { type: Number, default: null },
    "location_id": { type: Number, default: null },
    "product_id": { type: Number, default: null },
    "product_variation_id": { type: Number, default: null },
    "created_at": { type: Date, default: null },
    "updated_at": { type: Date, default: null },
    "deleted_at": { type: Date, default: null },
  },
  []
);

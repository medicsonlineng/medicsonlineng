"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function ExpiredMedicinePage() {
  return (
    <KiviCrudModule
      resource="expired-medicines"
      title="Expired Medicines"
      subtitle="Inventory items whose expiry date has passed — remove or quarantine stock"
      canCreate={false}
      showStatusFilter={false}
      advanceFilters={[
        { name: "category_id", label: "Medicine Category", type: "select", optionsResource: "medicine-categories", optionLabelKey: "name" },
        { name: "supplier_id", label: "Supplier", type: "select", optionsResource: "suppliers", optionLabelKey: "first_name" },
        { name: "manufacturer_id", label: "Manufacturer", type: "select", optionsResource: "manufacturers", optionLabelKey: "name" },
        { name: "batch_no", label: "Batch #", type: "text" },
      ]}
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Medicine Name", render: (r) => <strong className="text-danger">{String(r.name)}</strong> },
        { key: "category_name", label: "Category" },
        { key: "supplier_name", label: "Supplier" },
        { key: "batch_no", label: "Batch #" },
        { key: "quntity", label: "Remaining Stock" },
        { key: "expiry_date", label: "Expired On", render: (r) => <span className="badge bg-danger">{String(r.expiry_date)}</span> },
      ]}
      fields={[
        { name: "name", label: "Medicine Name", required: true, col: "col-md-6" },
        { name: "batch_no", label: "Batch #", col: "col-md-6" },
        { name: "category_id", label: "Category", type: "select", optionsResource: "medicine-categories", col: "col-md-6" },
        { name: "form_id", label: "Medicine Form", type: "select", optionsResource: "medicine-forms", col: "col-md-6" },
        { name: "manufacturer_id", label: "Manufacturer", type: "select", optionsResource: "manufacturers", col: "col-md-6" },
        { name: "supplier_id", label: "Supplier", type: "select", optionsResource: "suppliers", optionLabelKey: "first_name", col: "col-md-6" },
        { name: "expiry_date", label: "Expiry Date", type: "date", required: true, col: "col-md-4" },
        { name: "quntity", label: "Quantity", type: "number", col: "col-md-4" },
        { name: "selling_price", label: "Selling Price", type: "number", col: "col-md-4" },
      ]}
    />
  );
}

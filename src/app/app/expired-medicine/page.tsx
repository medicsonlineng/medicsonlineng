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
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Medicine Name", render: (r) => <strong className="text-danger">{String(r.name)}</strong> },
        { key: "batch_no", label: "Batch #" },
        { key: "quntity", label: "Remaining Stock" },
        { key: "expiry_date", label: "Expired On", render: (r) => <span className="badge bg-danger">{String(r.expiry_date)}</span> },
      ]}
      fields={[
        { name: "name", label: "Medicine Name", required: true },
        { name: "expiry_date", label: "Expiry Date", type: "date", required: true },
        { name: "quntity", label: "Quantity", type: "number" },
      ]}
    />
  );
}

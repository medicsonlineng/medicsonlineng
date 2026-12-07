"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function SuppliersPage() {
  return (
    <KiviCrudModule
      resource="suppliers"
      title="Medicine Suppliers"
      subtitle="Pharmaceutical distributors & wholesale vendors"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Supplier", render: (r) => `${r.first_name || ""} ${r.last_name || ""}`.trim() },
        { key: "email", label: "Email" },
        { key: "contact_number", label: "Phone" },
        { key: "payment_terms", label: "Terms (Days)" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "first_name", label: "First Name / Company", required: true, col: "col-md-6" },
        { name: "last_name", label: "Last Name / Rep", col: "col-md-6" },
        { name: "email", label: "Email", type: "email", required: true, col: "col-md-6" },
        { name: "contact_number", label: "Phone", required: true, col: "col-md-6" },
        { name: "supplier_type_id", label: "Supplier Type", type: "select", optionsResource: "supplier-types", col: "col-md-6" },
        { name: "payment_terms", label: "Payment Terms (Days)", type: "number", defaultValue: 30, col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

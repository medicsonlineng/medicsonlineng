"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { UserCell } from "@/components/backend/UserCell";

export default function SuppliersPage() {
  return (
    <KiviCrudModule
      resource="suppliers"
      title="Medicine Suppliers"
      subtitle="Pharmaceutical distributors & wholesale vendors"
      columns={[
        { key: "id", label: "ID" },
        {
          key: "name",
          label: "Supplier",
          render: (r) => (
            <UserCell
              name={`${String(r.first_name || "")} ${String(r.last_name || "")}`.trim() || `Supplier #${r.id}`}
              email={String(r.email || "--")}
              image={String(r.file_url || "")}
            />
          ),
        },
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
        { name: "file_url", label: "Profile Photo", type: "file", col: "col-md-12" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

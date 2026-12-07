"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function SupplierTypePage() {
  return (
    <KiviCrudModule
      resource="supplier-types"
      title="Supplier Types"
      subtitle="Categorize pharmacy supply partners (Wholesale, Manufacturer Direct, Cold-Chain)"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Supplier Type" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Supplier Type Name", required: true },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

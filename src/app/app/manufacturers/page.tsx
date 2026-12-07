"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function ManufacturersPage() {
  return (
    <KiviCrudModule
      resource="manufacturers"
      title="Medicine Manufacturers"
      subtitle="Pharmaceutical manufacturers & laboratory brands"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Manufacturer Name", render: (r) => <strong>{String(r.name)}</strong> },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Manufacturer Name", required: true },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

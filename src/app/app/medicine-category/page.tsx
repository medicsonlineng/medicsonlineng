"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function MedicineCategoryPage() {
  return (
    <KiviCrudModule
      resource="medicine-categories"
      title="Medicine Categories"
      subtitle="Therapeutic medicine classifications (Antibiotics, Analgesics, Vitamins, etc.)"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Category Name" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Category Name", required: true },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

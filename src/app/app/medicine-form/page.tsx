"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function MedicineFormPage() {
  return (
    <KiviCrudModule
      resource="medicine-forms"
      title="Medicine Forms"
      subtitle="Dosage delivery formats (Tablet, Capsule, Syrup, Injection, Ointment)"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Form Name" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Form Name", required: true },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

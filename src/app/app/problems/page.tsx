"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function ProblemsPage() {
  return (
    <KiviCrudModule
      resource="problems"
      title="Problems / Symptoms"
      subtitle="Standard clinical problem catalog available in Encounter Dashboard"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Problem Name" },
        { key: "value", label: "Code / Value" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Problem Name", required: true, col: "col-md-6" },
        { name: "value", label: "Value / Key", required: true, col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

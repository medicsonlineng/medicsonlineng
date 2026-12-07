"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function EncounterTemplatesPage() {
  return (
    <KiviCrudModule
      resource="encounter-templates"
      title="Encounter Templates"
      subtitle="Reusable clinical templates pre-populated with problems, observations & prescriptions"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Template Name" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Template Name", required: true },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

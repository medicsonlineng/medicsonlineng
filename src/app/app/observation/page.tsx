"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function ObservationPage() {
  return (
    <KiviCrudModule
      resource="observations"
      title="Observations"
      subtitle="Standard clinical observation catalog available in Encounter Dashboard"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Observation Name" },
        { key: "value", label: "Code / Value" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Observation Name", required: true, col: "col-md-6" },
        { name: "value", label: "Value / Key", required: true, col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

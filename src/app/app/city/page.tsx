"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function CityPage() {
  return (
    <KiviCrudModule
      resource="cities"
      title="Cities"
      subtitle="World cities directory (47,940 seeded cities)"
      advanceFilters={[
        { name: "state_id", label: "State", type: "select", optionsResource: "states", optionLabelKey: "name" },
      ]}
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "City Name" },
        { key: "state_name", label: "State", render: (r) => <span>{String(r.state_name || `State #${r.state_id}`)}</span> },
        { key: "status", label: "Active", type: "status" },
      ]}
      fields={[
        { name: "name", label: "City Name", required: true, col: "col-md-6" },
        { name: "state_id", label: "State", type: "select", optionsResource: "states", required: true, col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

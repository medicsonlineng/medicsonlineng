"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function StatePage() {
  return (
    <KiviCrudModule
      resource="states"
      title="States / Provinces"
      subtitle="World states & administrative divisions (4,091 seeded records)"
      advanceFilters={[
        { name: "country_id", label: "Country", type: "select", optionsResource: "countries", optionLabelKey: "name" },
      ]}
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "State Name" },
        { key: "country_name", label: "Country", render: (r) => <span>{String(r.country_name || `Country #${r.country_id}`)}</span> },
        { key: "status", label: "Active", type: "status" },
      ]}
      fields={[
        { name: "name", label: "State Name", required: true, col: "col-md-6" },
        { name: "country_id", label: "Country", type: "select", optionsResource: "countries", required: true, col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

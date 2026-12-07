"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function CountryPage() {
  return (
    <KiviCrudModule
      resource="countries"
      title="Countries"
      subtitle="World countries directory (246 seeded countries)"
      columns={[
        { key: "id", label: "ID" },
        { key: "code", label: "ISO Code", type: "badge" },
        { key: "name", label: "Country Name" },
        { key: "dial_code", label: "Dial Code" },
        { key: "currency_code", label: "Currency" },
        { key: "status", label: "Active", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Country Name", required: true, col: "col-md-6" },
        { name: "code", label: "ISO Code", required: true, col: "col-md-3" },
        { name: "dial_code", label: "Dial Code", col: "col-md-3" },
        { name: "currency_code", label: "Currency Code", col: "col-md-6" },
        { name: "symbol", label: "Currency Symbol", col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

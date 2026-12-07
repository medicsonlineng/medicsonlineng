"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function BedTypePage() {
  return (
    <KiviCrudModule
      resource="bed-types"
      title="Bed Types"
      subtitle="Define hospital ward & bed categories (ICU, Private Ward, General, Recovery)"
      columns={[
        { key: "id", label: "ID" },
        { key: "type", label: "Bed Type" },
        { key: "description", label: "Description" },
      ]}
      fields={[
        { name: "type", label: "Bed Type Name", required: true },
        { name: "description", label: "Description", type: "textarea" },
      ]}
    />
  );
}

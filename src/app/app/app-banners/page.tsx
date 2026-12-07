"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function AppBannersPage() {
  return (
    <KiviCrudModule
      resource="sliders"
      title="App Banners & Sliders"
      subtitle="Promotional banners shown in MedicsOnline mobile apps & landing carousels"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Banner Title" },
        { key: "type", label: "Target Type", type: "badge" },
        { key: "link", label: "Deep Link / URL" },
        { key: "status", label: "Active", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Banner Title", required: true, col: "col-md-6" },
        {
          name: "type",
          label: "Target Type",
          type: "select",
          col: "col-md-6",
          defaultValue: "service",
          options: [
            { value: "service", label: "Service" },
            { value: "clinic", label: "Clinic" },
            { value: "category", label: "Category" },
            { value: "url", label: "External URL" },
          ],
        },
        { name: "link_id", label: "Target Entity ID", type: "number", col: "col-md-6" },
        { name: "link", label: "Custom URL", col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

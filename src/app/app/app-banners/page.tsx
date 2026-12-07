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
        {
          key: "name",
          label: "Banner",
          render: (r) => (
            <div className="d-flex align-items-center gap-2">
              {Boolean(r.file_url) && (
                <img
                  src={String(r.file_url)}
                  alt={String(r.name || "")}
                  width={56}
                  height={36}
                  className="rounded object-fit-cover flex-shrink-0 border"
                />
              )}
              <span className="fw-semibold">{String(r.name || "")}</span>
            </div>
          ),
        },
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
        { name: "file_url", label: "Banner Image", type: "file", col: "col-md-12" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

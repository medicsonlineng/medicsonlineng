"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function AppBannersPage() {
  return (
    <KiviCrudModule
      resource="sliders"
      title="App Banners"
      subtitle="Manage home promotional banners, slider images, and deep links to categories or services."
      quickFilterSelects={[
        {
          name: "type",
          label: "All Types",
          options: [
            { value: "category", label: "Category" },
            { value: "service", label: "Service" },
            { value: "clinic", label: "Clinic" },
            { value: "url", label: "External URL" },
          ],
        },
      ]}
      advanceFilters={[
        {
          name: "type",
          label: "Banner Type",
          type: "select",
          options: [
            { value: "category", label: "Category" },
            { value: "service", label: "Service" },
            { value: "clinic", label: "Clinic" },
            { value: "url", label: "External URL" },
          ],
        },
      ]}
      columns={[
        { key: "id", label: "ID" },
        {
          key: "file_url",
          label: "Image",
          sortable: false,
          render: (r) => (
            <img
              src={String(r.file_url || "/img/frontend/service-detail-img.jpeg")}
              alt={String(r.name || "Banner")}
              width={48}
              height={48}
              className="rounded-pill object-fit-cover border"
            />
          ),
        },
        {
          key: "name",
          label: "Name",
          render: (r) => <span className="fw-semibold">{String(r.name || "-")}</span>,
        },
        {
          key: "link",
          label: "Link",
          render: (r) =>
            r.link ? (
              <a
                href={String(r.link)}
                target="_blank"
                rel="noreferrer"
                className="small text-primary text-decoration-none d-inline-block text-truncate"
                style={{ maxWidth: 200 }}
              >
                {String(r.link)}
              </a>
            ) : (
              <span className="text-muted small">-</span>
            ),
        },
        { key: "type", label: "Type", type: "badge" },
        {
          key: "link_target_name",
          sortKey: "link_id",
          label: "Link ID",
          render: (r) =>
            r.link_target_name && r.link_target_name !== "-" ? (
              <span className="badge bg-info-subtle text-info">{String(r.link_target_name)}</span>
            ) : r.link_id ? (
              <span className="small text-muted">#{String(r.link_id)}</span>
            ) : (
              <span className="text-muted small">-</span>
            ),
        },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        {
          name: "file_url",
          label: "Banner Image",
          type: "file",
          filePreviewStyle: "circle",
          col: "col-12",
          helpText: "Matches PHP slider uploader. Supports JPEG, PNG, WEBP. Click Remove to clear image.",
        },
        {
          name: "name",
          label: "Title",
          required: true,
          placeholder: "e.g. Health Checkup Campaign",
          col: "col-md-6",
        },
        {
          name: "link",
          label: "Link",
          placeholder: "https://... or /services",
          col: "col-md-6",
        },
        {
          name: "type",
          label: "Type",
          type: "select",
          required: true,
          defaultValue: "category",
          col: "col-md-6",
          onValueChange: (_val, prev) => ({ ...prev, link_id: "" }),
          options: [
            { value: "category", label: "Category" },
            { value: "service", label: "Service" },
            { value: "clinic", label: "Clinic" },
            { value: "url", label: "Custom URL" },
          ],
        },
        {
          name: "link_id",
          label: (fs) =>
            String(fs.type) === "service"
              ? "Service Target (Link ID)"
              : String(fs.type) === "clinic"
              ? "Clinic Target (Link ID)"
              : "Category Target (Link ID)",
          type: "select",
          visibleWhen: (fs) => String(fs.type || "category") !== "url",
          dynamicOptionsResource: (fs) =>
            String(fs.type) === "service"
              ? "services"
              : String(fs.type) === "clinic"
              ? "clinics"
              : "categories",
          extraOptionsResources: ["categories", "services", "clinics"],
          col: "col-md-6",
          helpText: "Select target Category, Service, or Clinic when tapped on web/mobile banner.",
        },
        {
          name: "status",
          label: "Active",
          type: "checkbox",
          defaultValue: 1,
          col: "col-12",
        },
      ]}
    />
  );
}

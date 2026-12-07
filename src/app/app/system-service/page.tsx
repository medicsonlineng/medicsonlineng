"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function SystemServicesPage() {
  return (
    <KiviCrudModule
      resource="system-services"
      title="System Services"
      subtitle="Master catalog of approved multi-vendor system services."
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Name" },
        { key: "type", label: "Type", type: "badge" },
        { key: "featured", label: "Featured", render: (r) => (Number(r.featured) === 1 ? "Yes" : "No") },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Service Name", required: true, col: "col-md-6" },
        { name: "category_id", label: "Category", type: "select", optionsResource: "categories", col: "col-md-6" },
        { name: "type", label: "Type", type: "select", options: [{ value: "in_clinic", label: "In-Clinic" }, { value: "online", label: "Online" }], defaultValue: "in_clinic", col: "col-md-6" },
        { name: "featured", label: "Featured", type: "checkbox", defaultValue: 0, col: "col-md-6" },
        { name: "description", label: "Description", type: "textarea" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

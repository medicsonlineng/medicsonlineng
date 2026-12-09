"use client";

import React from "react";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { useApp } from "@/components/providers/AppProvider";

export default function BedMasterPage() {
  const { formatCurrency } = useApp();
  return (
    <KiviCrudModule
      resource="bed-master"
      title="All Beds (Bed Master)"
      subtitle="Manage clinic beds, daily rates, capacities & maintenance toggles"
      advanceFilters={[
        { name: "clinic_id", label: "Clinic", type: "select", optionsResource: "clinics" },
        { name: "bed_type_id", label: "Bed Type", type: "select", optionsResource: "bed-types", optionLabelKey: "type" },
        {
          name: "is_under_maintenance",
          label: "Maintenance Status",
          type: "select",
          options: [
            { value: "0", label: "Operational" },
            { value: "1", label: "Under Maintenance" },
          ],
        },
      ]}
      columns={[
        { key: "id", label: "ID" },
        { key: "bed", label: "Bed Name / Code", render: (r) => <strong>{String(r.bed)}</strong> },
        { key: "bed_type_name", label: "Bed Type", render: (r) => <span className="badge bg-primary-subtle text-primary">{String(r.bed_type_name || `Type #${r.bed_type_id}`)}</span> },
        { key: "clinic_name", label: "Clinic", render: (r) => <span className="small">{String(r.clinic_name || `Clinic #${r.clinic_id}`)}</span> },
        { key: "charges", label: "Daily Charge", render: (r) => formatCurrency(Number(r.charges || 0)) },
        { key: "capacity", label: "Capacity" },
        {
          key: "is_under_maintenance",
          label: "Maintenance",
          render: (r) =>
            Number(r.is_under_maintenance) === 1 ? (
              <span className="badge bg-warning-subtle text-warning">Under Maintenance</span>
            ) : (
              <span className="badge bg-success-subtle text-success">Operational</span>
            ),
        },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "bed", label: "Bed Name / Number", required: true, col: "col-md-6" },
        { name: "bed_type_id", label: "Bed Type", type: "select", optionsResource: "bed-types", optionLabelKey: "type", required: true, col: "col-md-6" },
        { name: "clinic_id", label: "Clinic", type: "select", optionsResource: "clinics", required: true, col: "col-md-6" },
        { name: "charges", label: "Daily Charge", type: "number", required: true, col: "col-md-3" },
        { name: "capacity", label: "Capacity", type: "number", defaultValue: 1, col: "col-md-3" },
        { name: "description", label: "Description", type: "textarea", col: "col-12" },
        { name: "is_under_maintenance", label: "Under Maintenance", type: "checkbox", defaultValue: 0, col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1, col: "col-md-6" },
      ]}
      extraActions={[
        {
          label: "Toggle Maintenance",
          icon: "ph ph-wrench",
          className: "btn-outline-warning",
          onClick: async (row, reload) => {
            const next = Number(row.is_under_maintenance) === 1 ? 0 : 1;
            const res = await fetch("/api/backend/crud/bed-master", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ _action: "toggle_maintenance", id: row.id, is_under_maintenance: next }),
            });
            const d = await res.json();
            if (d.status) {
              toast.success("Maintenance status updated.");
              reload();
            }
          },
        },
      ]}
    />
  );
}

"use client";

import React from "react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function IncidenceAdminPage() {
  return (
    <KiviCrudModule
      resource="incidences"
      title="Incidence Reports"
      subtitle="Patient-submitted incident reports, support tickets & admin resolutions"
      columns={[
        { key: "id", label: "ID" },
        { key: "title", label: "Subject", render: (r) => <strong>{String(r.title)}</strong> },
        { key: "email", label: "Email" },
        { key: "phone", label: "Phone" },
        {
          key: "incident_type",
          label: "Status",
          render: (r) => {
            const st = Number(r.incident_type || 1);
            return st === 2 ? (
              <span className="badge bg-success-subtle text-success">Closed / Replied</span>
            ) : st === 3 ? (
              <span className="badge bg-danger-subtle text-danger">Rejected</span>
            ) : (
              <span className="badge bg-warning-subtle text-warning">Open</span>
            );
          },
        },
        { key: "reply", label: "Admin Reply", render: (r) => <span className="small text-muted">{String(r.reply || "-")}</span> },
      ]}
      fields={[
        { name: "title", label: "Title", required: true },
        { name: "description", label: "Description", type: "textarea", required: true },
        { name: "email", label: "Email", type: "email", col: "col-md-6" },
        { name: "phone", label: "Phone", col: "col-md-6" },
        { name: "reply", label: "Admin Reply", type: "textarea" },
      ]}
      extraActions={[
        {
          label: "Reply to Incident",
          icon: "ph ph-chat-dots",
          className: "btn-outline-primary",
          onClick: async (row, reload) => {
            const res = await Swal.fire({
              title: `Reply: ${row.title}`,
              input: "textarea",
              inputValue: String(row.reply || ""),
              inputPlaceholder: "Type resolution / reply to patient...",
              showCancelButton: true,
              confirmButtonColor: "#5670CC",
              confirmButtonText: "Save Reply & Close",
            });
            if (!res.isConfirmed) return;
            const r = await fetch("/api/backend/crud/incidences", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ _action: "reply_incidence", id: row.id, reply: res.value, incident_type: 2 }),
            });
            const d = await r.json();
            if (d.status) {
              toast.success("Reply saved.");
              reload();
            }
          },
        },
      ]}
    />
  );
}

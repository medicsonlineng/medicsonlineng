"use client";

import React from "react";
import Link from "next/link";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function EncounterListPage() {
  return (
    <KiviCrudModule
      resource="encounters"
      title="Patient Encounters"
      subtitle="Manage active clinical encounters, medical history, prescriptions, body charts & billing"
      columns={[
        { key: "id", label: "ID", render: (r) => <strong className="text-primary">#{String(r.id)}</strong> },
        { key: "encounter_date", label: "Date" },
        { key: "user_id", label: "Patient ID", render: (r) => `Patient #${r.user_id}` },
        { key: "doctor_id", label: "Doctor ID", render: (r) => `Doctor #${r.doctor_id}` },
        { key: "clinic_id", label: "Clinic ID", render: (r) => `Clinic #${r.clinic_id}` },
        { key: "description", label: "Description" },
        {
          key: "status",
          label: "Status",
          render: (r) =>
            Number(r.status) === 1 ? (
              <span className="badge bg-success-subtle text-success">Open / Active</span>
            ) : (
              <span className="badge bg-secondary-subtle text-secondary">Closed</span>
            ),
        },
        {
          key: "dashboard",
          label: "Workspace",
          render: (r) => (
            <Link
              href={`/app/encounter/encounter-detail-page/${r.id}`}
              className="btn btn-sm btn-primary"
            >
              <i className="ph ph-stethoscope me-1" /> Encounter Dashboard
            </Link>
          ),
        },
      ]}
      fields={[
        { name: "encounter_date", label: "Encounter Date", type: "date", required: true, col: "col-md-6", defaultValue: new Date().toISOString().slice(0, 10) },
        { name: "clinic_id", label: "Clinic", type: "select", optionsResource: "clinics", required: true, col: "col-md-6" },
        { name: "doctor_id", label: "Doctor", type: "select", optionsResource: "doctors", required: true, col: "col-md-6" },
        { name: "user_id", label: "Patient", type: "select", optionsResource: "customers", required: true, col: "col-md-6" },
        { name: "description", label: "Clinical Description", type: "textarea", col: "col-12" },
        { name: "status", label: "Open Encounter", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

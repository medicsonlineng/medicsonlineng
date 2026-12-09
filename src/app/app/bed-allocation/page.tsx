"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { useApp } from "@/components/providers/AppProvider";

export default function BedAllocationPage() {
  const { formatCurrency } = useApp();
  return (
    <KiviCrudModule
      resource="bed-allocations"
      title="Bed Allocations"
      subtitle="Assign hospital beds to admitted patients & track stay duration, vitals & charges"
      advanceFilters={[
        { name: "user_id", label: "Patient", type: "select", optionsResource: "customers" },
        { name: "clinic_id", label: "Clinic", type: "select", optionsResource: "clinics" },
        { name: "bed_type_id", label: "Bed Type", type: "select", optionsResource: "bed-types", optionLabelKey: "type" },
        { name: "date_from", label: "Assign Date From", type: "date" },
        { name: "date_to", label: "Assign Date To", type: "date" },
      ]}
      columns={[
        { key: "id", label: "ID" },
        { key: "patient_name", label: "Patient", render: (r) => <strong>{String(r.patient_name || `Patient #${r.patient_id}`)}</strong> },
        { key: "bed_name", label: "Bed", render: (r) => <span>{String(r.bed_name || `Bed #${r.bed_master_id}`)}{r.bed_type_name ? ` (${String(r.bed_type_name)})` : ""}</span> },
        { key: "clinic_name", label: "Clinic", render: (r) => <span className="small">{String(r.clinic_name || `Clinic #${r.clinic_id || "-"}`)}</span> },
        { key: "assign_date", label: "Assign Date" },
        { key: "discharge_date", label: "Discharge Date" },
        { key: "charge", label: "Charge", render: (r) => formatCurrency(Number(r.charge || 0)) },
        { key: "status", label: "Active", type: "status" },
      ]}
      fields={[
        { name: "patient_id", label: "Patient", type: "select", optionsResource: "customers", required: true, col: "col-md-6" },
        { name: "clinic_id", label: "Clinic", type: "select", optionsResource: "clinics", required: true, col: "col-md-6" },
        { name: "bed_type_id", label: "Bed Type", type: "select", optionsResource: "bed-types", optionLabelKey: "type", required: true, col: "col-md-6" },
        { name: "bed_master_id", label: "Bed", type: "select", optionsResource: "bed-master", optionLabelKey: "bed", required: true, col: "col-md-6" },
        { name: "encounter_id", label: "Encounter (Optional)", type: "select", optionsResource: "encounters", col: "col-md-4" },
        { name: "assign_date", label: "Assign Date", type: "date", required: true, col: "col-md-4", defaultValue: new Date().toISOString().slice(0, 10) },
        { name: "discharge_date", label: "Discharge Date", type: "date", col: "col-md-4" },
        { name: "charge", label: "Total Bed Charge", type: "number", col: "col-md-4" },
        { name: "temperature", label: "Temperature", col: "col-md-4", placeholder: "98.6°F" },
        { name: "symptoms", label: "Symptoms", col: "col-md-4" },
        { name: "description", label: "Admission Notes", type: "textarea", col: "col-12" },
        { name: "status", label: "Currently Occupied", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

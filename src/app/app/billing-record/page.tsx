"use client";

import React from "react";
import Link from "next/link";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { UserCell } from "@/components/backend/UserCell";
import { useApp } from "@/components/providers/AppProvider";

export default function BillingRecordsPage() {
  const { formatCurrency } = useApp();
  return (
    <KiviCrudModule
      resource="billing-records"
      title="Billing Records"
      subtitle="Encounter billing summaries, bed charges, exclusive taxes & payment status"
      columns={[
        { key: "id", label: "Bill #", render: (r) => <strong className="text-primary">#{String(r.id)}</strong> },
        {
          key: "encounter_id",
          label: "Encounter",
          render: (r) => (
            <Link href={`/app/encounter/encounter-detail-page/${r.encounter_id}`} className="text-decoration-none fw-semibold">
              #{String(r.encounter_id)}
            </Link>
          ),
        },
        {
          key: "patient_name",
          label: "Patient",
          render: (r) => (
            <UserCell
              name={String(r.patient_name || `Patient #${r.user_id}`)}
              email={String(r.patient_email || "")}
              image={String(r.patient_image || "")}
              href={`/app/customers/patient_detail/${r.user_id}`}
              size={34}
            />
          ),
        },
        {
          key: "doctor_name",
          label: "Doctor",
          render: (r) => (
            <UserCell
              name={String(r.doctor_name || `Doctor #${r.doctor_id}`)}
              email={String(r.doctor_email || "")}
              image={String(r.doctor_image || "")}
              size={34}
            />
          ),
        },
        { key: "clinic_name", label: "Clinic", render: (r) => <span className="small">{String(r.clinic_name || `Clinic #${r.clinic_id}`)}</span> },
        { key: "service_name", label: "Primary Service" },
        { key: "date", label: "Date" },
        { key: "service_amount", label: "Services", render: (r) => formatCurrency(Number(r.service_amount || 0)) },
        { key: "bed_charges", label: "Beds", render: (r) => formatCurrency(Number(r.bed_charges || 0)) },
        { key: "final_tax_amount", label: "Tax", render: (r) => formatCurrency(Number(r.final_tax_amount || 0)) },
        {
          key: "final_total_amount",
          label: "Total",
          render: (r) => <strong>{formatCurrency(Number(r.final_total_amount || r.total_amount || 0))}</strong>,
        },
        {
          key: "payment_status",
          label: "Payment",
          render: (r) =>
            Number(r.payment_status) === 1 ? (
              <span className="badge bg-success-subtle text-success">Paid</span>
            ) : (
              <span className="badge bg-warning-subtle text-warning">Pending</span>
            ),
        },
      ]}
      fields={[
        { name: "encounter_id", label: "Encounter", type: "select", optionsResource: "encounters", required: true, col: "col-md-6" },
        { name: "clinic_id", label: "Clinic", type: "select", optionsResource: "clinics", required: true, col: "col-md-6" },
        { name: "doctor_id", label: "Doctor", type: "select", optionsResource: "doctors", required: true, col: "col-md-6" },
        { name: "user_id", label: "Patient", type: "select", optionsResource: "customers", required: true, col: "col-md-6" },
        { name: "service_name", label: "Service Name", required: true, col: "col-md-6" },
        { name: "date", label: "Billing Date", type: "date", required: true, col: "col-md-6" },
        { name: "service_amount", label: "Service Amount", type: "number", col: "col-md-3" },
        { name: "bed_charges", label: "Bed Charges", type: "number", col: "col-md-3" },
        { name: "final_tax_amount", label: "Exclusive Tax", type: "number", col: "col-md-3" },
        { name: "final_total_amount", label: "Final Total", type: "number", required: true, col: "col-md-3" },
        {
          name: "payment_status",
          label: "Payment Status",
          type: "select",
          options: [
            { value: 0, label: "Pending" },
            { value: 1, label: "Paid" },
          ],
          defaultValue: 1,
        },
      ]}
      extraActions={[
        {
          label: "Open Encounter Billing",
          icon: "ph ph-invoice",
          className: "btn-outline-primary",
          href: (r) => `/app/encounter/encounter-detail-page/${r.encounter_id}`,
        },
      ]}
    />
  );
}

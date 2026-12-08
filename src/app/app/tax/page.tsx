"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { useApp } from "@/components/providers/AppProvider";

export default function TaxPage() {
  const { formatCurrency } = useApp();
  return (
    <div className="d-flex flex-column gap-3">
      <div className="card border-0 shadow-sm bg-body-tertiary">
        <div className="card-body py-3 px-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
            <h6 className="fw-bold mb-0">Tax Calculation Rules (Services vs Medicine / Pharma)</h6>
            <span className="badge bg-primary-subtle text-primary">Auto-Synced at Checkout</span>
          </div>
          <div className="row g-3 small text-muted">
            <div className="col-md-6">
              <strong className="text-body">Inclusive Tax (Services &amp; Medicines):</strong> Added into a service&apos;s listed charge when <em>Inclusive Tax</em> is enabled on that service, or added to prescription medicine totals when enabled on a medicine. Calculated on the base price before service discounts.
            </div>
            <div className="col-md-6">
              <strong className="text-body">Exclusive Tax (Checkout &amp; Billing):</strong> Applied on top of the discounted subtotal at checkout. <strong>Services</strong> exclusive taxes apply only to consultation/encounter bills; <strong>Medicine / Pharma</strong> exclusive taxes apply only to prescription billing. Taxes are never subject to vendor/doctor/admin commissions.
            </div>
          </div>
        </div>
      </div>
      <KiviCrudModule
        resource="taxes"
      title="Taxes"
      subtitle="Configure inclusive & exclusive service and medicine/pharma taxes"
      columns={[
        { key: "id", label: "ID" },
        { key: "title", label: "Tax Title", render: (r) => <strong>{String(r.title || "")}</strong> },
        {
          key: "value",
          label: "Value",
          render: (r) =>
            String(r.type) === "percent" ? (
              <strong className="text-primary">{Number(r.value || 0)}%</strong>
            ) : (
              <strong className="text-primary">{formatCurrency(Number(r.value || 0))}</strong>
            ),
        },
        {
          key: "category",
          label: "Tax Category",
          render: (r) => {
            const cat = String(r.category || r.module_type || "services");
            return (
              <span className="badge bg-info-subtle text-info text-capitalize">
                {cat === "medicine" ? "Medicine / Pharma" : cat}
              </span>
            );
          },
        },
        { key: "type", label: "Calc Type", type: "badge" },
        {
          key: "tax_type",
          label: "Tax Scope",
          render: (r) =>
            String(r.tax_type) === "inclusive" ? (
              <span className="badge bg-success-subtle text-success">Inclusive</span>
            ) : (
              <span className="badge bg-warning-subtle text-warning">Exclusive</span>
            ),
        },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "title", label: "Tax Title", required: true, col: "col-md-6" },
        { name: "value", label: "Tax Value", type: "number", required: true, col: "col-md-6" },
        {
          name: "type",
          label: "Calculation Type",
          type: "select",
          defaultValue: "percent",
          col: "col-md-4",
          options: [
            { value: "percent", label: "Percentage (%)" },
            { value: "fixed", label: "Fixed" },
          ],
        },
        {
          name: "tax_type",
          label: "Tax Scope",
          type: "select",
          defaultValue: "exclusive",
          col: "col-md-4",
          options: [
            { value: "exclusive", label: "Exclusive" },
            { value: "inclusive", label: "Inclusive" },
          ],
        },
        {
          name: "category",
          label: "Tax Category / Module",
          type: "select",
          defaultValue: "services",
          col: "col-md-4",
          options: [
            { value: "services", label: "Services" },
            { value: "medicine", label: "Medicine / Pharma" },
          ],
        },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      />
    </div>
  );
}

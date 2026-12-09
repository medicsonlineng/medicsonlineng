"use client";

import React from "react";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { useApp } from "@/components/providers/AppProvider";

export default function MedicinesPage() {
  const { formatCurrency } = useApp();
  return (
    <KiviCrudModule
      resource="medicines"
      title="All Medicines"
      subtitle="Pharmacy inventory, batch tracking, purchase/selling pricing & stock replenishment"
      showStatusFilter={false}
      advanceFilters={[
        { name: "category_id", label: "Medicine Category", type: "select", optionsResource: "medicine-categories", optionLabelKey: "name" },
        { name: "form_id", label: "Medicine Form", type: "select", optionsResource: "medicine-forms", optionLabelKey: "name" },
        { name: "supplier_id", label: "Supplier", type: "select", optionsResource: "suppliers", optionLabelKey: "first_name" },
        { name: "manufacturer_id", label: "Manufacturer", type: "select", optionsResource: "manufacturers", optionLabelKey: "name" },
        { name: "dosage", label: "Dosage", type: "text", placeholder: "e.g. 500mg" },
        { name: "batch_no", label: "Batch #", type: "text", placeholder: "Search batch..." },
      ]}
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Medicine Name", render: (r) => <strong>{String(r.name)}</strong> },
        { key: "category_name", label: "Category" },
        { key: "form_name", label: "Form" },
        { key: "supplier_name", label: "Supplier" },
        { key: "dosage", label: "Dosage" },
        { key: "batch_no", label: "Batch #" },
        {
          key: "quntity",
          label: "Stock",
          render: (r) => {
            const q = Number(r.quntity || 0);
            const low = Number(r.re_order_level || 10);
            return (
              <span className={`badge ${q <= low ? "bg-danger-subtle text-danger" : "bg-success-subtle text-success"}`}>
                {q} units
              </span>
            );
          },
        },
        { key: "purchase_price", label: "Purchase", render: (r) => formatCurrency(Number(r.purchase_price || 0)) },
        { key: "selling_price", label: "Selling", render: (r) => formatCurrency(Number(r.selling_price || 0)) },
        { key: "expiry_date", label: "Expiry" },
      ]}
      fields={[
        { name: "name", label: "Medicine Name", required: true, col: "col-md-6" },
        { name: "dosage", label: "Dosage (e.g. 500mg)", col: "col-md-6" },
        { name: "category_id", label: "Category", type: "select", optionsResource: "medicine-categories", required: true, col: "col-md-6" },
        { name: "form_id", label: "Medicine Form", type: "select", optionsResource: "medicine-forms", required: true, col: "col-md-6" },
        { name: "manufacturer_id", label: "Manufacturer", type: "select", optionsResource: "manufacturers", col: "col-md-6" },
        { name: "supplier_id", label: "Supplier", type: "select", optionsResource: "suppliers", optionLabelKey: "first_name", col: "col-md-6" },
        {
          name: "pharma_id",
          label: "Assigned Pharmacist",
          type: "select",
          optionsResource: "pharma",
          col: "col-md-6",
          helpText: "Optional for Clinic Admins: leave blank to manage stock under your Hospital Pharmacy directly.",
        },
        { name: "batch_no", label: "Batch Number", col: "col-md-6" },
        { name: "quntity", label: "Quantity", type: "number", required: true, defaultValue: 50, col: "col-md-4" },
        { name: "re_order_level", label: "Low Stock Alert Level", type: "number", defaultValue: 10, col: "col-md-4" },
        { name: "expiry_date", label: "Expiry Date", type: "date", required: true, col: "col-md-4" },
        { name: "purchase_price", label: "Purchase Price", type: "number", required: true, col: "col-md-4" },
        { name: "selling_price", label: "Selling Price", type: "number", required: true, col: "col-md-4" },
        { name: "is_inclusive_tax", label: "Inclusive Tax", type: "checkbox", defaultValue: 0, col: "col-md-4" },
        { name: "start_serial_no", label: "Start Serial No.", col: "col-md-6" },
        { name: "end_serial_no", label: "End Serial No.", col: "col-md-6" },
        { name: "note", label: "Notes / Storage Instructions", type: "textarea", col: "col-12" },
      ]}
      extraActions={[
        {
          label: "Add Stock",
          icon: "ph ph-plus-circle",
          className: "btn-outline-success",
          onClick: async (row, reload) => {
            const res = await Swal.fire({
              title: `Add Stock: ${row.name}`,
              input: "number",
              inputLabel: "Quantity to add",
              inputValue: 20,
              showCancelButton: true,
              confirmButtonColor: "#5670CC",
            });
            if (!res.isConfirmed || !res.value) return;
            const r = await fetch("/api/backend/crud/medicines", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ _action: "add_stock", id: row.id, quantity: Number(res.value) }),
            });
            const d = await r.json();
            if (d.status) {
              toast.success(d.message);
              reload();
            }
          },
        },
      ]}
    />
  );
}

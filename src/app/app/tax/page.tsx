"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function TaxPage() {
  return (
    <KiviCrudModule
      resource="taxes"
      title="Taxes"
      subtitle="Configure inclusive & exclusive service and pharmacy taxes"
      columns={[
        { key: "id", label: "ID" },
        { key: "title", label: "Tax Title" },
        { key: "value", label: "Value" },
        { key: "type", label: "Calc Type", type: "badge" },
        { key: "tax_type", label: "Tax Scope", type: "badge" },
        { key: "module_type", label: "Module", type: "badge" },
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
          name: "module_type",
          label: "Module",
          type: "select",
          defaultValue: "services",
          col: "col-md-4",
          options: [
            { value: "services", label: "Services" },
            { value: "pharma", label: "Pharma" },
          ],
        },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

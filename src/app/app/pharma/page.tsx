"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function PharmaStaffPage() {
  return (
    <KiviCrudModule
      resource="pharma"
      title="Pharma Staff"
      subtitle="Manage clinic pharmacists, dispensing accounts & commissions"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Pharmacist", render: (r) => `${r.first_name || ""} ${r.last_name || ""}`.trim() },
        { key: "email", label: "Email" },
        { key: "mobile", label: "Mobile" },
        { key: "gender", label: "Gender", type: "badge" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "first_name", label: "First Name", required: true, col: "col-md-6" },
        { name: "last_name", label: "Last Name", required: true, col: "col-md-6" },
        { name: "email", label: "Email", type: "email", required: true, col: "col-md-6" },
        { name: "mobile", label: "Phone", col: "col-md-6" },
        { name: "password", label: "Password (default 12345678)", type: "password", col: "col-md-6" },
        {
          name: "gender",
          label: "Gender",
          type: "select",
          col: "col-md-6",
          options: [
            { value: "male", label: "Male" },
            { value: "female", label: "Female" },
            { value: "other", label: "Other" },
          ],
        },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

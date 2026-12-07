"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function ReceptionistsAdminPage() {
  return (
    <KiviCrudModule
      resource="receptionists"
      title="Receptionists"
      subtitle="Manage clinic front-desk receptionists and access."
      columns={[
        { key: "id", label: "ID" },
        { key: "first_name", label: "Name", render: (r) => <strong>{String(r.first_name || "")} {String(r.last_name || "")}</strong> },
        { key: "email", label: "Email" },
        { key: "mobile", label: "Phone" },
        { key: "gender", label: "Gender", type: "badge" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "first_name", label: "First Name", required: true, col: "col-md-6" },
        { name: "last_name", label: "Last Name", required: true, col: "col-md-6" },
        { name: "email", label: "Email", type: "email", required: true, col: "col-md-6" },
        { name: "mobile", label: "Mobile", required: true, col: "col-md-6" },
        { name: "password", label: "Password", type: "password", col: "col-md-6" },
        { name: "clinic_id", label: "Assigned Clinic", type: "select", optionsResource: "clinics", required: true, col: "col-md-6" },
        { name: "gender", label: "Gender", type: "select", defaultValue: "female", options: [{ value: "male", label: "Male" }, { value: "female", label: "Female" }], col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

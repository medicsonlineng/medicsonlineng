"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function ClinicsAdminPage() {
  return (
    <KiviCrudModule
      resource="clinics"
      title="Clinics"
      subtitle="Manage clinics, contact info, specialties, slot intervals, and status."
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Clinic Name" },
        { key: "system_service_category", label: "Specialty", type: "badge" },
        { key: "contact_number", label: "Phone" },
        { key: "email", label: "Email" },
        { key: "address", label: "Address" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Clinic Name", required: true, col: "col-md-6" },
        { name: "system_service_category", label: "Specialty", col: "col-md-6" },
        { name: "email", label: "Email", type: "email", required: true, col: "col-md-6" },
        { name: "contact_number", label: "Contact Number", required: true, col: "col-md-6" },
        { name: "time_slot", label: "Time Slot (Min)", type: "number", defaultValue: 15, col: "col-md-4" },
        { name: "pincode", label: "Postal Code", col: "col-md-4" },
        { name: "vendor_id", label: "Clinic Admin", type: "select", optionsResource: "multivendors", col: "col-md-4" },
        { name: "address", label: "Address", type: "textarea", required: true },
        { name: "description", label: "Description", type: "textarea" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        {
          label: "View Public Page",
          icon: "ph ph-arrow-square-out",
          href: (row) => `/clinic-details/${row.id}`,
        },
      ]}
    />
  );
}

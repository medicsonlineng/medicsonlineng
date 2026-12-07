"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function SpecializationsPage() {
  return (
    <KiviCrudModule
      resource="specializations"
      title="Specializations"
      subtitle="Manage medical specialties assigned to clinics and doctors."
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Specialization" },
        { key: "slug", label: "Slug" },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Name", required: true, col: "col-md-6" },
        { name: "slug", label: "Slug", col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

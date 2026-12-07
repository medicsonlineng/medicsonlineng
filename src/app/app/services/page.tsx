"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { useApp } from "@/components/providers/AppProvider";

export default function ServicesAdminPage() {
  const { formatCurrency } = useApp();
  return (
    <KiviCrudModule
      resource="services"
      title="Clinic Services"
      subtitle="Manage medical services, charges, telemed flag, inclusive tax, discounts, and advance payments."
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Service Name" },
        { key: "charges", label: "Charges", render: (r) => <strong className="text-primary">{formatCurrency(Number(r.charges || 0))}</strong> },
        { key: "duration_min", label: "Duration", render: (r) => `${r.duration_min || 30} min` },
        { key: "type", label: "Type", type: "badge" },
        { key: "is_video_consultancy", label: "Video", render: (r) => (Number(r.is_video_consultancy) === 1 ? <span className="badge bg-success">Telemed</span> : <span className="badge bg-light text-dark">In-Clinic</span>) },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Service Name", required: true, col: "col-md-6" },
        { name: "system_service_id", label: "System Service (Optional)", type: "select", optionsResource: "system-services", col: "col-md-6" },
        { name: "category_id", label: "Category", type: "select", optionsResource: "categories", required: true, col: "col-md-6" },
        { name: "file_url", label: "Service Image", type: "file", col: "col-md-6" },
        { name: "charges", label: "Charges", type: "number", required: true, col: "col-md-4" },
        { name: "duration_min", label: "Duration (Minutes)", type: "number", defaultValue: 30, col: "col-md-4" },
        { name: "type", label: "Consultation Type", type: "select", defaultValue: "in_clinic", options: [{ value: "in_clinic", label: "In-Clinic" }, { value: "online", label: "Online (Telemed)" }], col: "col-md-4" },
        { name: "discount", label: "Enable Discount", type: "checkbox", defaultValue: 0, col: "col-md-4" },
        { name: "discount_type", label: "Discount Type", type: "select", options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed" }], col: "col-md-4" },
        { name: "discount_value", label: "Discount Value", type: "number", defaultValue: 0, col: "col-md-4" },
        { name: "is_video_consultancy", label: "Video Consultancy (Zoom/Meet)", type: "checkbox", defaultValue: 0, col: "col-md-4" },
        { name: "is_inclusive_tax", label: "Inclusive Tax", type: "checkbox", defaultValue: 0, col: "col-md-4" },
        { name: "is_enable_advance_payment", label: "Enable Advance Payment", type: "checkbox", defaultValue: 0, col: "col-md-4" },
        { name: "advance_payment_amount", label: "Advance Payment (%)", type: "number", defaultValue: 0, col: "col-md-6" },
        { name: "clinic_id", label: "Assign Clinic", type: "select", optionsResource: "clinics", col: "col-md-6" },
        { name: "doctor_id", label: "Assign Doctor", type: "select", optionsResource: "doctors", col: "col-md-6" },
        { name: "description", label: "Description", type: "textarea" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

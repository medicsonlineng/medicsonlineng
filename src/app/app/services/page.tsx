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
      quickFilterSelects={[
        {
          name: "type",
          label: "All Service Types",
          options: [
            { value: "in_clinic", label: "In-Clinic" },
            { value: "online", label: "Online (Telemed)" },
          ],
        },
      ]}
      advanceFilters={[
        { name: "category_id", label: "Category", type: "select", optionsResource: "parent-categories", optionLabelKey: "name" },
        { name: "subcategory_id", label: "Sub Category", type: "select", optionsResource: "categories", optionLabelKey: "name", dependsOn: "category_id", filterKey: "parent_id" },
        { name: "clinic_id", label: "Clinic", type: "select", optionsResource: "clinics" },
        { name: "doctor_id", label: "Doctor", type: "select", optionsResource: "doctors" },
        { name: "vendor_id", label: "Clinic Admin", type: "select", optionsResource: "multivendors" },
        {
          name: "price_range",
          label: "Price Range",
          type: "select",
          options: [
            { value: "0-5000", label: "0 - 5,000" },
            { value: "5000-20000", label: "5,000 - 20,000" },
            { value: "20000-50000", label: "20,000 - 50,000" },
            { value: "50000+", label: "50,000+" },
          ],
        },
        {
          name: "is_video_consultancy",
          label: "Video Consultancy",
          type: "select",
          options: [
            { value: "1", label: "Telemed Enabled" },
            { value: "0", label: "In-Clinic Only" },
          ],
        },
      ]}
      columns={[
        { key: "id", label: "ID" },
        {
          key: "name",
          label: "Service Name",
          render: (r) => (
            <div className="d-flex align-items-center gap-2">
              {Boolean(r.file_url) && (
                <img
                  src={String(r.file_url)}
                  alt={String(r.name || "")}
                  width={36}
                  height={36}
                  className="rounded-circle object-fit-cover flex-shrink-0"
                />
              )}
              <span className="fw-semibold">{String(r.name || "")}</span>
            </div>
          ),
        },
        {
          key: "charges",
          label: "Charges",
          render: (r) => (
            <div>
              <strong className="text-primary">{formatCurrency(Number(r.charges || 0))}</strong>
              {Number(r.is_inclusive_tax) === 1 && (
                <div className="mt-1">
                  <span className="badge bg-success-subtle text-success" style={{ fontSize: 10 }}>
                    Incl. Tax +{formatCurrency(Number(r.inclusive_tax_price || 0))}
                  </span>
                </div>
              )}
            </div>
          ),
        },
        { key: "duration_min", label: "Duration", render: (r) => `${r.duration_min || 30} min` },
        {
          key: "category_name",
          label: "Category",
          render: (r) =>
            r.category_name ? (
              <span className="badge bg-info-subtle text-info">{String(r.category_name)}</span>
            ) : (
              <span className="text-muted small">-</span>
            ),
        },
        {
          key: "clinic_names",
          label: "Assigned Clinic(s)",
          render: (r) => {
            const list = Array.isArray(r.clinic_names)
              ? (r.clinic_names as string[])
              : r.clinic_name
              ? [String(r.clinic_name)]
              : [];
            return list.length > 0 ? (
              <div className="d-flex flex-wrap gap-1">
                {list.map((c) => (
                  <span key={c} className="badge bg-primary-subtle text-primary">
                    {c}
                  </span>
                ))}
              </div>
            ) : (
              <span className="badge bg-secondary-subtle text-secondary">Unassigned</span>
            );
          },
        },
        {
          key: "vendor_name",
          label: "Clinic Admin",
          render: (r) => (
            <span className="small fw-medium">{String(r.vendor_name || "-")}</span>
          ),
        },
        {
          key: "doctor_count",
          label: "Doctors",
          render: (r) => (
            <span className="badge bg-secondary-subtle text-secondary">
              {Number(r.doctor_count || 0)}
            </span>
          ),
        },
        { key: "is_video_consultancy", label: "Mode", render: (r) => (Number(r.is_video_consultancy) === 1 ? <span className="badge bg-success">Telemed</span> : <span className="badge bg-body-secondary text-body">In-Clinic</span>) },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Service Name", required: true, col: "col-md-6" },
        { name: "system_service_id", label: "System Service (Optional)", type: "select", optionsResource: "system-services", col: "col-md-6" },
        { name: "category_id", label: "Category", type: "select", optionsResource: "categories", required: true, col: "col-md-6" },
        { name: "vendor_id", label: "Clinic Admin", type: "select", optionsResource: "multivendors", col: "col-md-6" },
        { name: "file_url", label: "Service Image", type: "file", col: "col-md-6" },
        { name: "charges", label: "Charges", type: "number", required: true, col: "col-md-3" },
        { name: "duration_min", label: "Duration (Minutes)", type: "number", defaultValue: 30, col: "col-md-3" },
        { name: "type", label: "Consultation Type", type: "select", defaultValue: "in_clinic", options: [{ value: "in_clinic", label: "In-Clinic" }, { value: "online", label: "Online (Telemed)" }], col: "col-md-6" },
        { name: "clinic_ids", label: "Assign Clinic(s)", type: "multiselect", optionsResource: "clinics", required: true, col: "col-md-6" },
        { name: "doctor_id", label: "Assign Doctor", type: "select", optionsResource: "doctors", col: "col-md-6" },
        { name: "discount", label: "Enable Discount", type: "checkbox", defaultValue: 0, col: "col-md-4" },
        { name: "discount_type", label: "Discount Type", type: "select", options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed" }], col: "col-md-4" },
        { name: "discount_value", label: "Discount Value", type: "number", defaultValue: 0, col: "col-md-4" },
        { name: "is_video_consultancy", label: "Video Consultancy (Zoom/Meet)", type: "checkbox", defaultValue: 0, col: "col-md-4" },
        { name: "is_inclusive_tax", label: "Inclusive Tax", type: "checkbox", defaultValue: 0, col: "col-md-4" },
        { name: "is_enable_advance_payment", label: "Enable Advance Payment", type: "checkbox", defaultValue: 0, col: "col-md-4" },
        { name: "advance_payment_amount", label: "Advance Payment (%)", type: "number", defaultValue: 0, col: "col-md-6" },
        { name: "description", label: "Description", type: "textarea", col: "col-12" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

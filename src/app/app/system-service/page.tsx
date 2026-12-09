"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function SystemServicesPage() {
  return (
    <KiviCrudModule
      resource="system-services"
      title="System Services"
      subtitle="Master catalog of approved multi-vendor system services."
      advanceFilters={[
        { name: "category_id", label: "Category / Specialization", type: "select", optionsResource: "specializations", optionLabelKey: "name" },
        {
          name: "type",
          label: "Type",
          type: "select",
          options: [
            { value: "in_clinic", label: "In-Clinic" },
            { value: "online", label: "Online" },
          ],
        },
        {
          name: "featured",
          label: "Featured",
          type: "select",
          options: [
            { value: "1", label: "Featured Only" },
            { value: "0", label: "Standard" },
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
                  className="rounded-pill object-fit-cover flex-shrink-0 border"
                />
              )}
              <span className="fw-semibold">{String(r.name || "")}</span>
            </div>
          ),
        },
        { key: "category_name", label: "Category" },
        { key: "type", label: "Type", type: "badge" },
        {
          key: "featured",
          label: "Featured",
          render: (r) =>
            Number(r.featured) === 1 ? (
              <span className="badge bg-success-subtle text-success">Yes</span>
            ) : (
              <span className="badge bg-secondary-subtle text-secondary">No</span>
            ),
        },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Service Name", required: true, col: "col-md-6" },
        { name: "category_id", label: "Category / Specialization", type: "select", optionsResource: "specializations", col: "col-md-6" },
        { name: "type", label: "Type", type: "select", options: [{ value: "in_clinic", label: "In-Clinic" }, { value: "online", label: "Online" }], defaultValue: "in_clinic", col: "col-md-6" },
        { name: "featured", label: "Featured", type: "checkbox", defaultValue: 0, col: "col-md-6" },
        { name: "file_url", label: "Service Image", type: "file", col: "col-md-12" },
        { name: "description", label: "Description", type: "textarea" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

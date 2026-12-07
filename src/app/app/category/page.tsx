"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function CategoriesAdminPage() {
  return (
    <KiviCrudModule
      resource="categories"
      title="Clinic Categories"
      subtitle="Manage medical categories and sub-categories."
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Category Name" },
        { key: "slug", label: "Slug" },
        { key: "featured", label: "Featured", render: (r) => (Number(r.featured) === 1 ? <span className="badge bg-success">Yes</span> : <span className="badge bg-light text-dark">No</span>) },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Category Name", required: true, col: "col-md-6" },
        { name: "slug", label: "Slug", col: "col-md-6" },
        { name: "parent_id", label: "Parent Category", type: "select", optionsResource: "categories", col: "col-md-6" },
        { name: "featured", label: "Featured", type: "checkbox", defaultValue: 0, col: "col-md-6" },
        { name: "file_url", label: "Category Image", type: "file", col: "col-md-12" },
        { name: "description", label: "Description", type: "textarea" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

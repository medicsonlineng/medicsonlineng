"use client";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function MultiVendorsAdminPage() {
  const verifyVendor = async (row: Record<string, unknown>, reload: () => void) => {
    const res = await fetch("/api/backend/crud/multivendors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "verify_user", id: row.id }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); }
  };

  return (
    <KiviCrudModule
      resource="multivendors"
      title="Clinic Admins (Multi-Vendors)"
      subtitle="Manage independent clinic administrators and multi-vendor accounts."
      columns={[
        { key: "id", label: "ID" },
        { key: "first_name", label: "Clinic Admin", render: (r) => <strong>{String(r.first_name || "")} {String(r.last_name || "")}</strong> },
        { key: "email", label: "Email" },
        { key: "mobile", label: "Mobile" },
        { key: "email_verified_at", label: "Verified", render: (r) => (r.email_verified_at ? <span className="badge bg-success">Verified</span> : <span className="badge bg-warning text-dark">Pending</span>) },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "first_name", label: "First Name", required: true, col: "col-md-6" },
        { name: "last_name", label: "Last Name", required: true, col: "col-md-6" },
        { name: "email", label: "Email", type: "email", required: true, col: "col-md-6" },
        { name: "mobile", label: "Mobile", required: true, col: "col-md-6" },
        { name: "password", label: "Password", type: "password", col: "col-md-6" },
        { name: "gender", label: "Gender", type: "select", defaultValue: "male", options: [{ value: "male", label: "Male" }, { value: "female", label: "Female" }], col: "col-md-6" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        { label: "Verify Vendor", icon: "ph ph-check-circle", className: "btn-outline-success", onClick: verifyVendor },
      ]}
    />
  );
}

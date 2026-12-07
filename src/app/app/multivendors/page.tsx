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
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  const toggleBan = async (row: Record<string, unknown>, reload: () => void) => {
    const res = await fetch("/api/backend/crud/multivendors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "toggle_ban", id: row.id, is_banned: Number(row.is_banned) === 1 ? 0 : 1 }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  const changePwd = async (row: Record<string, unknown>, reload: () => void) => {
    const pwd = window.prompt(`New password for ${row.first_name} (min 8 chars):`);
    if (!pwd) return;
    const res = await fetch("/api/backend/crud/multivendors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "change_password", id: row.id, password: pwd }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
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
        { key: "is_banned", label: "Access", render: (r) => (Number(r.is_banned) === 1 ? <span className="badge bg-danger">Blocked</span> : <span className="badge bg-success-subtle text-success">Allowed</span>) },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "first_name", label: "First Name", required: true, col: "col-md-6" },
        { name: "last_name", label: "Last Name", required: true, col: "col-md-6" },
        { name: "email", label: "Email", type: "email", required: true, col: "col-md-6" },
        { name: "mobile", label: "Mobile", required: true, col: "col-md-6" },
        { name: "password", label: "Password", type: "password", col: "col-md-6" },
        { name: "date_of_birth", label: "Date of Birth", type: "date", col: "col-md-6" },
        { name: "gender", label: "Gender", type: "select", defaultValue: "male", options: [{ value: "male", label: "Male" }, { value: "female", label: "Female" }], col: "col-md-6" },
        { name: "clinic_id", label: "Assign Primary Clinic (Optional)", type: "select", optionsResource: "clinics", col: "col-md-6" },
        { name: "commission_id", label: "Commission Plan", type: "select", optionsResource: "commissions", optionLabelKey: "title", col: "col-md-6" },
        { name: "file_url", label: "Profile Photo", type: "file", col: "col-md-6" },
        { name: "country", label: "Country", type: "select", optionsResource: "countries", col: "col-md-4" },
        { name: "state", label: "State", type: "select", optionsResource: "states", dependsOn: "country", filterKey: "country_id", col: "col-md-4" },
        { name: "city", label: "City", type: "select", optionsResource: "cities", dependsOn: "state", filterKey: "state_id", col: "col-md-4" },
        { name: "address", label: "Address", type: "textarea", col: "col-12" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        { label: "Verify Vendor", icon: "ph ph-check-circle", className: "btn-outline-success", onClick: verifyVendor },
        { label: "Block / Unblock", icon: "ph ph-prohibit", className: "btn-outline-secondary", onClick: toggleBan },
        { label: "Change Password", icon: "ph ph-key", className: "btn-outline-warning", onClick: changePwd },
      ]}
    />
  );
}

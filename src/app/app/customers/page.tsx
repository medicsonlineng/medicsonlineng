"use client";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { UserCell } from "@/components/backend/UserCell";

export default function CustomersAdminPage() {
  const verifyUser = async (row: Record<string, unknown>, reload: () => void) => {
    const res = await fetch("/api/backend/crud/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "verify_user", id: row.id }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  const toggleBan = async (row: Record<string, unknown>, reload: () => void) => {
    const res = await fetch("/api/backend/crud/customers", {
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
    const res = await fetch("/api/backend/crud/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "change_password", id: row.id, password: pwd }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  return (
    <KiviCrudModule
      resource="customers"
      title="Patients"
      subtitle="Manage patient accounts, profile photos, appointments, wallets, and family members."
      advanceFilters={[
        {
          name: "gender",
          label: "Gender",
          type: "select",
          options: [
            { value: "male", label: "Male" },
            { value: "female", label: "Female" },
            { value: "other", label: "Other" },
          ],
        },
        {
          name: "email_verified",
          label: "Verification Status",
          type: "select",
          options: [
            { value: "1", label: "Verified" },
            { value: "0", label: "Pending Verification" },
          ],
        },
        {
          name: "is_banned",
          label: "Blocked",
          type: "select",
          options: [
            { value: "1", label: "Yes (Blocked)" },
            { value: "0", label: "No (Allowed)" },
          ],
        },
      ]}
      columns={[
        { key: "id", label: "ID" },
        {
          key: "first_name",
          label: "Patient",
          render: (r) => (
            <UserCell
              name={`${String(r.first_name || "")} ${String(r.last_name || "")}`.trim() || `Patient #${r.id}`}
              email={String(r.email || "--")}
              image={String(r.profile_image || "")}
              href={`/app/customers/patient_detail/${r.id}`}
            />
          ),
        },
        { key: "mobile", label: "Phone" },
        { key: "gender", label: "Gender", type: "badge" },
        { key: "date_of_birth", label: "DOB" },
        {
          key: "email_verified_at",
          label: "Verified",
          render: (r) =>
            r.email_verified_at ? (
              <span className="badge bg-success-subtle text-success">Verified</span>
            ) : (
              <span className="badge bg-warning-subtle text-warning">Pending</span>
            ),
        },
        {
          key: "is_banned",
          label: "Access",
          render: (r) =>
            Number(r.is_banned) === 1 ? (
              <span className="badge bg-danger-subtle text-danger">Blocked</span>
            ) : (
              <span className="badge bg-success-subtle text-success">Allowed</span>
            ),
        },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "first_name", label: "First Name", required: true, col: "col-md-6" },
        { name: "last_name", label: "Last Name", required: true, col: "col-md-6" },
        { name: "email", label: "Email", type: "email", required: true, col: "col-md-6" },
        { name: "mobile", label: "Mobile", required: true, col: "col-md-6" },
        { name: "password", label: "Password", type: "password", col: "col-md-6" },
        { name: "date_of_birth", label: "Date of Birth", type: "date", col: "col-md-6" },
        { name: "gender", label: "Gender", type: "select", defaultValue: "male", options: [{ value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "other", label: "Other" }], col: "col-md-6" },
        { name: "file_url", label: "Profile Photo", type: "file", col: "col-md-6" },
        { name: "address", label: "Address & Map Pin", type: "location_map", mapHeight: 200, col: "col-12" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        { label: "Patient Detail", icon: "ph ph-eye", className: "btn-info-subtle", href: (r) => `/app/customers/patient_detail/${r.id}` },
        { label: "Verify Patient", icon: "ph ph-check-circle", className: "btn-outline-success", onClick: verifyUser },
        { label: "Block / Unblock", icon: "ph ph-prohibit", className: "btn-primary-subtle", onClick: toggleBan },
        { label: "Change Password", icon: "ph ph-key", className: "btn-outline-warning", onClick: changePwd },
      ]}
    />
  );
}

"use client";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { UserCell } from "@/components/backend/UserCell";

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
            { value: "0", label: "Not Verified" },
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
          label: "Clinic Admin",
          render: (r) => (
            <UserCell
              name={`${String(r.first_name || "")} ${String(r.last_name || "")}`.trim()}
              email={String(r.email || "--")}
              image={String(r.profile_image || "")}
            />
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
        { key: "mobile", label: "Mobile" },
        { key: "gender", label: "Gender", type: "badge" },
        {
          key: "location",
          label: "Location",
          render: (r) => {
            const loc = [r.city_name, r.state_name, r.country_name].filter(Boolean).join(", ");
            return <span className="small text-muted">{loc || "Nigeria"}</span>;
          },
        },
        {
          key: "commission_model",
          label: "Commission Share",
          render: () => <span className="badge bg-info-subtle text-info">Residual Profit Share + Beds</span>,
        },
        {
          key: "email_verified_at",
          label: "Verified",
          render: (r, helpers) =>
            r.email_verified_at ? (
              <span className="badge bg-success-subtle text-success">Verified</span>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-warning fw-semibold px-2 py-0"
                onClick={() => helpers && verifyVendor(r, helpers.reload)}
                title="Verify partner account and activate pending clinics"
              >
                Verify
              </button>
            ),
        },
        { key: "is_banned", label: "Access", render: (r) => (Number(r.is_banned) === 1 ? <span className="badge bg-danger-subtle text-danger">Blocked</span> : <span className="badge bg-success-subtle text-success">Allowed</span>) },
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
        { name: "clinic_ids", label: "Assign Hospital(s)", type: "multiselect", optionsResource: "clinics", col: "col-md-6" },
        { name: "file_url", label: "Profile Photo", type: "file", col: "col-md-6" },
        { name: "country", label: "Country", type: "select", optionsResource: "countries", defaultValue: 160, col: "col-md-4" },
        { name: "state", label: "State", type: "select", optionsResource: "states", dependsOn: "country", filterKey: "country_id", col: "col-md-4" },
        { name: "city", label: "City", type: "select", optionsResource: "cities", dependsOn: "state", filterKey: "state_id", col: "col-md-4" },
        {
          name: "address",
          label: "Address & Map Location",
          type: "location_map",
          countryField: "country",
          stateField: "state",
          cityField: "city",
          latField: "latitude",
          lngField: "longitude",
          mapHeight: 210,
          col: "col-12",
        },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        { label: "Verify Vendor", icon: "ph ph-check-circle", className: "btn-outline-success", onClick: verifyVendor },
        { label: "Block / Unblock", icon: "ph ph-prohibit", className: "btn-primary-subtle", onClick: toggleBan },
        { label: "Change Password", icon: "ph ph-key", className: "btn-outline-warning", onClick: changePwd },
      ]}
    />
  );
}

"use client";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { UserCell } from "@/components/backend/UserCell";

export default function DoctorsAdminPage() {
  const changePwd = async (row: Record<string, unknown>, reload: () => void) => {
    const pwd = window.prompt(`Enter new password for Dr. ${row.first_name} (min 8 chars):`);
    if (!pwd) return;
    const res = await fetch("/api/backend/crud/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "change_password", id: row.id, password: pwd }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  const verifyUser = async (row: Record<string, unknown>, reload: () => void) => {
    const res = await fetch("/api/backend/crud/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "verify_user", id: row.id }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); }
  };

  const toggleBan = async (row: Record<string, unknown>, reload: () => void) => {
    const res = await fetch("/api/backend/crud/doctors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "toggle_ban", id: row.id, is_banned: Number(row.is_banned) === 1 ? 0 : 1 }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  return (
    <KiviCrudModule
      resource="doctors"
      title="Doctors"
      subtitle="Manage medical practitioners, clinic assignments, verification, and passwords."
      advanceFilters={[
        { name: "clinic_id", label: "Assigned Clinic", type: "select", optionsResource: "clinics" },
        { name: "vendor_id", label: "Clinic Admin", type: "select", optionsResource: "multivendors" },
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
          label: "Doctor",
          render: (r) => (
            <UserCell
              name={`Dr. ${String(r.first_name || "")} ${String(r.last_name || "")}`.trim()}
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
        {
          key: "commission_names",
          label: "Commission Plan(s)",
          render: (r) => {
            const list = Array.isArray(r.commission_names) ? (r.commission_names as string[]) : [];
            return list.length > 0 ? (
              <div className="d-flex flex-wrap gap-1">
                {list.map((c) => (
                  <span key={c} className="badge bg-info-subtle text-info">
                    {c}
                  </span>
                ))}
              </div>
            ) : (
              <span className="badge bg-warning-subtle text-warning">None Assigned</span>
            );
          },
        },
        { key: "vendor_name", label: "Clinic Admin" },
        { key: "mobile", label: "Mobile" },
        { key: "gender", label: "Gender", type: "badge" },
        {
          key: "google_meet_connected",
          label: "Google Meet",
          render: (r) =>
            r.google_meet_connected ? (
              <span className="badge bg-success-subtle text-success">
                <i className="ph ph-video-camera me-1" /> Connected
              </span>
            ) : (
              <span className="badge bg-secondary-subtle text-secondary">Not Synced</span>
            ),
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
                onClick={() => helpers && verifyUser(r, helpers.reload)}
                title="Verify doctor account"
              >
                Verify
              </button>
            ),
        },
        { key: "status", label: "Status", type: "status" },
      ]}
      fields={[
        { name: "first_name", label: "First Name", required: true, col: "col-md-6" },
        { name: "last_name", label: "Last Name", required: true, col: "col-md-6" },
        { name: "email", label: "Email", type: "email", required: true, col: "col-md-6" },
        {
          name: "google_meet_invite_email",
          label: "Consultation Gmail (for Meet Invites, Optional)",
          type: "email",
          col: "col-md-6",
          helpText: "Optional personal Gmail invited to Admin-generated Google Meet rooms if the doctor uses a different email in Chrome.",
        },
        { name: "mobile", label: "Mobile", required: true, col: "col-md-6" },
        { name: "password", label: "Password (blank = unchanged)", type: "password", col: "col-md-6" },
        { name: "date_of_birth", label: "Date of Birth", type: "date", col: "col-md-6" },
        { name: "gender", label: "Gender", type: "select", defaultValue: "male", options: [{ value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "other", label: "Other" }], col: "col-md-6" },
        { name: "clinic_id", label: "Assign Clinic", type: "select", optionsResource: "clinics", required: true, col: "col-md-6" },
        {
          name: "commission_ids",
          label: "Commission Plan(s)",
          type: "multiselect",
          optionsResource: "doctor-commissions",
          optionLabelKey: "title",
          col: "col-md-6",
          helpText:
            "Applies when the assigned clinic is set to \"Follow Each Doctor's Own Commission Rate\". If the clinic uses a Clinic-Wide Override or Salaried Staff (0%), the clinic's policy overrides this.",
        },
        { name: "vendor_id", label: "Clinic Admin (Optional)", type: "select", optionsResource: "multivendors", col: "col-md-6" },
        { name: "experience", label: "Experience / Qualification", col: "col-md-6" },
        { name: "Signature", label: "Signature / License Title", col: "col-md-6" },
        { name: "file_url", label: "Profile Photo", type: "file", col: "col-md-12" },
        { name: "address", label: "Address & Map Pin", type: "location_map", mapHeight: 200, col: "col-12" },
        { name: "description", label: "About Doctor", type: "textarea" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        { label: "Verify Doctor", icon: "ph ph-check-circle", className: "btn-outline-success", onClick: verifyUser },
        { label: "Block / Unblock", icon: "ph ph-prohibit", className: "btn-primary-subtle", onClick: toggleBan },
        { label: "Change Password", icon: "ph ph-key", className: "btn-outline-warning", onClick: changePwd },
      ]}
    />
  );
}

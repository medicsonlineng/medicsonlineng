"use client";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { UserCell } from "@/components/backend/UserCell";

export default function ReceptionistsAdminPage() {
  const verifyRec = async (row: Record<string, unknown>, reload: () => void) => {
    const res = await fetch("/api/backend/crud/receptionists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "verify_user", id: row.id }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  const changePwd = async (row: Record<string, unknown>, reload: () => void) => {
    const pwd = window.prompt(`New password for ${row.first_name} (min 8 chars):`);
    if (!pwd) return;
    const res = await fetch("/api/backend/crud/receptionists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "change_password", id: row.id, password: pwd }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  return (
    <KiviCrudModule
      resource="receptionists"
      title="Receptionists"
      subtitle="Manage clinic front-desk receptionists and access."
      advanceFilters={[
        { name: "clinic_id", label: "Assigned Clinic", type: "select", optionsResource: "clinics" },
        {
          name: "gender",
          label: "Gender",
          type: "select",
          options: [
            { value: "male", label: "Male" },
            { value: "female", label: "Female" },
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
      ]}
      columns={[
        { key: "id", label: "ID" },
        {
          key: "first_name",
          label: "Receptionist",
          render: (r) => (
            <UserCell
              name={`${String(r.first_name || "")} ${String(r.last_name || "")}`.trim()}
              email={String(r.email || "--")}
              image={String(r.profile_image || "")}
            />
          ),
        },
        { key: "clinic_name", label: "Assigned Clinic" },
        { key: "mobile", label: "Phone" },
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
                onClick={() => helpers && verifyRec(r, helpers.reload)}
                title="Verify receptionist account"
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
        { name: "mobile", label: "Mobile", required: true, col: "col-md-6" },
        { name: "password", label: "Password", type: "password", col: "col-md-6" },
        { name: "date_of_birth", label: "Date of Birth", type: "date", col: "col-md-6" },
        { name: "clinic_id", label: "Assigned Clinic", type: "select", optionsResource: "clinics", required: true, col: "col-md-6" },
        { name: "gender", label: "Gender", type: "select", defaultValue: "female", options: [{ value: "male", label: "Male" }, { value: "female", label: "Female" }], col: "col-md-6" },
        { name: "file_url", label: "Profile Photo", type: "file", col: "col-md-12" },
        { name: "address", label: "Address & Map Pin", type: "location_map", mapHeight: 200, col: "col-12" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        { label: "Verify Receptionist", icon: "ph ph-check-circle", className: "btn-outline-success", onClick: verifyRec },
        { label: "Change Password", icon: "ph ph-key", className: "btn-outline-warning", onClick: changePwd },
      ]}
    />
  );
}

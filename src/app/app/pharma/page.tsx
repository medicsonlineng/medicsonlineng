"use client";

import React from "react";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { UserCell } from "@/components/backend/UserCell";

export default function PharmaStaffPage() {
  const verifyPharma = async (row: Record<string, unknown>, reload: () => void) => {
    const res = await fetch("/api/backend/crud/pharma", {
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
    const res = await fetch("/api/backend/crud/pharma", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "change_password", id: row.id, password: pwd }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  return (
    <KiviCrudModule
      resource="pharma"
      title="Pharma Staff"
      subtitle="Manage clinic pharmacists, dispensing accounts & commissions"
      advanceFilters={[
        { name: "clinic_id", label: "Assigned Clinic", type: "select", optionsResource: "clinics" },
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
            { value: "0", label: "Pending" },
          ],
        },
      ]}
      columns={[
        { key: "id", label: "ID" },
        {
          key: "name",
          label: "Pharmacist",
          render: (r) => (
            <UserCell
              name={`${String(r.first_name || "")} ${String(r.last_name || "")}`.trim()}
              email={String(r.email || "--")}
              image={String(r.profile_image || "")}
            />
          ),
        },
        { key: "clinic_name", label: "Assigned Clinic" },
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
        { key: "mobile", label: "Mobile" },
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
                onClick={() => helpers && verifyPharma(r, helpers.reload)}
                title="Verify pharmacist account"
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
        { name: "mobile", label: "Phone", required: true, col: "col-md-6" },
        { name: "password", label: "Password (default 12345678)", type: "password", col: "col-md-6" },
        { name: "date_of_birth", label: "Date of Birth", type: "date", col: "col-md-6" },
        { name: "clinic_id", label: "Assign Clinic", type: "select", optionsResource: "clinics", required: true, col: "col-md-6" },
        { name: "commission_ids", label: "Commission Plan(s)", type: "multiselect", optionsResource: "pharma-commissions", optionLabelKey: "title", col: "col-md-6" },
        {
          name: "gender",
          label: "Gender",
          type: "select",
          defaultValue: "male",
          col: "col-md-6",
          options: [
            { value: "male", label: "Male" },
            { value: "female", label: "Female" },
            { value: "other", label: "Other" },
          ],
        },
        { name: "file_url", label: "Profile Photo", type: "file", col: "col-md-6" },
        { name: "address", label: "Address & Map Pin", type: "location_map", mapHeight: 200, col: "col-12" },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
      extraActions={[
        { label: "Verify Pharmacist", icon: "ph ph-check-circle", className: "btn-outline-success", onClick: verifyPharma },
        { label: "Change Password", icon: "ph ph-key", className: "btn-outline-warning", onClick: changePwd },
      ]}
    />
  );
}

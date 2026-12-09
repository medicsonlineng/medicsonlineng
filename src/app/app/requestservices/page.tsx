"use client";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { useApp } from "@/components/providers/AppProvider";

export default function RequestServicesAdminPage() {
  const { hasRole } = useApp();
  const isSuperAdmin = hasRole(["admin", "demo_admin"]);

  const act = async (action: string, row: Record<string, unknown>, reload: () => void) => {
    const res = await fetch("/api/backend/crud/requestservices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: action, id: row.id }),
    });
    const d = await res.json();
    if (d.status) { toast.success(d.message); reload(); } else toast.error(d.message);
  };

  return (
    <KiviCrudModule
      resource="requestservices"
      title="Service Requests"
      subtitle={
        isSuperAdmin
          ? "Approve or decline new medical services requested by clinic vendors."
          : "Request new master medical services for your clinics (pending Super Admin approval)."
      }
      showStatusFilter={false}
      quickFilterSelects={[
        {
          name: "is_status",
          label: "All Review Status",
          options: [
            { value: "pending", label: "Pending" },
            { value: "accept", label: "Accepted" },
            { value: "decline", label: "Declined" },
          ],
        },
        {
          name: "type",
          label: "All Types",
          options: [
            { value: "in_clinic", label: "In-Clinic" },
            { value: "online", label: "Online" },
          ],
        },
      ]}
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Requested Service" },
        { key: "type", label: "Type", type: "badge" },
        { key: "is_status", label: "Review Status", render: (r) => <span className={`badge ${r.is_status === "accept" ? "bg-success" : r.is_status === "decline" ? "bg-danger" : "bg-warning text-dark"}`}>{String(r.is_status || "pending")}</span> },
        { key: "description", label: "Description" },
      ]}
      fields={[
        { name: "name", label: "Service Name", required: true },
        { name: "type", label: "Type", type: "select", defaultValue: "in_clinic", options: [{ value: "in_clinic", label: "In-Clinic" }, { value: "online", label: "Online" }] },
        { name: "description", label: "Description", type: "textarea" },
      ]}
      extraActions={
        isSuperAdmin
          ? [
              { label: "Approve", icon: "ph ph-check", className: "btn-outline-success", onClick: (r, rl) => act("approve_request", r, rl) },
              { label: "Decline", icon: "ph ph-x", className: "btn-outline-danger", onClick: (r, rl) => act("decline_request", r, rl) },
            ]
          : []
      }
    />
  );
}

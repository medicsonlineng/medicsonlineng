"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";

interface DeptOpt {
  _id: string;
  name: string;
}

interface BranchRow {
  _id: string;
  uuid: string;
  name: string;
  status: boolean;
  department_ids: DeptOpt[];
  createdAt: string;
}

export default function HospitalBranchPage() {
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [departments, setDepartments] = useState<DeptOpt[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [name, setName] = useState("");
  const [selectedDepts, setSelectedDepts] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<BranchRow | null>(null);

  const load = () => {
    Promise.all([
      fetch("/api/hospitals/branches").then((r) => r.json()),
      fetch("/api/hospitals/departments").then((r) => r.json()),
    ]).then(([bJson, dJson]) => {
      setBranches(bJson?.data?.branches || []);
      setDepartments(dJson?.data?.departments || []);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const toggleDept = (id: string) => {
    setSelectedDepts((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openCreate = () => {
    setEditing(null);
    setName("");
    setSelectedDepts([]);
    setFormOpen(true);
  };

  const openEdit = (b: BranchRow) => {
    setEditing(b);
    setName(b.name);
    setSelectedDepts((b.department_ids || []).map((d) => d._id));
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hospitals/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: editing ? "update" : "create",
        uuid: editing?.uuid,
        name,
        department_ids: selectedDepts,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || "Failed to save branch.");
      return;
    }
    toast.success(json?.message?.success?.[0] || "Saved!");
    setFormOpen(false);
    load();
  };

  const toggleStatus = async (uuid: string) => {
    const res = await fetch("/api/hospitals/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", uuid }),
    });
    if (res.ok) {
      toast.success("Branch status updated.");
      load();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/hospitals/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", uuid: deleteTarget.uuid }),
    });
    if (res.ok) {
      toast.success("Branch deleted.");
      setDeleteTarget(null);
      load();
    }
  };

  return (
    <div className="mt-10">
      {formOpen && (
        <div className="modal-dialog modal-lg mx-auto mb-4">
          <div className="modal-content p-4 bg-white rounded shadow-sm">
            <h4 className="mb-3">{editing ? "Edit Branch" : "Add Branch"}</h4>
            <form onSubmit={handleSave}>
              <div className="mb-3">
                <label className="form-label fw-semibold">Branch Name *</label>
                <input className="form--control" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Assign Departments *</label>
                <div className="d-flex flex-wrap gap-2">
                  {departments.map((d) => (
                    <label key={d._id} className="d-flex align-items-center gap-2 border rounded px-3 py-2" style={{ cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={selectedDepts.includes(d._id)}
                        onChange={() => toggleDept(d._id)}
                      />
                      <span>{d.name}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
                <button type="submit" className="btn--base">{editing ? "Update" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="table-wrapper">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h4 className="title mb-0">Hospital Branches</h4>
          <button type="button" className="btn--base" onClick={openCreate}>+ Add Branch</button>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Branch Name</th>
                <th>Departments</th>
                <th>Status</th>
                <th>Created At</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {branches.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-4">No branches added yet.</td></tr>
              ) : (
                branches.map((b) => (
                  <tr key={b._id}>
                    <td>{b.name}</td>
                    <td>{(b.department_ids || []).map((d) => d.name).join(", ")}</td>
                    <td>
                      <SlidingSwitch checked={b.status} onChange={() => toggleStatus(b.uuid)} />
                    </td>
                    <td>{new Date(b.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button type="button" className="btn btn-sm me-2 text-white" style={{ background: "linear-gradient(90.88deg, var(--primary-color) 0%, var(--secondary-color) 100%)" }} onClick={() => openEdit(b)}>
                        <i className="las la-pen" />
                      </button>
                      <button type="button" className="btn btn-sm text-white" style={{ background: "#dc3545" }} onClick={() => setDeleteTarget(b)}>
                        <i className="las la-trash" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Branch?"
        description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}

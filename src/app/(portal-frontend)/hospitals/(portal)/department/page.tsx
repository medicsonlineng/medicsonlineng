"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";

interface DeptRow {
  _id: string;
  uuid: string;
  name: string;
  description?: string;
  status: boolean;
  createdAt: string;
}

export default function HospitalDepartmentPage() {
  const [items, setItems] = useState<DeptRow[]>([]);
  const [editing, setEditing] = useState<DeptRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DeptRow | null>(null);

  const load = () => {
    fetch("/api/hospitals/departments")
      .then((r) => r.json())
      .then((j) => setItems(j?.data?.departments || []));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setFormOpen(true);
  };

  const openEdit = (d: DeptRow) => {
    setEditing(d);
    setName(d.name);
    setDescription(d.description || "");
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/hospitals/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: editing ? "update" : "create",
        uuid: editing?.uuid,
        name,
        description,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || "Failed to save.");
      return;
    }
    toast.success(json?.message?.success?.[0] || "Saved!");
    setFormOpen(false);
    load();
  };

  const toggleStatus = async (uuid: string) => {
    const res = await fetch("/api/hospitals/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", uuid }),
    });
    if (res.ok) {
      toast.success("Status updated.");
      load();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/hospitals/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", uuid: deleteTarget.uuid }),
    });
    if (res.ok) {
      toast.success("Department deleted.");
      setDeleteTarget(null);
      load();
    }
  };

  return (
    <div className="mt-10">
      {formOpen && (
        <div className="modal-dialog modal-lg mx-auto mb-4">
          <div className="modal-content p-4 bg-white rounded shadow-sm">
            <h4 className="mb-3">{editing ? "Edit Department" : "Add Department"}</h4>
            <form onSubmit={handleSave}>
              <div className="mb-3">
                <label className="form-label fw-semibold">Department Name *</label>
                <input className="form--control" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Description</label>
                <textarea className="form--control" value={description} onChange={(e) => setDescription(e.target.value)} />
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
          <h4 className="title mb-0">Hospital Departments</h4>
          <button type="button" className="btn--base" onClick={openCreate}>+ Add Department</button>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Created At</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={4} className="text-center py-4">No departments added yet.</td></tr>
              ) : (
                items.map((d) => (
                  <tr key={d._id}>
                    <td>{d.name}</td>
                    <td>
                      <SlidingSwitch checked={d.status} onChange={() => toggleStatus(d.uuid)} />
                    </td>
                    <td>{new Date(d.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button type="button" className="btn-edit btn btn-sm me-2 text-white" style={{ background: "linear-gradient(90.88deg, var(--primary-color) 0%, var(--secondary-color) 100%)" }} onClick={() => openEdit(d)}>
                        <i className="las la-pen" />
                      </button>
                      <button type="button" className="btn-cancel btn btn-sm text-white" style={{ background: "#dc3545" }} onClick={() => setDeleteTarget(d)}>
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
        title="Delete Department?"
        description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}

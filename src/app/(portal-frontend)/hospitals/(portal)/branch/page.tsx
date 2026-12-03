"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";
import AdminModal from "@/components/admin/AdminModal";
import { useI18n } from "@/components/shared/I18nContext";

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

const PAGE_SIZE = 10;

export default function HospitalBranchPage() {
  const { t } = useI18n();
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [departments, setDepartments] = useState<DeptOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [name, setName] = useState("");
  const [selectedDepts, setSelectedDepts] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BranchRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);

  const load = async () => {
    setLoading(true);
    try {
      const [bRes, dRes] = await Promise.all([
        fetch("/api/hospitals/branches"),
        fetch("/api/hospitals/departments?active=1"),
      ]);
      const [bJson, dJson] = await Promise.all([bRes.json(), dRes.json()]);
      if (!bRes.ok) {
        toast.error(bJson?.message?.error?.[0] || t("Failed to load branches."));
        return;
      }
      setBranches(bJson?.data?.branches || []);
      setDepartments(dJson?.data?.departments || []);
    } catch {
      toast.error(t("Network error while loading branches."));
    } finally {
      setLoading(false);
    }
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
    if (selectedDepts.length === 0) {
      toast.error(t("Please select at least one department."));
      return;
    }
    setSaving(true);
    try {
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
        toast.error(json?.message?.error?.[0] || t("Failed to save branch."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Saved!"));
      setFormOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (uuid: string) => {
    const res = await fetch("/api/hospitals/branches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", uuid }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || t("Failed to update branch status."));
      return;
    }
    toast.success(json?.message?.success?.[0] || t("Branch status updated."));
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/hospitals/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", uuid: deleteTarget.uuid }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to delete branch."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Branch deleted."));
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(branches.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = branches.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="mt-10">
      <AdminModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t("Edit Branch") : t("Add Branch")}
        size="md"
      >
        <form onSubmit={handleSave}>
          <div className="mb-3">
            <label className="form-label fw-semibold">{t("Branch Name")} *</label>
            <input
              className="form--control"
              required
              placeholder={t("Enter Branch Name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="mb-3">
            <label className="form-label fw-semibold">{t("Assign Departments")} *</label>
            {departments.length === 0 ? (
              <div className="alert alert-warning mb-0">
                {t("No active departments available.")}{" "}
                <Link href="/hospitals/department" className="fw-semibold text-decoration-underline">
                  {t("Create a department first")}
                </Link>
              </div>
            ) : (
              <div className="d-flex flex-wrap gap-2">
                {departments.map((d) => (
                  <label
                    key={d._id}
                    className="d-flex align-items-center gap-2 border rounded px-3 py-2"
                    style={{ cursor: "pointer" }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedDepts.includes(d._id)}
                      onChange={() => toggleDept(d._id)}
                    />
                    <span>{d.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn-cancel" onClick={() => setFormOpen(false)}>
              {t("Cancel")}
            </button>
            <button type="submit" className="btn--base" disabled={saving || departments.length === 0}>
              {saving ? t("Saving...") : editing ? t("Update") : t("Save")}
            </button>
          </div>
        </form>
      </AdminModal>

      <div className="table-wrapper">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h4 className="title mb-0">{t("Hospital Branches")}</h4>
          <button type="button" className="btn--base" onClick={openCreate}>
            + {t("Add Branch")}
          </button>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t("Branch Name")}</th>
                <th>{t("Departments")}</th>
                <th>{t("Status")}</th>
                <th>{t("Created At")}</th>
                <th>{t("Action")}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-4 text-muted">
                    {t("Loading...")}
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-4">
                    <div className="alert alert-primary mb-0">{t("No Record Found!")}</div>
                  </td>
                </tr>
              ) : (
                pageItems.map((b) => (
                  <tr key={b._id}>
                    <td>{b.name}</td>
                    <td>{(b.department_ids || []).map((d) => d.name).join(", ")}</td>
                    <td>
                      <SlidingSwitch checked={b.status} onChange={() => toggleStatus(b.uuid)} />
                    </td>
                    <td>{new Date(b.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button type="button" className="btn-edit me-2" onClick={() => openEdit(b)}>
                        <i className="las la-pen" />
                      </button>
                      <button type="button" className="btn-cancel" onClick={() => setDeleteTarget(b)}>
                        <i className="las la-trash" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="d-flex justify-content-between align-items-center mt-3">
            <span className="small text-muted">
              {t("Page")} {safePage} / {totalPages}
            </span>
            <div className="d-flex gap-2">
              <button
                type="button"
                className="btn-cancel"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t("Previous")}
              </button>
              <button
                type="button"
                className="btn--base"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {t("Next")}
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={t("Delete Branch?")}
        description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        confirmLabel={t("Delete")}
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

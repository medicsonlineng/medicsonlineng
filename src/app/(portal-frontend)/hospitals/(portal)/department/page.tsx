"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";
import AdminModal from "@/components/admin/AdminModal";
import { useI18n } from "@/components/shared/I18nContext";

interface DeptRow {
  _id: string;
  uuid: string;
  name: string;
  description?: string;
  status: boolean;
  createdAt: string;
}

const PAGE_SIZE = 10;

function truncateWords(text: string | undefined, maxWords = 10): string {
  if (!text) return "-";
  const words = text.trim().split(/\s+/);
  return words.length > maxWords ? `${words.slice(0, maxWords).join(" ")}...` : text;
}

export default function HospitalDepartmentPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<DeptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<DeptRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeptRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/hospitals/departments");
      const j = await r.json();
      if (!r.ok) {
        toast.error(j?.message?.error?.[0] || t("Failed to load departments."));
        return;
      }
      setItems(j?.data?.departments || []);
    } catch {
      toast.error(t("Network error while loading departments."));
    } finally {
      setLoading(false);
    }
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
    setSaving(true);
    try {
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
        toast.error(json?.message?.error?.[0] || t("Failed to save."));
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
    const res = await fetch("/api/hospitals/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", uuid }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || t("Failed to update status."));
      return;
    }
    toast.success(json?.message?.success?.[0] || t("Status updated."));
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/hospitals/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", uuid: deleteTarget.uuid }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to delete department."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Department deleted."));
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="mt-10">
      <AdminModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t("Edit Department") : t("Add Department")}
        size="md"
      >
        <form onSubmit={handleSave}>
          <div className="mb-3">
            <label className="form-label fw-semibold">{t("Department Name")} *</label>
            <input
              className="form--control"
              required
              placeholder={t("Enter Department Name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="mb-3">
            <label className="form-label fw-semibold">{t("Description")}</label>
            <textarea
              className="form--control"
              rows={4}
              placeholder={t("Write description...")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn-cancel" onClick={() => setFormOpen(false)}>
              {t("Cancel")}
            </button>
            <button type="submit" className="btn--base" disabled={saving}>
              {saving ? t("Saving...") : editing ? t("Update") : t("Save")}
            </button>
          </div>
        </form>
      </AdminModal>

      <div className="table-wrapper">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h4 className="title mb-0">{t("Hospital Departments")}</h4>
          <button type="button" className="btn--base" onClick={openCreate}>
            + {t("Add Department")}
          </button>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t("Name")}</th>
                <th>{t("Description")}</th>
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
                pageItems.map((d) => (
                  <tr key={d._id}>
                    <td>{d.name}</td>
                    <td>{truncateWords(d.description, 10)}</td>
                    <td>
                      <SlidingSwitch checked={d.status} onChange={() => toggleStatus(d.uuid)} />
                    </td>
                    <td>{new Date(d.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button type="button" className="btn-edit me-2" onClick={() => openEdit(d)}>
                        <i className="las la-pen" />
                      </button>
                      <button type="button" className="btn-cancel" onClick={() => setDeleteTarget(d)}>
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
        title={t("Delete Department?")}
        description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        confirmLabel={t("Delete")}
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";
import AdminModal from "@/components/admin/AdminModal";
import { useI18n } from "@/components/shared/I18nContext";

interface PkgRow {
  _id: string;
  uuid: string;
  name: string;
  title: string;
  description: string;
  regular_price: number;
  offer_price?: number | null;
  status: boolean;
  createdAt: string;
}

const PAGE_SIZE = 10;

export default function HospitalHealthPackagePage() {
  const { t } = useI18n();
  const [packages, setPackages] = useState<PkgRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [curCode, setCurCode] = useState("NGN");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PkgRow | null>(null);
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [regularPrice, setRegularPrice] = useState("");
  const [offerPrice, setOfferPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PkgRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/hospitals/health-packages");
      const j = await r.json();
      if (!r.ok) {
        toast.error(j?.message?.error?.[0] || t("Failed to load health packages."));
        return;
      }
      setPackages(j?.data?.packages || []);
    } catch {
      toast.error(t("Network error while loading health packages."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    fetch("/api/global?type=currency")
      .then((r) => r.json())
      .then((j) => j?.data?.currency?.code && setCurCode(j.data.currency.code));
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setTitle("");
    setDescription("");
    setRegularPrice("");
    setOfferPrice("");
    setFormOpen(true);
  };

  const openEdit = (p: PkgRow) => {
    setEditing(p);
    setName(p.name);
    setTitle(p.title);
    setDescription(p.description || "");
    setRegularPrice(String(p.regular_price));
    setOfferPrice(p.offer_price != null && p.offer_price > 0 ? String(p.offer_price) : "");
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/hospitals/health-packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: editing ? "update" : "create",
          uuid: editing?.uuid,
          name,
          title,
          description,
          regular_price: Number(regularPrice),
          offer_price: offerPrice === "" ? null : Number(offerPrice),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to save."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Health package saved!"));
      setFormOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (uuid: string) => {
    const res = await fetch("/api/hospitals/health-packages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", uuid }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || t("Failed to update status."));
      return;
    }
    toast.success(json?.message?.success?.[0] || t("Package status updated."));
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/hospitals/health-packages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", uuid: deleteTarget.uuid }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to delete health package."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Health package deleted."));
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(packages.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = packages.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="mt-10">
      <AdminModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t("Edit Health Package") : t("Add Health Package")}
        size="md"
      >
        <form onSubmit={handleSave}>
          <div className="mb-3">
            <label className="form-label fw-semibold">{t("Package Name")} *</label>
            <input
              className="form--control"
              required
              placeholder={t("Enter Package Name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="mb-3">
            <label className="form-label fw-semibold">{t("Short Title")} *</label>
            <input
              className="form--control"
              required
              placeholder={t("e.g., Full Body Wellness Checkup")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="mb-3">
            <label className="form-label fw-semibold">{t("Description")} *</label>
            <textarea
              className="form--control"
              rows={4}
              required
              placeholder={t("Describe included tests, consultations, and services...")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="row">
            <div className="col-md-6 mb-3">
              <label className="form-label fw-semibold">{t("Regular Price")} *</label>
              <div className="input-group">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form--control"
                  required
                  value={regularPrice}
                  onChange={(e) => setRegularPrice(e.target.value)}
                />
                <span className="input-group-text fw-semibold">{curCode}</span>
              </div>
            </div>
            <div className="col-md-6 mb-3">
              <label className="form-label fw-semibold">{t("Offer Price (Optional)")}</label>
              <div className="input-group">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form--control"
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(e.target.value)}
                />
                <span className="input-group-text fw-semibold">{curCode}</span>
              </div>
            </div>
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
          <h4 className="title mb-0">{t("Health Packages")}</h4>
          <button type="button" className="btn--base" onClick={openCreate}>
            + {t("Add Package")}
          </button>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t("Name")}</th>
                <th>{t("Price")}</th>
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
                pageItems.map((p) => (
                  <tr key={p._id}>
                    <td>{p.name}</td>
                    <td>
                      {p.offer_price != null && p.offer_price > 0 ? (
                        <>
                          <strong>
                            {Number(p.offer_price).toFixed(2)} {curCode}
                          </strong>{" "}
                          <del className="price-cut">
                            {Number(p.regular_price).toFixed(2)} {curCode}
                          </del>
                        </>
                      ) : (
                        <strong>
                          {Number(p.regular_price).toFixed(2)} {curCode}
                        </strong>
                      )}
                    </td>
                    <td>
                      <SlidingSwitch checked={p.status} onChange={() => toggleStatus(p.uuid)} />
                    </td>
                    <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                    <td>
                      <button type="button" className="btn-edit me-2" onClick={() => openEdit(p)}>
                        <i className="las la-pen" />
                      </button>
                      <button type="button" className="btn-cancel" onClick={() => setDeleteTarget(p)}>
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
        title={t("Delete Health Package?")}
        description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        confirmLabel={t("Delete")}
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

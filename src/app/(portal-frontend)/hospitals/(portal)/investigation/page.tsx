"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";
import AdminModal from "@/components/admin/AdminModal";
import { useI18n } from "@/components/shared/I18nContext";

interface CategoryOpt {
  _id: string;
  name: string;
}

interface InvRow {
  _id: string;
  uuid: string;
  name: string;
  regular_price: number;
  offer_price?: number | null;
  status: boolean;
  category_ids: CategoryOpt[];
}

const PAGE_SIZE = 10;

export default function HospitalInvestigationPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<InvRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [curCode, setCurCode] = useState("NGN");
  const [categories, setCategories] = useState<CategoryOpt[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InvRow | null>(null);
  const [name, setName] = useState("");
  const [regularPrice, setRegularPrice] = useState("");
  const [offerPrice, setOfferPrice] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<InvRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(1);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/hospitals/investigations");
      const j = await r.json();
      if (!r.ok) {
        toast.error(j?.message?.error?.[0] || t("Failed to load investigations."));
        return;
      }
      setItems(j?.data?.investigations || []);
      setCategories(j?.data?.categories || []);
    } catch {
      toast.error(t("Network error while loading investigations."));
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
    setRegularPrice("");
    setOfferPrice("");
    setSelectedCats([]);
    setFormOpen(true);
  };

  const openEdit = (inv: InvRow) => {
    setEditing(inv);
    setName(inv.name);
    setRegularPrice(String(inv.regular_price));
    setOfferPrice(inv.offer_price != null && inv.offer_price > 0 ? String(inv.offer_price) : "");
    setSelectedCats((inv.category_ids || []).map((c) => c._id));
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCats.length === 0) {
      toast.error(t("Please select at least one investigation category."));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/hospitals/investigations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: editing ? "update" : "create",
          uuid: editing?.uuid,
          name,
          regular_price: Number(regularPrice),
          offer_price: offerPrice === "" ? null : Number(offerPrice),
          category_ids: selectedCats,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to save."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Investigation saved!"));
      setFormOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (uuid: string) => {
    const res = await fetch("/api/hospitals/investigations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", uuid }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(json?.message?.error?.[0] || t("Failed to update status."));
      return;
    }
    toast.success(json?.message?.success?.[0] || t("Investigation status updated."));
    load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/hospitals/investigations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", uuid: deleteTarget.uuid }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to delete investigation."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Investigation deleted."));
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
        title={editing ? t("Edit Investigation") : t("Add Investigation")}
        size="md"
      >
        <form onSubmit={handleSave}>
          <div className="mb-3">
            <label className="form-label fw-semibold">{t("Name")} *</label>
            <input
              className="form--control"
              required
              placeholder={t("Enter Investigation Name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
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
          <div className="mb-3">
            <label className="form-label fw-semibold d-block">{t("Categories")} *</label>
            {categories.length === 0 ? (
              <div className="alert alert-warning mb-0">{t("No investigation categories available.")}</div>
            ) : (
              <div className="d-flex flex-wrap gap-3">
                {categories.map((c) => (
                  <label
                    key={c._id}
                    className="d-flex align-items-center gap-2 border rounded px-3 py-2"
                    style={{ cursor: "pointer" }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedCats.includes(c._id)}
                      onChange={() =>
                        setSelectedCats((prev) =>
                          prev.includes(c._id)
                            ? prev.filter((x) => x !== c._id)
                            : [...prev, c._id]
                        )
                      }
                    />
                    {c.name}
                  </label>
                ))}
              </div>
            )}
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
          <h4 className="title mb-0">{t("Investigations")}</h4>
          <button type="button" className="btn--base" onClick={openCreate}>
            + {t("Add Investigation")}
          </button>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t("Name")}</th>
                <th>{t("Price")}</th>
                <th>{t("Status")}</th>
                <th>{t("Category")}</th>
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
                pageItems.map((inv) => (
                  <tr key={inv._id}>
                    <td>{inv.name}</td>
                    <td>
                      {inv.offer_price != null && inv.offer_price > 0 ? (
                        <>
                          <strong>
                            {Number(inv.offer_price).toFixed(2)} {curCode}
                          </strong>{" "}
                          <del className="price-cut">
                            {Number(inv.regular_price).toFixed(2)} {curCode}
                          </del>
                        </>
                      ) : (
                        <strong>
                          {Number(inv.regular_price).toFixed(2)} {curCode}
                        </strong>
                      )}
                    </td>
                    <td>
                      <SlidingSwitch checked={inv.status} onChange={() => toggleStatus(inv.uuid)} />
                    </td>
                    <td>{(inv.category_ids || []).map((c) => c.name).join(", ")}</td>
                    <td>
                      <button type="button" className="btn-edit me-2" onClick={() => openEdit(inv)}>
                        <i className="las la-pen" />
                      </button>
                      <button type="button" className="btn-cancel" onClick={() => setDeleteTarget(inv)}>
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
        title={t("Delete Investigation?")}
        description={`Are you sure you want to delete "${deleteTarget?.name}"?`}
        confirmLabel={t("Delete")}
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

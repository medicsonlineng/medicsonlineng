"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import AdminModal from "@/components/admin/AdminModal";
import ConfirmModal from "@/components/shared/ConfirmModal";

interface CouponRow {
  _id: string;
  code: string;
  title: string;
  type: "percent" | "fixed";
  value: number;
  min_amount: number;
  max_discount?: number | null;
  max_uses?: number | null;
  used_count: number;
  applies_to: "all" | "doctor" | "home-service" | "health-package";
  expires_at?: string | null;
  status: boolean;
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CouponRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CouponRow | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("10");
  const [appliesTo, setAppliesTo] = useState<"all" | "doctor" | "home-service" | "health-package">("all");
  const [minAmount, setMinAmount] = useState("0");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const load = () => {
    setLoading(true);
    fetch("/api/admin/coupons")
      .then((r) => r.json())
      .then((j) => setCoupons(j?.data?.coupons || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setTitle("");
    setType("percent");
    setValue("10");
    setAppliesTo("all");
    setMinAmount("0");
    setMaxDiscount("");
    setMaxUses("");
    setExpiresAt("");
    setModalOpen(true);
  };

  const openEdit = (c: CouponRow) => {
    setEditing(c);
    setCode(c.code);
    setTitle(c.title || c.code);
    setType(c.type || "percent");
    setValue(String(c.value || 0));
    setAppliesTo(c.applies_to || "all");
    setMinAmount(String(c.min_amount || 0));
    setMaxDiscount(c.max_discount != null ? String(c.max_discount) : "");
    setMaxUses(c.max_uses != null ? String(c.max_uses) : "");
    setExpiresAt(c.expires_at ? new Date(c.expires_at).toISOString().slice(0, 10) : "");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: editing ? "update" : "create",
          id: editing?._id,
          code,
          title,
          type,
          value: Number(value),
          applies_to: appliesTo,
          min_amount: Number(minAmount || 0),
          max_discount: maxDiscount ? Number(maxDiscount) : null,
          max_uses: maxUses ? Number(maxUses) : null,
          expires_at: expiresAt || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Could not save coupon.");
        return;
      }
      toast.success(editing ? "Coupon updated!" : "Promo coupon created!");
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (c: CouponRow) => {
    const res = await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", id: c._id }),
    });
    if (res.ok) {
      toast.success("Coupon status updated.");
      load();
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", id: deleteTarget._id }),
    });
    if (res.ok) {
      toast.success("Coupon deleted.");
      setDeleteTarget(null);
      load();
    }
  };

  return (
    <div className="table-area">
      <div className="table-wrapper">
        <div className="table-header">
          <h5 className="title">Promo & Coupon Codes</h5>
          <div className="table-btn-area">
            <button type="button" className="btn--base" onClick={openCreate}>
              <i className="fas fa-plus me-1" /> Add Promo Code
            </button>
          </div>
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Title</th>
                <th>Discount</th>
                <th>Applies To</th>
                <th>Usage</th>
                <th>Expires</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted">
                    Loading...
                  </td>
                </tr>
              ) : coupons.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted">
                    No promo coupons configured yet. Click &ldquo;Add Promo Code&rdquo; to create one.
                  </td>
                </tr>
              ) : (
                coupons.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <span className="badge badge--primary fw-bold">{c.code}</span>
                    </td>
                    <td>{c.title}</td>
                    <td>
                      {c.type === "percent" ? `${c.value}%` : `${Number(c.value).toFixed(2)} NGN`}
                      {c.max_discount ? ` (max ${c.max_discount})` : ""}
                    </td>
                    <td className="text-capitalize">{c.applies_to.replace("-", " ")}</td>
                    <td>
                      {c.used_count} / {c.max_uses ? c.max_uses : "∞"}
                    </td>
                    <td>{c.expires_at ? new Date(c.expires_at).toLocaleDateString() : "No expiry"}</td>
                    <td>
                      <SlidingSwitch checked={c.status} onChange={() => toggleStatus(c)} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn--base btn-sm me-1"
                        onClick={() => openEdit(c)}
                      >
                        <i className="las la-edit" />
                      </button>
                      <button
                        type="button"
                        className="btn btn--danger btn-sm"
                        onClick={() => setDeleteTarget(c)}
                      >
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

      <AdminModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Promo Coupon" : "Create Promo Coupon"}
        size="lg"
      >
        <form onSubmit={handleSave}>
          <div className="row g-3">
            <div className="col-md-6">
              <label>Promo Code *</label>
              <input
                type="text"
                className="form--control text-uppercase"
                required
                placeholder="e.g. WELCOME15"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, ""))}
              />
            </div>
            <div className="col-md-6">
              <label>Campaign Title</label>
              <input
                type="text"
                className="form--control"
                placeholder="e.g. Lagos Launch 15% Off"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label>Discount Type</label>
              <select
                className="form--control"
                value={type}
                onChange={(e) => setType(e.target.value as "percent" | "fixed")}
              >
                <option value="percent">Percentage (%)</option>
                <option value="fixed">Fixed Amount</option>
              </select>
            </div>
            <div className="col-md-4">
              <label>Discount Value *</label>
              <input
                type="number"
                className="form--control"
                required
                min={0.01}
                step="0.01"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label>Applies To</label>
              <select
                className="form--control"
                value={appliesTo}
                onChange={(e) =>
                  setAppliesTo(e.target.value as "all" | "doctor" | "home-service" | "health-package")
                }
              >
                <option value="all">All Bookings</option>
                <option value="doctor">Doctor Appointments Only</option>
                <option value="home-service">Home Services Only</option>
                <option value="health-package">Health Packages Only</option>
              </select>
            </div>
            <div className="col-md-4">
              <label>Min. Order Amount</label>
              <input
                type="number"
                className="form--control"
                min={0}
                step="0.01"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label>Max Discount Cap (Optional)</label>
              <input
                type="number"
                className="form--control"
                min={0}
                step="0.01"
                placeholder="Unlimited"
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(e.target.value)}
              />
            </div>
            <div className="col-md-4">
              <label>Max Total Uses (Optional)</label>
              <input
                type="number"
                className="form--control"
                min={1}
                placeholder="Unlimited"
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
              />
            </div>
            <div className="col-md-6">
              <label>Expiry Date (Optional)</label>
              <input
                type="date"
                className="form--control"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </div>
          </div>

          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn--dark" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn--base" disabled={saving}>
              {saving ? "Saving..." : "Save Coupon"}
            </button>
          </div>
        </form>
      </AdminModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Promo Coupon"
        description={`Delete promo code "${deleteTarget?.code || ""}"?`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}

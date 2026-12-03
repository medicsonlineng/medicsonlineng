"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";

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

export default function HospitalInvestigationPage() {
  const [items, setItems] = useState<InvRow[]>([]);
  const [curCode, setCurCode] = useState("NGN");
  const [categories, setCategories] = useState<CategoryOpt[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InvRow | null>(null);
  const [name, setName] = useState("");
  const [regularPrice, setRegularPrice] = useState("");
  const [offerPrice, setOfferPrice] = useState("");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<InvRow | null>(null);

  const load = () => {
    fetch("/api/hospitals/investigations")
      .then((r) => r.json())
      .then((j) => {
        setItems(j?.data?.investigations || []);
        setCategories(j?.data?.categories || []);
      });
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
    setOfferPrice(inv.offer_price != null ? String(inv.offer_price) : "");
    setSelectedCats((inv.category_ids || []).map((c) => c._id));
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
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
      toast.error(json?.message?.error?.[0] || "Failed to save.");
      return;
    }
    toast.success("Investigation saved!");
    setFormOpen(false);
    load();
  };

  const toggleStatus = async (uuid: string) => {
    const res = await fetch("/api/hospitals/investigations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", uuid }),
    });
    if (res.ok) load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/hospitals/investigations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", uuid: deleteTarget.uuid }),
    });
    if (res.ok) {
      toast.success("Investigation deleted.");
      setDeleteTarget(null);
      load();
    }
  };

  return (
    <div className="mt-10">
      {formOpen && (
        <div className="modal-dialog modal-lg mx-auto mb-4">
          <div className="modal-content p-4 bg-white rounded shadow-sm">
            <h4 className="mb-3">{editing ? "Edit Investigation" : "Add Investigation"}</h4>
            <form onSubmit={handleSave}>
              <div className="mb-3">
                <label className="form-label fw-semibold">Name *</label>
                <input className="form--control" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="row">
                <div className="col-md-6 mb-3 price-input-fild position-relative">
                  <label className="form-label fw-semibold">Regular Price *</label>
                  <input type="number" step="0.01" className="form--control" required value={regularPrice} onChange={(e) => setRegularPrice(e.target.value)} />
                </div>
                <div className="col-md-6 mb-3 price-input-fild position-relative">
                  <label className="form-label fw-semibold">Offer Price (Optional)</label>
                  <input type="number" step="0.01" className="form--control" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} />
                </div>
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold d-block">Categories *</label>
                <div className="d-flex gap-3">
                  {categories.map((c) => (
                    <label key={c._id} className="d-flex align-items-center gap-2 border rounded px-3 py-2" style={{ cursor: "pointer" }}>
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
              </div>
              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="btn-cancel" onClick={() => setFormOpen(false)}>Cancel</button>
                <button type="submit" className="btn--base">{editing ? "Update" : "Save"}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="table-wrapper">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h4 className="title mb-0">Investigations</h4>
          <button type="button" className="btn--base" onClick={openCreate}>+ Add Investigation</button>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Price</th>
                <th>Status</th>
                <th>Category</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-4">No investigations added yet.</td></tr>
              ) : (
                items.map((inv) => (
                  <tr key={inv._id}>
                    <td>{inv.name}</td>
                    <td>
                      {inv.offer_price != null ? (
                        <>
                          <strong>{Number(inv.offer_price).toFixed(2)} {curCode}</strong>{" "}
                          <del className="price-cut">{Number(inv.regular_price).toFixed(2)}</del>
                        </>
                      ) : (
                        <strong>{Number(inv.regular_price).toFixed(2)} {curCode}</strong>
                      )}
                    </td>
                    <td><SlidingSwitch checked={inv.status} onChange={() => toggleStatus(inv.uuid)} /></td>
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
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Investigation?"
        description={`Delete "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}

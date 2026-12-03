"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import ConfirmModal from "@/components/shared/ConfirmModal";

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

export default function HospitalHealthPackagePage() {
  const [packages, setPackages] = useState<PkgRow[]>([]);
  const [curCode, setCurCode] = useState("NGN");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PkgRow | null>(null);
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [regularPrice, setRegularPrice] = useState("");
  const [offerPrice, setOfferPrice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<PkgRow | null>(null);

  const load = () => {
    fetch("/api/hospitals/health-packages")
      .then((r) => r.json())
      .then((j) => setPackages(j?.data?.packages || []));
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
    setOfferPrice(p.offer_price != null ? String(p.offer_price) : "");
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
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
      toast.error(json?.message?.error?.[0] || "Failed to save.");
      return;
    }
    toast.success("Health package saved!");
    setFormOpen(false);
    load();
  };

  const toggleStatus = async (uuid: string) => {
    const res = await fetch("/api/hospitals/health-packages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", uuid }),
    });
    if (res.ok) load();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/hospitals/health-packages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", uuid: deleteTarget.uuid }),
    });
    if (res.ok) {
      toast.success("Health package deleted.");
      setDeleteTarget(null);
      load();
    }
  };

  return (
    <div className="mt-10">
      {formOpen && (
        <div className="modal-dialog modal-lg mx-auto mb-4">
          <div className="modal-content p-4 bg-white rounded shadow-sm">
            <h4 className="mb-3">{editing ? "Edit Health Package" : "Add Health Package"}</h4>
            <form onSubmit={handleSave}>
              <div className="mb-3">
                <label className="form-label fw-semibold">Package Name *</label>
                <input className="form--control" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Short Title *</label>
                <input className="form--control" required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="mb-3">
                <label className="form-label fw-semibold">Description</label>
                <textarea className="form--control" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div className="row">
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold">Regular Price *</label>
                  <input type="number" step="0.01" className="form--control" required value={regularPrice} onChange={(e) => setRegularPrice(e.target.value)} />
                </div>
                <div className="col-md-6 mb-3">
                  <label className="form-label fw-semibold">Offer Price (Optional)</label>
                  <input type="number" step="0.01" className="form--control" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} />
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
          <h4 className="title mb-0">Health Packages</h4>
          <button type="button" className="btn--base" onClick={openCreate}>+ Add Package</button>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Price</th>
                <th>Status</th>
                <th>Created At</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {packages.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-4">No health packages yet.</td></tr>
              ) : (
                packages.map((p) => (
                  <tr key={p._id}>
                    <td>{p.name}</td>
                    <td>
                      {p.offer_price != null ? (
                        <>
                          <strong>{Number(p.offer_price).toFixed(2)} {curCode}</strong>{" "}
                          <del className="price-cut">{Number(p.regular_price).toFixed(2)}</del>
                        </>
                      ) : (
                        <strong>{Number(p.regular_price).toFixed(2)} {curCode}</strong>
                      )}
                    </td>
                    <td><SlidingSwitch checked={p.status} onChange={() => toggleStatus(p.uuid)} /></td>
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
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Health Package?"
        description={`Delete "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  );
}

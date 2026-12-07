"use client";

import React, { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";

export default function PatientIncidencePage() {
  const { user } = useApp();
  const [statusTab, setStatusTab] = useState<"all" | "open" | "close" | "reject">("all");
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", phone: "", email: "" });

  useEffect(() => {
    if (user) {
      setForm((f) => ({ ...f, phone: user.mobile || "", email: user.email || "" }));
    }
  }, [user]);

  const load = useCallback(async () => {
    const res = await fetch(`/api/frontend/patient?section=incidences&status=${statusTab}`);
    const d = await res.json();
    setRows(d.data || []);
  }, [statusTab]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/frontend/patient", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_incidence", ...form }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      setShowModal(false);
      setForm({ title: "", description: "", phone: user?.mobile || "", email: user?.email || "" });
      load();
    } else toast.error(d.message);
  };

  const badgeForType = (t: number) =>
    t === 2 ? ["Closed", "bg-success"] : t === 3 ? ["Rejected", "bg-danger"] : ["Open", "bg-warning text-dark"];

  return (
    <div>
      <Breadcrumb title="Incidence Reports" />
      <section className="section-spacing">
        <div className="container">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
            <ul className="nav nav-pills gap-2">
              {(["all", "open", "close", "reject"] as const).map((st) => (
                <li key={st} className="nav-item">
                  <button
                    type="button"
                    onClick={() => setStatusTab(st)}
                    className={`nav-link text-capitalize ${statusTab === st ? "active" : ""}`}
                  >
                    {st}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-secondary" onClick={() => setShowModal(true)}>
              + Report Incidence
            </button>
          </div>

          <div className="row g-4">
            {rows.map((inc) => {
              const [label, cls] = badgeForType(Number(inc.incident_type || 1));
              return (
                <div key={Number(inc.id)} className="col-lg-6">
                  <div className="section-bg rounded p-4 h-100">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <h6 className="fw-bold mb-0">{String(inc.title || "")}</h6>
                      <span className={`badge ${cls}`}>{label}</span>
                    </div>
                    <p className="font-size-14 text-body mb-2">{String(inc.description || "")}</p>
                    <small className="text-muted d-block mb-2">
                      Date: {String(inc.incident_date || "")} · {String(inc.email || "")}
                    </small>
                    {Boolean(inc.reply) && (
                      <div className="alert alert-info py-2 mb-0 font-size-13">
                        <strong>Admin Reply:</strong> {String(inc.reply)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {rows.length === 0 && (
              <div className="col-12">
                <div className="section-bg rounded p-5 text-center text-muted">No incidence reports found.</div>
              </div>
            )}
          </div>
        </div>
      </section>

      {showModal && (
        <>
          <div className="react-modal-backdrop" onClick={() => setShowModal(false)} />
          <div className="modal fade show d-block" tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Report an Incidence</h5>
                  <button type="button" className="btn-close" onClick={() => setShowModal(false)} />
                </div>
                <form onSubmit={handleSubmit}>
                  <div className="modal-body d-flex flex-column gap-3">
                    <input className="form-control" placeholder="Title *" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                    <textarea className="form-control" rows={3} placeholder="Describe the issue *" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                    <input className="form-control" placeholder="Phone *" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    <input type="email" className="form-control" placeholder="Email *" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-light" onClick={() => setShowModal(false)}>Cancel</button>
                    <button type="submit" className="btn btn-primary">Submit Report</button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

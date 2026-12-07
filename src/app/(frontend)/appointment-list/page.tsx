"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";

export default function PatientAppointmentListPage() {
  const { formatCurrency, refreshAuth } = useApp();
  const [tab, setTab] = useState<"all" | "upcoming" | "completed">("all");
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [cancelTargetId, setCancelTargetId] = useState<number | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/frontend/appointments?tab=${tab}`);
      const d = await res.json();
      setRows(d.data || []);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetId) return;
    setCancelling(true);
    try {
      const res = await fetch("/api/frontend/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel",
          appointment_id: cancelTargetId,
          reason: cancelReason.trim() || "Cancelled by patient",
        }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message);
        setCancelTargetId(null);
        setCancelReason("");
        await Promise.all([load(), refreshAuth()]);
      } else {
        toast.error(d.message);
      }
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div>
      <Breadcrumb title="My Appointments" />
      <section className="section-spacing">
        <div className="container">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
            <ul className="nav nav-pills gap-2">
              {(["all", "upcoming", "completed"] as const).map((t) => (
                <li key={t} className="nav-item">
                  <button
                    type="button"
                    onClick={() => setTab(t)}
                    className={`nav-link text-capitalize ${tab === t ? "active" : ""}`}
                  >
                    {t} Appointments
                  </button>
                </li>
              ))}
            </ul>
            <Link href="/services" className="btn btn-secondary">
              <i className="ph ph-plus me-1" /> Book New Appointment
            </Link>
          </div>

          {loading ? (
            <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
          ) : rows.length === 0 ? (
            <div className="section-bg rounded p-5 text-center">
              <p className="text-muted mb-3">No appointments found in this view.</p>
              <Link href="/services" className="btn btn-primary">Explore Services</Link>
            </div>
          ) : (
            <div className="row g-4">
              {rows.map((a) => {
                const tx = (a.transaction || {}) as Record<string, unknown>;
                const isPaid = Number(tx.payment_status) === 1;
                const status = String(a.status || "pending");
                const refundAmount = typeof a.refund_amount === "number" ? Number(a.refund_amount) : null;
                return (
                  <div key={Number(a.id)} className="col-lg-6">
                    {status === "cancelled" && refundAmount !== null && (
                      <div
                        className="d-flex justify-content-between align-items-center px-3 py-2 rounded mb-2"
                        style={{ backgroundColor: refundAmount >= 0 ? "#e6f4ea" : "#fdecea" }}
                      >
                        <span className={`fw-semibold font-size-13 ${refundAmount >= 0 ? "text-success" : "text-danger"}`}>
                          {refundAmount >= 0 ? "Refund Completed (Wallet)" : "Wallet Deducted"}
                        </span>
                        <span className="fw-bold text-dark font-size-14">
                          {formatCurrency(Math.abs(refundAmount))}
                        </span>
                      </div>
                    )}
                    <div className="section-bg rounded p-4 h-100 d-flex flex-column">
                      <div className="d-flex justify-content-between align-items-start mb-3">
                        <div>
                          <span className="badge bg-primary-subtle text-primary me-2">#{String(a.id)}</span>
                          <span className="badge bg-info-subtle text-info text-capitalize">{status.replace("_", " ")}</span>
                          {Number(a.is_video_consultancy) === 1 && (
                            <span className="badge bg-success ms-2"><i className="ph ph-video-camera me-1" />Video</span>
                          )}
                        </div>
                        <span className={`badge ${isPaid ? "bg-success" : "bg-warning text-dark"}`}>
                          {isPaid ? "Paid" : Number(tx.advance_payment_status) === 1 ? "Advance Paid" : "Pending"}
                        </span>
                      </div>

                      <h5 className="fw-semibold mb-1">{String(a.service_name || "Consultation")}</h5>
                      <p className="text-muted font-size-14 mb-2">
                        <i className="ph ph-stethoscope me-1" /> {String(a.doctor_name)} ·{" "}
                        <i className="ph ph-hospital me-1" /> {String(a.clinic_name)}
                      </p>
                      <div className="d-flex flex-wrap gap-3 font-size-14 mb-3">
                        <span><i className="ph ph-calendar me-1 text-primary" /> {String(a.appointment_date)}</span>
                        <span><i className="ph ph-clock me-1 text-primary" /> {String(a.appointment_time)}</span>
                        <span className="fw-bold text-secondary ms-auto">{formatCurrency(Number(a.total_amount || 0))}</span>
                      </div>

                      <div className="d-flex flex-wrap gap-2 mt-auto pt-3 border-top">
                        <Link href={`/appointment-details/${a.id}`} className="btn btn-primary btn-sm">
                          View Details
                        </Link>
                        <a
                          href={`/api/frontend/invoice/${a.id}`}
                          className="btn btn-outline-primary btn-sm"
                          target="_blank"
                          rel="noreferrer"
                        >
                          <i className="ph ph-download me-1" /> Invoice PDF
                        </a>
                        {!["checkout", "cancelled"].includes(status) && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelTargetId(Number(a.id));
                              setCancelReason("");
                            }}
                            className="btn btn-outline-danger btn-sm ms-auto"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {cancelTargetId !== null && (
        <>
          <div className="react-modal-backdrop" onClick={() => setCancelTargetId(null)} />
          <div className="modal fade show d-block" tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content section-bg rounded">
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fw-semibold">Cancel Appointment #{cancelTargetId}</h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setCancelTargetId(null)}
                    aria-label="Close"
                  />
                </div>
                <form onSubmit={handleCancelSubmit}>
                  <div className="modal-body">
                    <p className="font-size-14 text-muted mb-3">
                      Any eligible prepaid or advance amount will be automatically credited to your Patient Wallet (after applicable cancellation charges).
                    </p>
                    <label className="form-label fw-semibold font-size-14">Cancellation Reason (Optional)</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="Let us know why you need to cancel..."
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                    />
                  </div>
                  <div className="modal-footer border-top">
                    <button type="button" className="btn btn-light" onClick={() => setCancelTargetId(null)}>
                      Keep Appointment
                    </button>
                    <button type="submit" disabled={cancelling} className="btn btn-danger px-4">
                      {cancelling ? "Cancelling..." : "Confirm Cancel"}
                    </button>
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

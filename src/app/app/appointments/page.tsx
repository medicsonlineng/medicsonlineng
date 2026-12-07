"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { GlobalBookingOffcanvas } from "@/components/backend/GlobalBookingOffcanvas";

interface AppointmentRow {
  id: number;
  appointment_date: string;
  appointment_time: string;
  status: string;
  total_amount: number;
  patient_name: string;
  patient_email: string;
  patient_image: string;
  doctor_name: string;
  doctor_image: string;
  clinic_name: string;
  service_name: string;
  is_video_consult: number;
  payment_status: number;
  advance_paid_amount?: number;
  cancellation_charge_amount?: number;
  transaction_type: string;
  encounter_id: number | null;
  start_video_link: string | null;
  join_video_link: string | null;
}

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-warning-subtle text-warning",
  confirmed: "bg-info-subtle text-info",
  check_in: "bg-primary-subtle text-primary",
  checkout: "bg-success-subtle text-success",
  cancelled: "bg-danger-subtle text-danger",
};

export default function AppointmentsPage() {
  const [rows, setRows] = useState<AppointmentRow[]>([]);
  const [currency, setCurrency] = useState("₦");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "15" });
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (paymentFilter !== "") qs.set("payment_status", paymentFilter);
      const res = await fetch(`/api/backend/appointments?${qs.toString()}`);
      const d = await res.json();
      if (d.status) {
        setRows(d.data || []);
        setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
        setTotal(d.pagination?.total || 0);
        setPages(d.pagination?.pages || 1);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, paymentFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusChange = async (id: number, status: string) => {
    let reason: string | undefined;
    if (status === "cancelled") {
      const resSwal = await Swal.fire({
        title: "Cancel Appointment?",
        input: "text",
        inputPlaceholder: "Cancellation reason (optional)",
        showCancelButton: true,
        confirmButtonColor: "#5670CC",
      });
      if (!resSwal.isConfirmed) return;
      reason = resSwal.value || "";
    }
    const res = await fetch("/api/backend/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, reason }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(
        status === "check_in" && d.encounter_id
          ? `Checked in! Encounter #${d.encounter_id} ready.`
          : d.message || "Appointment status updated."
      );
      loadData();
    } else {
      toast.error(d.message || "Update failed.");
    }
  };

  const handlePaymentToggle = async (row: AppointmentRow) => {
    const next = row.payment_status === 1 ? 0 : 1;
    const res = await fetch("/api/backend/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, payment_status: next }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(next === 1 ? "Marked as Paid." : "Marked as Pending.");
      loadData();
    }
  };

  const handleDelete = async (id: number) => {
    const confirm = await Swal.fire({
      title: "Delete Appointment?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
      confirmButtonText: "Yes, delete",
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/backend/appointments?id=${id}`, { method: "DELETE" });
    const d = await res.json();
    if (d.status) {
      toast.success("Appointment removed.");
      loadData();
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Appointments</h4>
          <p className="text-muted small mb-0">
            Manage patient bookings, check-in clinical encounters, telemed consultations & payments
          </p>
        </div>
        <div className="d-flex gap-2">
          <a href="/api/backend/crud/appointments?export=csv" className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-download-simple me-1" /> CSV
          </a>
          <a href="/api/backend/crud/appointments?export=xlsx" className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-file-xls me-1" /> Excel
          </a>
          <button type="button" onClick={() => setDrawerOpen(true)} className="btn btn-sm btn-primary">
            <i className="ph ph-plus-circle me-1" /> New Appointment
          </button>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-header bg-transparent border-bottom py-3">
          <div className="row g-2">
            <div className="col-md-5">
              <div className="input-group input-group-sm">
                <span className="input-group-text"><i className="ph ph-magnifying-glass" /></span>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search by ID, patient, doctor or date..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
            <div className="col-md-3">
              <select
                className="form-select form-select-sm"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Status</option>
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="check_in">Check In</option>
                <option value="checkout">Checkout</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div className="col-md-3">
              <select
                className="form-select form-select-sm"
                value={paymentFilter}
                onChange={(e) => {
                  setPaymentFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Payment Status</option>
                <option value="1">Paid</option>
                <option value="0">Pending</option>
              </select>
            </div>
          </div>
        </div>

        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>ID</th>
                <th>Patient</th>
                <th>Date & Time</th>
                <th>Service & Clinic</th>
                <th>Doctor</th>
                <th>Price</th>
                <th>Status</th>
                <th>Payment</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-4">
                    <div className="spinner-border spinner-border-sm text-primary me-2" /> Loading appointments...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-5 text-muted">No appointments found.</td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id}>
                    <td className="fw-semibold text-primary">#{r.id}</td>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <img
                          src={r.patient_image || "/img/avatar/avatar.webp"}
                          onError={(e) => { e.currentTarget.src = "/img/avatar/avatar.webp"; }}
                          width={40}
                          height={40}
                          className="rounded-pill object-fit-cover"
                          alt={r.patient_name}
                        />
                        <div>
                          <div className="fw-semibold small">{r.patient_name}</div>
                          <div className="text-muted" style={{ fontSize: 11 }}>{r.patient_email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="small fw-semibold">{r.appointment_date}</div>
                      <div className="text-muted" style={{ fontSize: 11 }}>{r.appointment_time}</div>
                    </td>
                    <td>
                      <div className="small fw-semibold">
                        {r.service_name}
                        {r.is_video_consult === 1 && (
                          <span className="badge bg-info-subtle text-info ms-1">
                            <i className="ph ph-video-camera" /> Video
                          </span>
                        )}
                      </div>
                      <div className="text-muted" style={{ fontSize: 11 }}>{r.clinic_name}</div>
                    </td>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <img
                          src={r.doctor_image || "/img/avatar/avatar.webp"}
                          onError={(e) => { e.currentTarget.src = "/img/avatar/avatar.webp"; }}
                          width={36}
                          height={36}
                          className="rounded-pill object-fit-cover"
                          alt={r.doctor_name}
                        />
                        <span className="small">Dr. {r.doctor_name}</span>
                      </div>
                    </td>
                    <td className="fw-semibold">
                      {currency}{Number(r.total_amount || 0).toFixed(2)}
                    </td>
                    <td>
                      <select
                        className={`form-select form-select-sm border-0 fw-semibold ${STATUS_BADGE[r.status] || "bg-light"}`}
                        style={{ minWidth: 120 }}
                        value={r.status}
                        onChange={(e) => handleStatusChange(r.id, e.target.value)}
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="check_in">Check In</option>
                        <option value="checkout">Checkout</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td>
                      {(() => {
                        const advancePaid = Number(r.advance_paid_amount || 0);
                        const isCancelled = r.status === "cancelled";
                        if (isCancelled && r.payment_status === 1) {
                          return (
                            <span className="badge bg-success-subtle text-success px-2 py-1">
                              Refunded ({r.transaction_type})
                            </span>
                          );
                        }
                        if (isCancelled && advancePaid > 0) {
                          return (
                            <span className="badge bg-success-subtle text-success px-2 py-1">
                              Advance Refunded ({r.transaction_type})
                            </span>
                          );
                        }
                        if (!isCancelled && r.payment_status !== 1 && advancePaid > 0) {
                          return (
                            <button
                              type="button"
                              onClick={() => handlePaymentToggle(r)}
                              className="badge border-0 px-2 py-1 bg-info-subtle text-info"
                              title="Click to toggle full payment status"
                            >
                              Advance Paid ({r.transaction_type})
                            </button>
                          );
                        }
                        return (
                          <button
                            type="button"
                            onClick={() => handlePaymentToggle(r)}
                            disabled={isCancelled}
                            className={`badge border-0 px-2 py-1 ${
                              r.payment_status === 1
                                ? "bg-success-subtle text-success"
                                : "bg-warning-subtle text-warning"
                            }`}
                            title={isCancelled ? "Cancelled appointment" : "Click to toggle payment status"}
                          >
                            {r.payment_status === 1 ? "Paid" : "Pending"} ({r.transaction_type})
                          </button>
                        );
                      })()}
                      {Number(r.cancellation_charge_amount || 0) > 0 && (
                        <div className="text-muted mt-1" style={{ fontSize: 10 }}>
                          Fee: {currency}{Number(r.cancellation_charge_amount).toFixed(2)}
                        </div>
                      )}
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-1">
                        {(r.start_video_link || r.join_video_link) ? (
                          <a
                            href={String(r.start_video_link || r.join_video_link)}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-sm btn-success"
                            title="Start Video Meeting"
                          >
                            <i className="ph ph-video-camera" />
                          </a>
                        ) : r.is_video_consult === 1 && !["cancelled", "checkout"].includes(r.status) ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await fetch("/api/backend/telemed/google", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ action: "generate_meeting", appointment_id: r.id }),
                              });
                              const j = await res.json();
                              if (j.status) {
                                toast.success(j.message);
                                loadData();
                              } else {
                                toast.error(j.message || "Unable to generate video link.");
                              }
                            }}
                            className="btn btn-sm btn-outline-success"
                            title="Generate Video Consultation Link"
                          >
                            <i className="ph ph-video-camera-plus" />
                          </button>
                        ) : null}
                        {r.encounter_id && (
                          <Link
                            href={`/app/encounter/encounter-detail-page/${r.encounter_id}`}
                            className="btn btn-sm btn-primary"
                            title="Open Encounter Dashboard"
                          >
                            <i className="ph ph-stethoscope" />
                          </Link>
                        )}
                        <Link
                          href={`/app/appointments/clinicAppointmentDetail/${r.id}`}
                          className="btn btn-sm btn-outline-info"
                          title="Appointment Details"
                        >
                          <i className="ph ph-eye" />
                        </Link>
                        <a
                          href={`/api/frontend/invoice/${r.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-primary-subtle"
                          title="Download Invoice PDF"
                        >
                          <i className="ph ph-file-pdf" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDelete(r.id)}
                          className="btn btn-sm btn-outline-danger"
                          title="Delete"
                        >
                          <i className="ph ph-trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="card-footer bg-transparent d-flex justify-content-between align-items-center py-3">
          <small className="text-muted">Showing {rows.length} of {total} appointments</small>
          <div className="btn-group btn-group-sm">
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={page >= pages}
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      <GlobalBookingOffcanvas
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onCreated={loadData}
      />
    </div>
  );
}

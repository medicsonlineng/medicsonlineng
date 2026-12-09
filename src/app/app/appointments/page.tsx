"use client";

import React, { useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { GlobalBookingOffcanvas } from "@/components/backend/GlobalBookingOffcanvas";
import { SortableTh } from "@/components/backend/SortableTh";
import type { SortDirection } from "@/lib/table-sort";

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
  meet_link?: string | null;
  meeting_type?: string | null;
  doctor_google_connected?: boolean;
  organizer_fallback_ready?: boolean;
  organizer_scope_missing?: boolean;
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
  const [mounted, setMounted] = useState(false);
  const [sortBy, setSortBy] = useState("");
  const [sortDir, setSortDir] = useState<SortDirection>("");
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [advDraft, setAdvDraft] = useState({
    clinic_id: "",
    doctor_id: "",
    user_id: "",
    service_id: "",
    consultation_type: "",
    date_from: "",
    date_to: "",
  });
  const [advApplied, setAdvApplied] = useState({
    clinic_id: "",
    doctor_id: "",
    user_id: "",
    service_id: "",
    consultation_type: "",
    date_from: "",
    date_to: "",
  });
  const [filterOpts, setFilterOpts] = useState<{
    clinics: Array<{ id: number; name: string }>;
    doctors: Array<{ id: number; first_name?: string; last_name?: string }>;
    customers: Array<{ id: number; first_name?: string; last_name?: string }>;
    services: Array<{ id: number; name: string }>;
  }>({ clinics: [], doctors: [], customers: [], services: [] });

  useEffect(() => {
    setMounted(true);
    fetch("/api/backend/select-options?resources=clinics,doctors,customers,services", {
      credentials: "include",
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.status && d.data) {
          setFilterOpts({
            clinics: d.data.clinics || [],
            doctors: d.data.doctors || [],
            customers: d.data.customers || [],
            services: d.data.services || [],
          });
        }
      })
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "15" });
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (paymentFilter !== "") qs.set("payment_status", paymentFilter);
      if (advApplied.clinic_id) qs.set("clinic_id", advApplied.clinic_id);
      if (advApplied.doctor_id) qs.set("doctor_id", advApplied.doctor_id);
      if (advApplied.user_id) qs.set("user_id", advApplied.user_id);
      if (advApplied.service_id) qs.set("service_id", advApplied.service_id);
      if (advApplied.consultation_type) qs.set("consultation_type", advApplied.consultation_type);
      if (advApplied.date_from) qs.set("date_from", advApplied.date_from);
      if (advApplied.date_to) qs.set("date_to", advApplied.date_to);
      if (sortBy && sortDir) {
        qs.set("sortBy", sortBy);
        qs.set("sortDir", sortDir);
      }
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
  }, [page, search, statusFilter, paymentFilter, advApplied, sortBy, sortDir]);

  const handleSort = (key: string) => {
    setPage(1);
    if (sortBy !== key) {
      setSortBy(key);
      setSortDir("asc");
    } else if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortBy("");
      setSortDir("");
    }
  };
  const activeAdvCount = Object.values(advApplied).filter(Boolean).length;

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
        <div className="d-flex flex-wrap gap-2">
          <a href="/api/backend/crud/appointments?export=csv" className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-download-simple me-1" /> CSV
          </a>
          <a href="/api/backend/crud/appointments?export=xlsx" className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-file-xls me-1" /> Excel
          </a>
          <button
            type="button"
            onClick={() => {
              setAdvDraft({ ...advApplied });
              setFilterDrawerOpen(true);
            }}
            className={`btn btn-sm d-inline-flex align-items-center gap-1 ${
              activeAdvCount > 0 ? "btn-primary" : "btn-secondary"
            }`}
          >
            <i className="ph ph-funnel" /> Advance Filter
            {activeAdvCount > 0 && <span className="badge bg-white text-primary ms-1">{activeAdvCount}</span>}
          </button>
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
                <SortableTh sortKey="id" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="ID" />
                <SortableTh sortKey="patient_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Patient" />
                <SortableTh sortKey="appointment_date" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Date & Time" />
                <SortableTh sortKey="service_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Service & Clinic" />
                <SortableTh sortKey="doctor_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Doctor" />
                <SortableTh sortKey="total_amount" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Price" />
                <SortableTh sortKey="status" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Status" />
                <SortableTh sortKey="payment_status" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Payment" />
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
                        {(() => {
                          const videoUrl = r.meet_link || r.start_video_link || r.join_video_link;
                          const isGMeet =
                            r.meeting_type === "google_meet" ||
                            Boolean(r.meet_link) ||
                            String(videoUrl || "").includes("meet.google.com");
                          if (videoUrl) {
                            return (
                              <a
                                href={String(videoUrl)}
                                target="_blank"
                                rel="noreferrer"
                                className={`btn btn-sm ${isGMeet ? "btn-info text-white" : "btn-success"}`}
                                title={isGMeet ? "Join / Start Google Meet" : "Start Zoom Meeting"}
                              >
                                <i className="ph ph-video-camera" />
                              </a>
                            );
                          }
                          if (r.is_video_consult === 1 && !["cancelled", "checkout"].includes(r.status)) {
                            return (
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
                                title={
                                  r.doctor_google_connected
                                    ? "Generate Google Meet / Video Link"
                                    : r.organizer_fallback_ready
                                    ? "Generate Google Meet Link (via Admin/Clinic Organizer Fallback)"
                                    : r.organizer_scope_missing
                                    ? "Admin Google Account Missing Calendar Permission — Reconnect in My Profile"
                                    : "Generate Video Link (Doctor Google Calendar not yet synced)"
                                }
                              >
                                <i className="ph ph-video-camera-plus" />
                              </button>
                            );
                          }
                          return null;
                        })()}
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
      {filterDrawerOpen && mounted &&
        createPortal(
          <>
            <div
              className="react-offcanvas-backdrop"
              style={{ zIndex: 1085 }}
              onClick={() => setFilterDrawerOpen(false)}
            />
            <div className="offcanvas offcanvas-end show" style={{ width: 400, maxWidth: "100vw", zIndex: 1090 }}>
              <div className="offcanvas-header border-bottom">
                <h5 className="offcanvas-title fw-semibold mb-0">
                  <i className="ph ph-funnel me-2 text-primary" /> Advanced Filter
                </h5>
                <button type="button" className="btn-close" onClick={() => setFilterDrawerOpen(false)} aria-label="Close" />
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAdvApplied({ ...advDraft });
                  setPage(1);
                  setFilterDrawerOpen(false);
                }}
                className="offcanvas-body d-flex flex-column justify-content-between gap-3"
              >
                <div className="d-flex flex-column gap-3">
                  <div>
                    <label className="form-label small fw-semibold mb-1">Patient</label>
                    <select className="form-select" value={advDraft.user_id} onChange={(e) => setAdvDraft((p) => ({ ...p, user_id: e.target.value }))}>
                      <option value="">All Patients</option>
                      {filterOpts.customers.map((c) => (
                        <option key={c.id} value={c.id}>{`${c.first_name || ""} ${c.last_name || ""}`.trim() || `Patient #${c.id}`}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label small fw-semibold mb-1">Clinic</label>
                    <select className="form-select" value={advDraft.clinic_id} onChange={(e) => setAdvDraft((p) => ({ ...p, clinic_id: e.target.value }))}>
                      <option value="">All Clinics</option>
                      {filterOpts.clinics.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label small fw-semibold mb-1">Doctor</label>
                    <select className="form-select" value={advDraft.doctor_id} onChange={(e) => setAdvDraft((p) => ({ ...p, doctor_id: e.target.value }))}>
                      <option value="">All Doctors</option>
                      {filterOpts.doctors.map((d) => (
                        <option key={d.id} value={d.id}>{`Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim()}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label small fw-semibold mb-1">Service</label>
                    <select className="form-select" value={advDraft.service_id} onChange={(e) => setAdvDraft((p) => ({ ...p, service_id: e.target.value }))}>
                      <option value="">All Services</option>
                      {filterOpts.services.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label small fw-semibold mb-1">Consultation Type</label>
                    <select className="form-select" value={advDraft.consultation_type} onChange={(e) => setAdvDraft((p) => ({ ...p, consultation_type: e.target.value }))}>
                      <option value="">All Types</option>
                      <option value="in_clinic">In-Clinic</option>
                      <option value="online">Online / Video Consult</option>
                    </select>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold mb-1">Date From</label>
                      <input type="date" className="form-control" value={advDraft.date_from} onChange={(e) => setAdvDraft((p) => ({ ...p, date_from: e.target.value }))} />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold mb-1">Date To</label>
                      <input type="date" className="form-control" value={advDraft.date_to} onChange={(e) => setAdvDraft((p) => ({ ...p, date_to: e.target.value }))} />
                    </div>
                  </div>
                </div>
                <div className="pt-3 border-top d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-danger flex-fill"
                    onClick={() => {
                      const empty = { clinic_id: "", doctor_id: "", user_id: "", service_id: "", consultation_type: "", date_from: "", date_to: "" };
                      setAdvDraft(empty);
                      setAdvApplied(empty);
                      setStatusFilter("");
                      setPaymentFilter("");
                      setSearch("");
                      setPage(1);
                      setFilterDrawerOpen(false);
                    }}
                  >
                    Reset
                  </button>
                  <button type="submit" className="btn btn-primary flex-fill">
                    Apply Filter
                  </button>
                </div>
              </form>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}

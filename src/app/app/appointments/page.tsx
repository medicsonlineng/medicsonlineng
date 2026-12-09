"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { GlobalBookingOffcanvas } from "@/components/backend/GlobalBookingOffcanvas";
import { UserCell } from "@/components/backend/UserCell";
import { SortableTh } from "@/components/backend/SortableTh";
import { useApp } from "@/components/providers/AppProvider";
import { getGatewayDisplayLabel } from "@/lib/payment-gateways";
import type { SortDirection } from "@/lib/table-sort";
import {
  clearSwrClientCache,
  fetchCachedSelectResources,
  getSwrClientCache,
  setSwrClientCache,
} from "@/lib/client-select-cache";

interface ApptRow {
  id: number;
  appointment_date: string;
  appointment_time: string;
  status: string;
  total_amount: number;
  service_amount: number;
  service_price?: number;
  advance_paid_amount?: number;
  advance_payment_status?: number;
  cancellation_charge_amount?: number;
  user_id: number;
  patient_name: string;
  patient_email: string;
  patient_image: string;
  doctor_id: number;
  doctor_name: string;
  doctor_email?: string;
  doctor_image: string;
  clinic_id: number;
  clinic_name: string;
  service_id: number;
  service_name: string;
  is_video_consult?: number;
  payment_status: number;
  transaction_type: string;
  payment_method_label?: string;
  encounter_id: number | null;
  has_prescriptions?: boolean;
  start_video_link?: string | null;
  join_video_link?: string | null;
  meet_link?: string | null;
  meeting_type?: "google_meet" | "zoom" | null;
  doctor_google_connected?: boolean;
  organizer_fallback_ready?: boolean;
  organizer_scope_missing?: boolean;
}

interface FilterOptions {
  clinics: Array<{ id: number; name: string }>;
  doctors: Array<{ id: number; first_name?: string; last_name?: string }>;
  customers: Array<{ id: number; first_name?: string; last_name?: string }>;
  services: Array<{ id: number; name: string }>;
}

const STATUS_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-warning-subtle text-warning" },
  confirmed: { label: "Confirmed", cls: "bg-primary-subtle text-primary" },
  check_in: { label: "Check In", cls: "bg-info-subtle text-info" },
  checkout: { label: "Checkout", cls: "bg-success-subtle text-success" },
  cancelled: { label: "Cancelled", cls: "bg-danger-subtle text-danger" },
};

function formatDateDisplay(dStr: string): string {
  if (!dStr) return "-";
  const d = new Date(dStr);
  if (isNaN(d.getTime())) return dStr;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatTime12h(tStr: string): string {
  if (!tStr) return "";
  const clean = tStr.slice(0, 5);
  const [hh, mm] = clean.split(":");
  const h = Number(hh);
  if (!Number.isFinite(h)) return tStr;
  const period = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${mm || "00"} ${period}`;
}

export default function AppointmentsListPage() {
  const { user, hasPermission } = useApp();
  const [rows, setRows] = useState<ApptRow[]>([]);
  const [currency, setCurrency] = useState("₦");
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // PHP Bulk Selection (Admin / Demo Admin / Vendor only)
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState("");

  // Advance Filter Offcanvas state (PHP clinic_appointment/index_datatable.blade.php)
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [filterOpts, setFilterOpts] = useState<FilterOptions>({
    clinics: [],
    doctors: [],
    customers: [],
    services: [],
  });
  const [otherPatients, setOtherPatients] = useState<Array<{ id: number; first_name?: string; last_name?: string; relation?: string }>>([]);
  const [advDraft, setAdvDraft] = useState({
    clinic_id: "",
    doctor_id: "",
    user_id: "",
    other_patient: "",
    service_id: "",
    consultation_type: "",
    date_from: "",
    date_to: "",
  });
  const [advApplied, setAdvApplied] = useState({
    clinic_id: "",
    doctor_id: "",
    user_id: "",
    other_patient: "",
    service_id: "",
    consultation_type: "",
    date_from: "",
    date_to: "",
  });
  const [sortBy, setSortBy] = useState("");
  const [sortDir, setSortDir] = useState<SortDirection>("");

  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const isDoctorOnly =
    roles.includes("doctor") &&
    !roles.includes("admin") &&
    !roles.includes("demo_admin") &&
    !roles.includes("vendor");
  const isReceptionistOnly =
    roles.includes("receptionist") &&
    !roles.includes("admin") &&
    !roles.includes("demo_admin") &&
    !roles.includes("vendor");

  const showBulkActions = !isDoctorOnly && !isReceptionistOnly;
  const showDoctorColumn = !isDoctorOnly;
  const canAdd =
    hasPermission("add_clinic_appointment") ||
    roles.includes("admin") ||
    roles.includes("demo_admin") ||
    roles.includes("vendor") ||
    roles.includes("receptionist") ||
    isDoctorOnly;
  const canEditStatus =
    hasPermission("edit_clinic_appointment") ||
    roles.includes("admin") ||
    roles.includes("demo_admin") ||
    roles.includes("vendor") ||
    roles.includes("receptionist") ||
    isDoctorOnly;
  const canDelete =
    !isDoctorOnly &&
    (hasPermission("delete_clinic_appointment") ||
      roles.includes("admin") ||
      roles.includes("demo_admin") ||
      roles.includes("vendor"));

  useEffect(() => {
    setMounted(true);
    const loadFilterOpts = () => {
      fetchCachedSelectResources(
        ["clinics", "doctors", "customers", "services"],
        user?.id || "anon"
      )
        .then((dataByRes) => {
          setFilterOpts({
            clinics: (dataByRes.clinics || []) as FilterOptions["clinics"],
            doctors: (dataByRes.doctors || []) as FilterOptions["doctors"],
            customers: (dataByRes.customers || []) as FilterOptions["customers"],
            services: (dataByRes.services || []) as FilterOptions["services"],
          });
        })
        .catch(() => undefined);
    };
    if (filterDrawerOpen) {
      loadFilterOpts();
      return;
    }
    const timer = window.setTimeout(loadFilterOpts, 350);
    return () => window.clearTimeout(timer);
  }, [filterDrawerOpen, user?.id]);

  useEffect(() => {
    if (!advDraft.user_id) {
      setOtherPatients([]);
      setAdvDraft((p) => ({ ...p, other_patient: "" }));
      return;
    }
    fetch(`/api/backend/appointments?other_patients_for=${advDraft.user_id}`, {
      credentials: "include",
    })
      .then((r) => r.json())
      .then((d) => setOtherPatients(Array.isArray(d?.data) ? d.data : []))
      .catch(() => setOtherPatients([]));
  }, [advDraft.user_id]);

  const activeAdvCount = Object.values(advApplied).filter(Boolean).length;

  const loadData = useCallback(async (forceFresh = false) => {
    const sp = new URLSearchParams({ page: String(page), limit: "15" });
    if (search.trim()) sp.set("search", search.trim());
    if (statusFilter) sp.set("status", statusFilter);
    if (paymentFilter !== "") sp.set("payment_status", paymentFilter);
    if (advApplied.clinic_id) sp.set("clinic_id", advApplied.clinic_id);
    if (advApplied.doctor_id && showDoctorColumn) sp.set("doctor_id", advApplied.doctor_id);
    if (advApplied.user_id) sp.set("user_id", advApplied.user_id);
    if (advApplied.service_id) sp.set("service_id", advApplied.service_id);
    if (advApplied.consultation_type) sp.set("consultation_type", advApplied.consultation_type);
    if (advApplied.date_from) sp.set("date_from", advApplied.date_from);
    if (advApplied.date_to) sp.set("date_to", advApplied.date_to);
    if (sortBy && sortDir) {
      sp.set("sortBy", sortBy);
      sp.set("sortDir", sortDir);
    }

    const swrKey = `appts:${user?.id || 0}:${sp.toString()}`;
    const cached = !forceFresh
      ? getSwrClientCache<{ rows: ApptRow[]; currency: string; total: number; pages: number }>(swrKey)
      : null;
    if (cached) {
      setRows(cached.rows);
      setCurrency(cached.currency);
      setTotal(cached.total);
      setPages(cached.pages);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/backend/appointments?${sp.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      const d = await res.json();
      if (d.status) {
        const nextCurr = d.currency?.currency_symbol || "₦";
        const nextTotal = d.pagination?.total || 0;
        const nextPages = d.pagination?.pages || 1;
        setRows(d.data || []);
        setCurrency(nextCurr);
        setTotal(nextTotal);
        setPages(nextPages);
        setSelectedIds([]);
        setSwrClientCache(
          swrKey,
          { rows: d.data || [], currency: nextCurr, total: nextTotal, pages: nextPages },
          15_000
        );
      } else {
        toast.error(d.message || "Failed to load appointments.");
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, paymentFilter, advApplied, showDoctorColumn, sortBy, sortDir, user?.id]);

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

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusChange = async (row: ApptRow, newStatus: string) => {
    let reason: string | undefined;
    if (newStatus === "cancelled") {
      const promptRes = await Swal.fire({
        title: `Cancel Appointment #${row.id}?`,
        text: "Optionally enter the reason for cancellation:",
        input: "text",
        inputPlaceholder: "Cancellation reason...",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        confirmButtonText: "Confirm Cancel",
      });
      if (!promptRes.isConfirmed) return;
      reason = String(promptRes.value || "Cancelled by staff").trim();
    }

    const res = await fetch("/api/backend/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ id: row.id, status: newStatus, ...(reason ? { reason } : {}) }),
    });
    const d = await res.json();
    if (!d.status) return toast.error(d.message);
    toast.success(
      newStatus === "check_in" && d.encounter_id
        ? `Checked in — Encounter #${d.encounter_id} started!`
        : newStatus === "cancelled" && d.refund_amount > 0
        ? `Cancelled — ${currency}${d.refund_amount.toFixed(2)} refunded to wallet!`
        : `Status updated to ${STATUS_BADGE_MAP[newStatus]?.label || newStatus}.`
    );
    clearSwrClientCache();
    loadData(true);
  };

  const handlePaymentStatusChange = async (id: number, payStatus: number) => {
    const res = await fetch("/api/backend/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ id, payment_status: payStatus }),
    });
    const d = await res.json();
    if (!d.status) return toast.error(d.message);
    toast.success(payStatus === 1 ? "Payment marked as Paid." : "Payment set to Pending.");
    clearSwrClientCache();
    loadData(true);
  };

  const handleDelete = async (id: number) => {
    const confirm = await Swal.fire({
      title: `Delete Appointment #${id}?`,
      text: "This will archive the appointment record.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      confirmButtonText: "Delete",
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/backend/appointments?id=${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Appointment deleted.");
      clearSwrClientCache();
      loadData(true);
    } else {
      toast.error(d.message || "Delete failed.");
    }
  };

  const handleBulkApply = async () => {
    if (bulkAction !== "delete" || selectedIds.length === 0) return;
    const confirm = await Swal.fire({
      title: `Delete ${selectedIds.length} Appointment(s)?`,
      text: "Selected appointments will be permanently archived.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      confirmButtonText: "Yes, Delete All",
    });
    if (!confirm.isConfirmed) return;
    const res = await fetch(`/api/backend/appointments?ids=${selectedIds.join(",")}`, {
      method: "DELETE",
      credentials: "include",
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message || "Selected appointments deleted.");
      setBulkAction("");
      setSelectedIds([]);
      clearSwrClientCache();
      loadData(true);
    } else {
      toast.error(d.message || "Bulk delete failed.");
    }
  };

  const tableColSpan = 8 + (showBulkActions ? 1 : 0) + (showDoctorColumn ? 1 : 0);

  return (
    <div>
      {/* PHP Section Header Bar */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-0">Appointments</h4>
          <small className="text-muted">
            {isDoctorOnly
              ? "Manage your scheduled consultations, encounters, and video links"
              : "Manage clinic appointments, encounters, status & payments"}
          </small>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <a href="/api/backend/crud/appointments?export=csv" className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-download-simple me-1" /> CSV
          </a>
          <a href="/api/backend/crud/appointments?export=xlsx" className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-file-xls me-1" /> Excel
          </a>
          {canAdd && (
            <button type="button" onClick={() => setDrawerOpen(true)} className="btn btn-sm btn-primary">
              <i className="ph ph-plus-circle me-1" /> New
            </button>
          )}
        </div>
      </div>

      {/* Main Datatable Card matching PHP clinic_appointment/index_datatable.blade.php */}
      <div className="card border-0 shadow-sm">
        <div className="card-header bg-transparent py-3">
          <div className="row g-2 align-items-center">
            {showBulkActions && (
              <div className="col-xl-3 col-lg-4 d-flex gap-2">
                <select
                  className="form-select form-select-sm"
                  value={bulkAction}
                  onChange={(e) => setBulkAction(e.target.value)}
                  disabled={selectedIds.length === 0 || !canDelete}
                >
                  <option value="">No action ({selectedIds.length})</option>
                  {canDelete && <option value="delete">Delete</option>}
                </select>
                <button
                  type="button"
                  onClick={handleBulkApply}
                  disabled={!bulkAction || selectedIds.length === 0}
                  className={`btn btn-sm ${
                    !bulkAction || selectedIds.length === 0 ? "btn-gray" : "btn-primary"
                  }`}
                >
                  Apply
                </button>
              </div>
            )}

            <div className={showBulkActions ? "col-xl-2 col-lg-2 col-md-4" : "col-xl-3 col-md-4"}>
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

            <div className={showBulkActions ? "col-xl-2 col-lg-2 col-md-4" : "col-xl-3 col-md-4"}>
              <select
                className="form-select form-select-sm"
                value={paymentFilter}
                onChange={(e) => {
                  setPaymentFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Payments</option>
                <option value="1">Paid</option>
                <option value="0">Pending</option>
              </select>
            </div>

            <div className={showBulkActions ? "col-xl-3 col-lg-4 col-md-4" : "col-xl-4 col-md-4"}>
              <div className="input-group input-group-sm">
                <span className="input-group-text">
                  <i className="ph ph-magnifying-glass" />
                </span>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>

            <div className="col-xl-2 col-lg-12 text-xl-end">
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(true)}
                className={`btn btn-sm w-100 ${activeAdvCount > 0 ? "btn-primary" : "btn-outline-secondary"}`}
              >
                <i className="ph ph-funnel me-1" /> Filter{activeAdvCount > 0 ? ` (${activeAdvCount})` : ""}
              </button>
            </div>
          </div>
        </div>

        <style>{`
          .appt-compact-table table > :not(caption) > * > * {
            padding: 0.65rem 0.5rem !important;
          }
        `}</style>
        <div className="table-responsive appt-compact-table">
          <table className="table table-hover align-middle mb-0" style={{ fontSize: "0.85rem" }}>
            <thead className="table-light">
              <tr>
                {showBulkActions && (
                  <th className="ps-3" style={{ width: 32 }}>
                    <input
                      type="checkbox"
                      className="form-check-input"
                      aria-label="Select all appointments"
                      checked={rows.length > 0 && selectedIds.length === rows.length}
                      onChange={(e) => setSelectedIds(e.target.checked ? rows.map((r) => r.id) : [])}
                    />
                  </th>
                )}
                <SortableTh sortKey="id" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="ID" className={!showBulkActions ? "ps-3" : ""} />
                <SortableTh sortKey="patient_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Patient Name" />
                <SortableTh sortKey="appointment_date" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Date & Time" />
                <SortableTh sortKey="service_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Services" />
                <SortableTh sortKey="total_amount" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Price" />
                {showDoctorColumn && (
                  <SortableTh sortKey="doctor_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Doctor" />
                )}
                <SortableTh sortKey="status" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Status" />
                <SortableTh sortKey="payment_status" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Payment" />
                <th className="text-end pe-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={tableColSpan} className="text-center py-4">
                    <div className="spinner-border spinner-border-sm text-primary me-2" />
                    Loading appointments...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={tableColSpan} className="text-center py-5 text-muted">
                    No appointments match your current filter.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const stInfo = STATUS_BADGE_MAP[r.status] || {
                    label: r.status,
                    cls: "bg-secondary-subtle text-secondary",
                  };
                  const canToggleStatus = canEditStatus && (r.status === "pending" || r.status === "confirmed");
                  const methodLabel =
                    r.payment_method_label ||
                    (r.transaction_type ? getGatewayDisplayLabel(r.transaction_type) : "");

                  const videoUrl = r.meet_link || r.start_video_link || r.join_video_link;
                  const isGMeet =
                    r.meeting_type === "google_meet" ||
                    Boolean(r.meet_link) ||
                    String(videoUrl || "").includes("meet.google.com");

                  return (
                    <tr key={r.id}>
                      {showBulkActions && (
                        <td className="ps-3">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            aria-label={`Select appointment #${r.id}`}
                            checked={selectedIds.includes(r.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, r.id] : prev.filter((x) => x !== r.id)
                              )
                            }
                          />
                        </td>
                      )}

                      <td className={!showBulkActions ? "ps-3 text-nowrap" : "text-nowrap"}>
                        <Link
                          href={`/app/appointments/clinicAppointmentDetail/${r.id}`}
                          prefetch={false}
                          className="fw-bold text-primary text-decoration-none"
                        >
                          #{r.id}
                        </Link>
                      </td>

                      <td style={{ maxWidth: 162 }}>
                        <div style={{ maxWidth: 158 }}>
                          <UserCell
                            name={r.patient_name}
                            email={r.patient_email}
                            image={r.patient_image}
                            href={`/app/customers/patient_detail/${r.user_id}`}
                            size={32}
                          />
                        </div>
                      </td>

                      <td className="text-nowrap">
                        <div className="fw-semibold small">{formatDateDisplay(r.appointment_date)}</div>
                        <small className="text-muted">{formatTime12h(r.appointment_time)}</small>
                      </td>

                      <td style={{ maxWidth: 155 }}>
                        <div className="fw-semibold small text-truncate" style={{ maxWidth: 148 }} title={r.service_name}>
                          {r.service_name}
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-1 mt-1">
                          {r.is_video_consult === 1 && (
                            <span className="badge bg-info-subtle text-info font-size-10">
                              <i className="ph ph-video-camera me-1" /> Video Consult
                            </span>
                          )}
                          {!showDoctorColumn && r.clinic_name && (
                            <small className="text-muted text-truncate" style={{ maxWidth: 145 }}>{r.clinic_name}</small>
                          )}
                        </div>
                      </td>

                      <td className="fw-bold text-nowrap">
                        {currency}
                        {Number(r.total_amount || 0).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>

                      {showDoctorColumn && (
                        <td style={{ maxWidth: 162 }}>
                          <div style={{ maxWidth: 158 }}>
                            <UserCell
                              name={`Dr. ${r.doctor_name}`}
                              email={r.doctor_email || r.clinic_name}
                              image={r.doctor_image}
                              size={32}
                            />
                          </div>
                        </td>
                      )}

                      <td>
                        {canToggleStatus ? (
                          <select
                            value={r.status}
                            onChange={(e) => handleStatusChange(r, e.target.value)}
                            className="form-select form-select-sm"
                            style={{ minWidth: 108, maxWidth: 120 }}
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="check_in">Check In</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        ) : (
                          <span className={`badge rounded-pill px-2 py-1 text-capitalize ${stInfo.cls}`}>
                            {stInfo.label}
                          </span>
                        )}
                      </td>

                      <td>
                        {r.status === "cancelled" ? (
                          Number(r.payment_status) === 1 || Number(r.advance_paid_amount || 0) > 0 ? (
                            <div>
                              <span className="badge bg-info-subtle text-info rounded-pill px-2 py-1">
                                {Number(r.advance_paid_amount || 0) > 0 && Number(r.payment_status) !== 1
                                  ? "Advance Refund"
                                  : "Refunded"}
                              </span>
                              {methodLabel && (
                                <small className="text-muted d-block text-truncate mt-1" style={{ maxWidth: 110, fontSize: "0.72rem" }}>
                                  {methodLabel}
                                </small>
                              )}
                            </div>
                          ) : (
                            <span className="badge bg-danger-subtle text-danger rounded-pill px-2 py-1">
                              Cancelled
                            </span>
                          )
                        ) : Number(r.payment_status) === 1 ? (
                          <div>
                            <span className="badge bg-success-subtle text-success rounded-pill px-2 py-1">Paid</span>
                            {methodLabel && (
                              <small className="text-muted d-block text-truncate mt-1" style={{ maxWidth: 110, fontSize: "0.72rem" }}>
                                {methodLabel}
                              </small>
                            )}
                          </div>
                        ) : r.status === "checkout" && canEditStatus ? (
                          <select
                            className="form-select form-select-sm"
                            value={String(r.payment_status)}
                            onChange={(e) => handlePaymentStatusChange(r.id, Number(e.target.value))}
                            style={{ minWidth: 96 }}
                          >
                            <option value="0">
                              {Number(r.advance_paid_amount || 0) > 0 ? "Advance Paid" : "Pending"}
                            </option>
                            <option value="1">Paid</option>
                          </select>
                        ) : Number(r.advance_paid_amount || 0) > 0 ? (
                          <div>
                            <span className="badge bg-primary-subtle text-primary rounded-pill px-2 py-1">
                              Advance Paid
                            </span>
                            {methodLabel && (
                              <small className="text-muted d-block text-truncate mt-1" style={{ maxWidth: 110, fontSize: "0.72rem" }}>
                                {methodLabel}
                              </small>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span className="badge bg-warning-subtle text-warning rounded-pill px-2 py-1">
                              Pending
                            </span>
                            {methodLabel && (
                              <small className="text-muted d-block text-truncate mt-1" style={{ maxWidth: 110, fontSize: "0.72rem" }}>
                                {methodLabel}
                              </small>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="text-end text-nowrap pe-3">
                        <div className="d-inline-flex gap-1 align-items-center">
                          {r.status === "check_in" && canEditStatus && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(r, "checkout")}
                              className="btn btn-sm btn-outline-success"
                              title="Checkout Appointment"
                            >
                              <i className="ph ph-check-circle" />
                            </button>
                          )}

                          {videoUrl ? (
                            <a
                              href={String(videoUrl)}
                              target="_blank"
                              rel="noreferrer"
                              className={`btn btn-sm ${isGMeet ? "btn-info text-white" : "btn-success"}`}
                              title={isGMeet ? "Join / Start Google Meet" : "Start Zoom Meeting"}
                            >
                              <i className="ph ph-video-camera" />
                            </a>
                          ) : (
                            r.is_video_consult === 1 &&
                            !["cancelled", "checkout"].includes(r.status) && (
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
                                    ? "Generate Video Meeting Link"
                                    : r.organizer_fallback_ready
                                    ? "Generate Google Meet Link (via Admin Organizer)"
                                    : r.organizer_scope_missing
                                    ? "Admin Google Account Missing Calendar Permission"
                                    : "Generate Video Link"
                                }
                              >
                                <i className="ph ph-video-camera-plus" />
                              </button>
                            )
                          )}

                          {r.encounter_id && (
                            <Link
                              href={`/app/encounter/encounter-detail-page/${r.encounter_id}`}
                              prefetch={false}
                              className="btn btn-sm btn-outline-primary"
                              title="Encounter Detail"
                            >
                              <i className="ph ph-squares-four" />
                            </Link>
                          )}

                          {!isDoctorOnly && r.has_prescriptions && r.encounter_id && (
                            <Link
                              href={`/app/encounter/encounter-detail-page/${r.encounter_id}`}
                              prefetch={false}
                              className="btn btn-sm btn-outline-secondary"
                              title="View Prescriptions"
                            >
                              <i className="ph ph-pill" />
                            </Link>
                          )}

                          {Number(r.payment_status) === 1 && r.status === "checkout" && (
                            <a
                              href={`/api/frontend/invoice/${r.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm btn-primary-subtle"
                              title="Download Invoice PDF"
                            >
                              <i className="ph ph-file-pdf" />
                            </a>
                          )}

                          <Link
                            href={`/app/appointments/clinicAppointmentDetail/${r.id}`}
                            prefetch={false}
                            className="btn btn-sm btn-outline-info"
                            title="View Details"
                          >
                            <i className="ph ph-eye" />
                          </Link>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(r.id)}
                              className="btn btn-sm btn-outline-danger"
                              title="Delete Appointment"
                            >
                              <i className="ph ph-trash" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="card-footer bg-transparent d-flex justify-content-between align-items-center py-3">
          <small className="text-muted">
            Showing {rows.length} of {total} appointments
          </small>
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

      {filterDrawerOpen &&
        mounted &&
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
                  <i className="ph ph-funnel me-2 text-primary" /> Filter By
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setFilterDrawerOpen(false)}
                  aria-label="Close"
                />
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
                    <label className="form-label small fw-semibold mb-1">Patient Name</label>
                    <select
                      className="form-select"
                      value={advDraft.user_id}
                      onChange={(e) => setAdvDraft((p) => ({ ...p, user_id: e.target.value }))}
                    >
                      <option value="">All Patients</option>
                      {filterOpts.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {`${c.first_name || ""} ${c.last_name || ""}`.trim() || `Patient #${c.id}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  {otherPatients.length > 0 && (
                    <div>
                      <label className="form-label small fw-semibold mb-1">Other Patient (Dependent)</label>
                      <select
                        className="form-select"
                        value={advDraft.other_patient}
                        onChange={(e) => setAdvDraft((p) => ({ ...p, other_patient: e.target.value }))}
                      >
                        <option value="">All Dependents</option>
                        {otherPatients.map((op) => (
                          <option key={op.id} value={op.id}>
                            {`${op.first_name || ""} ${op.last_name || ""}`.trim()}
                            {op.relation ? ` (${op.relation})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="form-label small fw-semibold mb-1">Clinic</label>
                    <select
                      className="form-select"
                      value={advDraft.clinic_id}
                      onChange={(e) => setAdvDraft((p) => ({ ...p, clinic_id: e.target.value }))}
                    >
                      <option value="">All Clinics</option>
                      {filterOpts.clinics.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {showDoctorColumn && (
                    <div>
                      <label className="form-label small fw-semibold mb-1">Doctor Name</label>
                      <select
                        className="form-select"
                        value={advDraft.doctor_id}
                        onChange={(e) => setAdvDraft((p) => ({ ...p, doctor_id: e.target.value }))}
                      >
                        <option value="">All Doctors</option>
                        {filterOpts.doctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {`Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim()}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="form-label small fw-semibold mb-1">Service Name</label>
                    <select
                      className="form-select"
                      value={advDraft.service_id}
                      onChange={(e) => setAdvDraft((p) => ({ ...p, service_id: e.target.value }))}
                    >
                      <option value="">All Services</option>
                      {filterOpts.services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="form-label small fw-semibold mb-1">Consultation Type</label>
                    <select
                      className="form-select"
                      value={advDraft.consultation_type}
                      onChange={(e) => setAdvDraft((p) => ({ ...p, consultation_type: e.target.value }))}
                    >
                      <option value="">All Types</option>
                      <option value="in_clinic">In-Clinic</option>
                      <option value="online">Online / Video Consult</option>
                    </select>
                  </div>

                  <div className="row g-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold mb-1">Date From</label>
                      <input
                        type="date"
                        className="form-control"
                        value={advDraft.date_from}
                        onChange={(e) => setAdvDraft((p) => ({ ...p, date_from: e.target.value }))}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold mb-1">Date To</label>
                      <input
                        type="date"
                        className="form-control"
                        value={advDraft.date_to}
                        onChange={(e) => setAdvDraft((p) => ({ ...p, date_to: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-top d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-danger flex-fill"
                    onClick={() => {
                      const empty = {
                        clinic_id: "",
                        doctor_id: "",
                        user_id: "",
                        other_patient: "",
                        service_id: "",
                        consultation_type: "",
                        date_from: "",
                        date_to: "",
                      };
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
                    Apply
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

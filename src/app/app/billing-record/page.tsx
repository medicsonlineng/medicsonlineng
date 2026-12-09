"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { UserCell } from "@/components/backend/UserCell";
import { useApp } from "@/components/providers/AppProvider";
import { SortableTh } from "@/components/backend/SortableTh";
import type { SortDirection } from "@/lib/table-sort";

type OptionItem = { id: number; label: string };

interface BillingRow {
  id: number;
  encounter_id?: number;
  appointment_id?: number | null;
  user_id?: number;
  clinic_id?: number;
  doctor_id?: number;
  service_id?: number;
  patient_name?: string;
  patient_email?: string;
  patient_image?: string;
  clinic_name?: string;
  clinic_image?: string;
  doctor_name?: string;
  doctor_email?: string;
  doctor_image?: string;
  service_name?: string;
  service_amount?: number;
  discount_amount?: number;
  final_discount_value?: number;
  final_tax_amount?: number;
  bed_charges?: number;
  total_amount?: number;
  final_total_amount?: number;
  tax_data?: string;
  date?: string;
  payment_status?: number;
  payment_method?: string;
  currency_symbol?: string;
  inv_prefix?: string;
}

export default function BillingRecordsPage() {
  const { user, hasPermission } = useApp();
  const [rows, setRows] = useState<BillingRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  // PHP Filter Bar + Advance Filter
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [clinicFilter, setClinicFilter] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("");
  const [patientFilter, setPatientFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState("");
  const [sortDir, setSortDir] = useState<SortDirection>("");

  // Select options for filter & edit/create drawer
  const [clinics, setClinics] = useState<OptionItem[]>([]);
  const [doctors, setDoctors] = useState<OptionItem[]>([]);
  const [patients, setPatients] = useState<OptionItem[]>([]);
  const [services, setServices] = useState<OptionItem[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<Array<{ id: string; label: string }>>([]);

  // Bulk select
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState("");

  // Edit/Create Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<BillingRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState<Record<string, string | number>>({});

  // PHP Billing Invoice Modal (billing_detail.blade.php parity)
  const [invoiceRow, setInvoiceRow] = useState<BillingRow | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const roleList = Array.isArray(user?.roles) ? user.roles : [];
  const isDoctorOnly = roleList.includes("doctor") && !roleList.includes("admin") && !roleList.includes("demo_admin") && !roleList.includes("vendor");
  const canCreate = !isDoctorOnly && hasPermission("add_billing_record");
  const canEdit = hasPermission("edit_billing_record") || roleList.includes("admin") || roleList.includes("vendor") || roleList.includes("receptionist");
  const canDelete = !isDoctorOnly && (hasPermission("delete_billing_record") || roleList.includes("admin") || roleList.includes("vendor"));

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "15" });
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter !== "") qs.set("payment_status", statusFilter);
      if (clinicFilter) qs.set("clinic_id", clinicFilter);
      if (doctorFilter) qs.set("doctor_id", doctorFilter);
      if (patientFilter) qs.set("user_id", patientFilter);
      if (serviceFilter) qs.set("service_id", serviceFilter);
      if (dateFrom) qs.set("date_from", dateFrom);
      if (dateTo) qs.set("date_to", dateTo);
      if (sortBy && sortDir) {
        qs.set("sortBy", sortBy);
        qs.set("sortDir", sortDir);
      }

      const res = await fetch(`/api/backend/crud/billing-records?${qs.toString()}`, { credentials: "include" });
      const d = await res.json();
      if (d.status) {
        setRows(d.data || []);
        setTotal(d.pagination?.total ?? d.total ?? 0);
        setPages(Math.max(1, d.pagination?.pages ?? d.pages ?? 1));
      } else {
        toast.error(d.message || "Failed to load billing records.");
      }
    } catch {
      toast.error("Failed to fetch billing records.");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, clinicFilter, doctorFilter, patientFilter, serviceFilter, dateFrom, dateTo, sortBy, sortDir]);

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

  // Load filter/drawer options once
  useEffect(() => {
    const fetchOpt = async (resName: string, labelBuilder: (r: Record<string, unknown>) => string) => {
      try {
        const res = await fetch(`/api/backend/crud/${resName}?limit=200`, { credentials: "include" });
        const d = await res.json();
        if (!d.status || !Array.isArray(d.data)) return [];
        return d.data.map((r: Record<string, unknown>) => ({ id: Number(r.id), label: labelBuilder(r) }));
      } catch {
        return [];
      }
    };

    Promise.all([
      fetchOpt("clinics", (r) => String(r.name || `Clinic #${r.id}`)),
      fetchOpt("doctors", (r) => `Dr. ${String(r.first_name || "")} ${String(r.last_name || "")}`.trim()),
      fetchOpt("customers", (r) => `${String(r.first_name || "")} ${String(r.last_name || "")}`.trim()),
      fetchOpt("services", (r) => String(r.name || `Service #${r.id}`)),
      fetch("/api/backend/select-options?resources=payment_methods", { credentials: "include" })
        .then((r) => r.json())
        .then((d) =>
          Array.isArray(d?.data?.payment_methods)
            ? d.data.payment_methods.map((g: { method_id?: string; label?: string }) => ({
                id: String(g.method_id || "").toLowerCase(),
                label: String(g.label || g.method_id || ""),
              }))
            : []
        )
        .catch(() => []),
    ]).then(([cl, doc, pat, svc, pms]) => {
      setClinics(cl);
      setDoctors(doc);
      setPatients(pat);
      setServices(svc);
      setPaymentMethods(pms);
    });
  }, []);

  const openCreate = () => {
    setEditingRow(null);
    setFormState({
      encounter_id: "",
      user_id: "",
      clinic_id: clinics[0]?.id ? String(clinics[0].id) : "",
      doctor_id: "",
      service_id: "",
      service_name: "",
      service_amount: 0,
      discount_amount: 0,
      bed_charges: 0,
      final_tax_amount: 0,
      total_amount: 0,
      final_total_amount: 0,
      date: new Date().toISOString().slice(0, 10),
      payment_status: 0,
      payment_method: paymentMethods[0]?.id || "",
    });
    setDrawerOpen(true);
  };

  const openEdit = (row: BillingRow) => {
    setEditingRow(row);
    const totalAmt = Number(row.final_total_amount || row.total_amount || 0);
    setFormState({
      encounter_id: row.encounter_id || "",
      user_id: row.user_id || "",
      clinic_id: row.clinic_id || "",
      doctor_id: row.doctor_id || "",
      service_id: row.service_id || "",
      service_name: row.service_name || "",
      service_amount: Number(row.service_amount ?? row.total_amount ?? 0),
      discount_amount: Number(row.discount_amount ?? row.final_discount_value ?? 0),
      bed_charges: Number(row.bed_charges ?? 0),
      final_tax_amount: Number(row.final_tax_amount ?? 0),
      total_amount: Number(row.total_amount ?? totalAmt),
      final_total_amount: totalAmt,
      date: row.date || new Date().toISOString().slice(0, 10),
      payment_status: Number(row.payment_status ?? 0),
      payment_method: row.payment_method || paymentMethods[0]?.id || "",
    });
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const svcMatch = services.find((s) => String(s.id) === String(formState.service_id));
      const serviceAmt = Number(formState.service_amount || 0);
      const discountAmt = Number(formState.discount_amount || 0);
      const bedAmt = Number(formState.bed_charges || 0);
      const taxAmt = Number(formState.final_tax_amount || 0);
      const computedFinal = Math.max(0, serviceAmt - discountAmt + bedAmt + taxAmt);
      const payload = {
        ...formState,
        ...(editingRow ? { id: editingRow.id } : {}),
        service_name: String(formState.service_name || svcMatch?.label || ""),
        total_amount: Number(formState.total_amount || serviceAmt || computedFinal),
        final_total_amount: Number(formState.final_total_amount || computedFinal),
        payment_status: Number(formState.payment_status || 0),
      };
      const res = await fetch("/api/backend/crud/billing-records", {
        method: editingRow ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!d.status) {
        toast.error(d.message || "Failed to save billing record.");
        return;
      }
      toast.success(d.message || "Billing record saved.");
      setDrawerOpen(false);
      loadData();
    } catch {
      toast.error("Failed to save billing record.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    const result = await Swal.fire({
      title: "Are you sure?",
      text: "This billing record will be removed.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    });
    if (!result.isConfirmed) return;
    const res = await fetch(`/api/backend/crud/billing-records?id=${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Billing record deleted.");
      loadData();
    } else {
      toast.error(d.message || "Delete failed.");
    }
  };

  const handleBulkDelete = async () => {
    if (bulkAction !== "delete" || selectedIds.length === 0) return;
    const res = await fetch("/api/backend/crud/billing-records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ _action: "bulk", bulk_type: "delete", ids: selectedIds }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message || "Deleted selected billing records.");
      setSelectedIds([]);
      setBulkAction("");
      loadData();
    } else {
      toast.error(d.message || "Bulk action failed.");
    }
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setClinicFilter("");
    setDoctorFilter("");
    setPatientFilter("");
    setServiceFilter("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const formatMoney = (val: unknown, symbol = "₦") =>
    `${symbol}${Number(val || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const parsedTaxes = (raw: unknown): Array<{ title: string; value?: number; type?: string; amount?: number }> => {
    if (!raw) return [];
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const activeFilterCount = [clinicFilter, doctorFilter, patientFilter, serviceFilter, dateFrom, dateTo].filter(Boolean).length;

  const drawerNode =
    drawerOpen && mounted
      ? createPortal(
          <>
            <div className="react-offcanvas-backdrop" style={{ zIndex: 1085 }} onClick={() => setDrawerOpen(false)} />
            <div className="offcanvas offcanvas-end show" style={{ width: 540, maxWidth: "100vw", zIndex: 1090 }}>
              <div className="offcanvas-header border-bottom">
                <h5 className="offcanvas-title fw-semibold mb-0">
                  {editingRow ? `Edit Billing Record #${editingRow.id}` : "New Billing Record"}
                </h5>
                <button type="button" className="btn-close" onClick={() => setDrawerOpen(false)} />
              </div>
              <form onSubmit={handleSave} className="offcanvas-body d-flex flex-column">
                <div className="row g-3 flex-grow-1">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Encounter ID</label>
                    <input
                      type="number"
                      className="form-control"
                      required
                      value={formState.encounter_id ?? ""}
                      onChange={(e) => setFormState({ ...formState, encounter_id: e.target.value })}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Billing Date</label>
                    <input
                      type="date"
                      className="form-control"
                      required
                      value={formState.date ?? ""}
                      onChange={(e) => setFormState({ ...formState, date: e.target.value })}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Patient</label>
                    <select
                      className="form-select"
                      required
                      value={String(formState.user_id ?? "")}
                      onChange={(e) => setFormState({ ...formState, user_id: e.target.value })}
                    >
                      <option value="">Select Patient</option>
                      {patients.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Clinic</label>
                    <select
                      className="form-select"
                      required
                      value={String(formState.clinic_id ?? "")}
                      onChange={(e) => setFormState({ ...formState, clinic_id: e.target.value })}
                    >
                      <option value="">Select Clinic</option>
                      {clinics.map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Doctor</label>
                    <select
                      className="form-select"
                      required
                      value={String(formState.doctor_id ?? "")}
                      onChange={(e) => setFormState({ ...formState, doctor_id: e.target.value })}
                    >
                      <option value="">Select Doctor</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>{d.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Service</label>
                    <select
                      className="form-select"
                      value={String(formState.service_id ?? "")}
                      onChange={(e) => {
                        const match = services.find((s) => String(s.id) === e.target.value);
                        setFormState({
                          ...formState,
                          service_id: e.target.value,
                          service_name: match?.label || String(formState.service_name || ""),
                        });
                      }}
                    >
                      <option value="">Select Service</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Service Amount</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      required
                      value={formState.service_amount ?? 0}
                      onChange={(e) => setFormState({ ...formState, service_amount: e.target.value })}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Discount Amount</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      value={formState.discount_amount ?? 0}
                      onChange={(e) => setFormState({ ...formState, discount_amount: e.target.value })}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Bed Charges</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      value={formState.bed_charges ?? 0}
                      onChange={(e) => setFormState({ ...formState, bed_charges: e.target.value })}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Exclusive Tax Amount</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      value={formState.final_tax_amount ?? 0}
                      onChange={(e) => setFormState({ ...formState, final_tax_amount: e.target.value })}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Final Total Amount</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      required
                      value={formState.final_total_amount ?? 0}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          final_total_amount: e.target.value,
                          total_amount: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Payment Status</label>
                    <select
                      className="form-select"
                      value={String(formState.payment_status ?? 0)}
                      onChange={(e) => setFormState({ ...formState, payment_status: Number(e.target.value) })}
                    >
                      <option value="0">Pending</option>
                      <option value="1">Paid</option>
                    </select>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Active Payment Method</label>
                    <select
                      className="form-select"
                      value={String(formState.payment_method ?? "")}
                      onChange={(e) => setFormState({ ...formState, payment_method: e.target.value })}
                    >
                      {paymentMethods.length === 0 ? (
                        <option value="">No active payment methods enabled</option>
                      ) : (
                        paymentMethods.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>
                <div className="pt-3 mt-4 border-top d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-light" onClick={() => setDrawerOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="btn btn-primary px-4">
                    {saving ? "Saving..." : "Save Record"}
                  </button>
                </div>
              </form>
            </div>
          </>,
          document.body
        )
      : null;

  const invoiceModal =
    invoiceRow && mounted
      ? createPortal(
          <>
            <div className="react-offcanvas-backdrop" style={{ zIndex: 1085 }} onClick={() => setInvoiceRow(null)} />
            <div className="modal show d-block" tabIndex={-1} style={{ zIndex: 1090 }}>
              <div className="modal-dialog modal-lg modal-dialog-centered">
                <div className="modal-content border-0 shadow-lg">
                  <div className="modal-header border-bottom">
                    <div>
                      <h5 className="modal-title fw-bold mb-0">
                        Billing Invoice {(invoiceRow.inv_prefix || "INV-")}{invoiceRow.encounter_id || invoiceRow.id}
                      </h5>
                      <small className="text-muted">Official Encounter Billing Summary • {invoiceRow.date}</small>
                    </div>
                    <button type="button" className="btn-close" onClick={() => setInvoiceRow(null)} />
                  </div>
                  <div className="modal-body p-4">
                    <div className="row g-3 mb-4">
                      <div className="col-md-4">
                        <div className="p-3 rounded bg-body-tertiary h-100">
                          <div className="text-muted small text-uppercase fw-semibold mb-1">Patient</div>
                          <div className="fw-semibold">{invoiceRow.patient_name || `Patient #${invoiceRow.user_id}`}</div>
                          <small className="text-muted">{invoiceRow.patient_email || ""}</small>
                        </div>
                      </div>
                      <div className="col-md-4">
                        <div className="p-3 rounded bg-body-tertiary h-100">
                          <div className="text-muted small text-uppercase fw-semibold mb-1">Hospital / Clinic</div>
                          <div className="fw-semibold">{invoiceRow.clinic_name || `Clinic #${invoiceRow.clinic_id}`}</div>
                          <small className="text-muted">Encounter #{invoiceRow.encounter_id}</small>
                        </div>
                      </div>
                      <div className="col-md-4">
                        <div className="p-3 rounded bg-body-tertiary h-100">
                          <div className="text-muted small text-uppercase fw-semibold mb-1">Attending Doctor</div>
                          <div className="fw-semibold">{invoiceRow.doctor_name || `Doctor #${invoiceRow.doctor_id}`}</div>
                          <span className={`badge mt-1 ${Number(invoiceRow.payment_status) === 1 ? "bg-success-subtle text-success" : "bg-warning-subtle text-warning"}`}>
                            {Number(invoiceRow.payment_status) === 1 ? "PAID" : "PENDING"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="table-responsive border rounded mb-3">
                      <table className="table table-sm mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Description</th>
                            <th className="text-end">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td>{invoiceRow.service_name || "Medical Consultation"}</td>
                            <td className="text-end">{formatMoney(invoiceRow.service_amount ?? invoiceRow.total_amount, invoiceRow.currency_symbol || "₦")}</td>
                          </tr>
                          {Number(invoiceRow.bed_charges || 0) > 0 && (
                            <tr>
                              <td>Inpatient / Bed Allocation Charges (100% Hospital)</td>
                              <td className="text-end">{formatMoney(invoiceRow.bed_charges, invoiceRow.currency_symbol || "₦")}</td>
                            </tr>
                          )}
                          {Number(invoiceRow.discount_amount || invoiceRow.final_discount_value || 0) > 0 && (
                            <tr className="text-success">
                              <td>Discount</td>
                              <td className="text-end">-{formatMoney(invoiceRow.discount_amount || invoiceRow.final_discount_value, invoiceRow.currency_symbol || "₦")}</td>
                            </tr>
                          )}
                          {parsedTaxes(invoiceRow.tax_data).map((t, idx) => (
                            <tr key={idx}>
                              <td className="text-muted">
                                Tax: {t.title} ({t.type === "percent" ? `${t.value || 0}%` : formatMoney(t.value, invoiceRow.currency_symbol || "₦")})
                              </td>
                              <td className="text-end">{formatMoney(t.amount || 0, invoiceRow.currency_symbol || "₦")}</td>
                            </tr>
                          ))}
                          {parsedTaxes(invoiceRow.tax_data).length === 0 && Number(invoiceRow.final_tax_amount || 0) > 0 && (
                            <tr>
                              <td className="text-muted">Total Exclusive Tax</td>
                              <td className="text-end">{formatMoney(invoiceRow.final_tax_amount, invoiceRow.currency_symbol || "₦")}</td>
                            </tr>
                          )}
                          <tr className="table-light fw-bold">
                            <td>Final Total</td>
                            <td className="text-end text-primary fs-6">
                              {formatMoney(invoiceRow.final_total_amount || invoiceRow.total_amount, invoiceRow.currency_symbol || "₦")}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div className="modal-footer border-top d-flex justify-content-between">
                    <Link
                      href={`/app/encounter/encounter-detail-page/${invoiceRow.encounter_id}`}
                      className="btn btn-outline-info btn-sm"
                    >
                      <i className="ph ph-grid-four me-1" /> Open Encounter Detail
                    </Link>
                    <div className="d-flex gap-2">
                      <button type="button" className="btn btn-light btn-sm" onClick={() => setInvoiceRow(null)}>
                        Close
                      </button>
                      <a
                        href={`/api/frontend/invoice/${invoiceRow.id}?type=billing`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary btn-sm"
                      >
                        <i className="ph ph-file-pdf me-1" /> Download PDF Invoice
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <div>
      {/* Header */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Billing Records</h4>
          <p className="text-muted small mb-0">Encounter billing ledger, status filters, and official PDF invoices</p>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <a href="/api/backend/crud/billing-records?export=csv" className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-download-simple me-1" /> CSV
          </a>
          <a href="/api/backend/crud/billing-records?export=xlsx" className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-file-xls me-1" /> Excel
          </a>
          {canCreate && (
            <button type="button" onClick={openCreate} className="btn btn-sm btn-primary">
              <i className="ph ph-plus-circle me-1" /> New Billing Record
            </button>
          )}
        </div>
      </div>

      {/* Main Card */}
      <div className="card border-0 shadow-sm">
        <div className="card-header bg-transparent border-bottom py-3">
          <div className="row g-2 align-items-center">
            <div className="col-lg-3 col-md-4 d-flex gap-2">
              <select
                className="form-select form-select-sm"
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                disabled={selectedIds.length === 0 || !canDelete}
              >
                <option value="">Quick Action ({selectedIds.length})</option>
                {canDelete && <option value="delete">Delete Selected</option>}
              </select>
              <button
                type="button"
                className={`btn btn-sm ${!bulkAction || selectedIds.length === 0 ? "btn-gray" : "btn-primary"}`}
                disabled={!bulkAction || selectedIds.length === 0}
                onClick={handleBulkDelete}
              >
                Apply
              </button>
            </div>

            <div className="col-lg-2 col-md-3">
              <select
                className="form-select form-select-sm"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Payment Status</option>
                <option value="0">Pending</option>
                <option value="1">Paid</option>
              </select>
            </div>

            <div className="col-lg-5 col-md-5">
              <div className="input-group input-group-sm">
                <span className="input-group-text"><i className="ph ph-magnifying-glass" /></span>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search encounter #, patient, clinic, doctor, or service..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>

            <div className="col-lg-2 text-lg-end">
              <button
                type="button"
                onClick={() => setShowFilters((s) => !s)}
                className={`btn btn-sm w-100 ${showFilters || activeFilterCount > 0 ? "btn-primary" : "btn-outline-secondary"}`}
              >
                <i className="ph ph-funnel me-1" /> Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </button>
            </div>
          </div>

          {showFilters && (
            <div className="mt-3 pt-3 border-top">
              <div className="row g-2 align-items-end">
                <div className="col-md-2">
                  <label className="form-label small text-muted mb-1">Clinic</label>
                  <select className="form-select form-select-sm" value={clinicFilter} onChange={(e) => { setClinicFilter(e.target.value); setPage(1); }}>
                    <option value="">All Clinics</option>
                    {clinics.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>
                <div className="col-md-2">
                  <label className="form-label small text-muted mb-1">Doctor</label>
                  <select className="form-select form-select-sm" value={doctorFilter} onChange={(e) => { setDoctorFilter(e.target.value); setPage(1); }}>
                    <option value="">All Doctors</option>
                    {doctors.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                </div>
                <div className="col-md-2">
                  <label className="form-label small text-muted mb-1">Patient</label>
                  <select className="form-select form-select-sm" value={patientFilter} onChange={(e) => { setPatientFilter(e.target.value); setPage(1); }}>
                    <option value="">All Patients</option>
                    {patients.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                </div>
                <div className="col-md-2">
                  <label className="form-label small text-muted mb-1">Service</label>
                  <select className="form-select form-select-sm" value={serviceFilter} onChange={(e) => { setServiceFilter(e.target.value); setPage(1); }}>
                    <option value="">All Services</option>
                    {services.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
                <div className="col-md-2">
                  <label className="form-label small text-muted mb-1">Date From</label>
                  <input type="date" className="form-control form-control-sm" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} />
                </div>
                <div className="col-md-2 d-flex gap-1 align-items-end">
                  <div className="flex-grow-1">
                    <label className="form-label small text-muted mb-1">Date To</label>
                    <input type="date" className="form-control form-control-sm" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} />
                  </div>
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={resetFilters} title="Reset Filters">
                    <i className="ph ph-arrow-counter-clockwise" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Exact PHP Table Columns Order */}
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th style={{ width: 38 }}>
                  <input
                    type="checkbox"
                    className="form-check-input"
                    checked={rows.length > 0 && selectedIds.length === rows.length}
                    onChange={(e) => setSelectedIds(e.target.checked ? rows.map((r) => Number(r.id)) : [])}
                  />
                </th>
                <SortableTh sortKey="encounter_id" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Encounter #" />
                <SortableTh sortKey="patient_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Patient Name" />
                <SortableTh sortKey="clinic_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Clinic Name" />
                <SortableTh sortKey="doctor_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Doctor Name" />
                <SortableTh sortKey="service_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Service" />
                <SortableTh sortKey="final_total_amount" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Total Amount" />
                <SortableTh sortKey="date" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Date" />
                <SortableTh sortKey="payment_status" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Payment Status" />
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="text-center py-4">
                    <div className="spinner-border spinner-border-sm text-primary me-2" />
                    Loading billing records...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-5 text-muted">
                    No billing records found.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const id = Number(r.id);
                  const isPaid = Number(r.payment_status) === 1;
                  const finalTotal = Number(r.final_total_amount || r.total_amount || 0);
                  const curr = r.currency_symbol || "₦";
                  return (
                    <tr key={id}>
                      <td>
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={selectedIds.includes(id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                            )
                          }
                        />
                      </td>
                      <td>
                        {r.encounter_id ? (
                          <Link href={`/app/encounter/encounter-detail-page/${r.encounter_id}`} className="fw-bold text-primary text-decoration-none">
                            #{r.encounter_id}
                          </Link>
                        ) : (
                          <span>#{r.id}</span>
                        )}
                      </td>
                      <td>
                        <UserCell
                          name={r.patient_name || `Patient #${r.user_id || "-"}`}
                          email={r.patient_email}
                          image={r.patient_image}
                          href={r.user_id ? `/app/customers/patient_detail/${r.user_id}` : undefined}
                        />
                      </td>
                      <td>
                        <UserCell
                          name={r.clinic_name || `Clinic #${r.clinic_id || "-"}`}
                          image={r.clinic_image}
                          size={34}
                        />
                      </td>
                      <td>
                        <UserCell
                          name={r.doctor_name || `Doctor #${r.doctor_id || "-"}`}
                          email={r.doctor_email}
                          image={r.doctor_image}
                        />
                      </td>
                      <td>
                        <span className="fw-medium">{r.service_name || "-"}</span>
                      </td>
                      <td>
                        <div className="fw-bold">{formatMoney(finalTotal, curr)}</div>
                        {(Number(r.bed_charges || 0) > 0 || Number(r.final_tax_amount || 0) > 0) && (
                          <small className="text-muted d-block">
                            {Number(r.bed_charges || 0) > 0 ? `Bed: ${formatMoney(r.bed_charges, curr)} ` : ""}
                            {Number(r.final_tax_amount || 0) > 0 ? `Tax: ${formatMoney(r.final_tax_amount, curr)}` : ""}
                          </small>
                        )}
                      </td>
                      <td className="text-nowrap">{r.date || "-"}</td>
                      <td>
                        {isPaid ? (
                          <span className="badge bg-success-subtle text-success">Paid</span>
                        ) : (
                          <span className="badge bg-warning-subtle text-warning">Pending</span>
                        )}
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-1">
                          {!isPaid && canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(r)}
                              className="btn btn-sm btn-outline-primary"
                              title="Edit / Collect Payment"
                            >
                              <i className="ph ph-pencil-simple" />
                            </button>
                          )}
                          {isPaid && (
                            <button
                              type="button"
                              onClick={() => setInvoiceRow(r)}
                              className="btn btn-sm btn-outline-success"
                              title="View Invoice & Download PDF"
                            >
                              <i className="ph ph-file-pdf" />
                            </button>
                          )}
                          {r.encounter_id != null && (
                            <Link
                              href={`/app/encounter/encounter-detail-page/${r.encounter_id}`}
                              className="btn btn-sm btn-outline-info"
                              title="Encounter Detail"
                            >
                              <i className="ph ph-grid-four" />
                            </Link>
                          )}
                          {!isPaid && canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(id)}
                              className="btn btn-sm btn-outline-danger"
                              title="Delete"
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

        {/* Pagination */}
        <div className="card-footer bg-transparent d-flex flex-wrap justify-content-between align-items-center py-3">
          <small className="text-muted">
            Showing {rows.length} of {total} billing records (Page {page} of {pages})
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

      {drawerNode}
      {invoiceModal}
    </div>
  );
}

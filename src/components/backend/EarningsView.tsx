"use client";

import React, { useEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { UserCell } from "@/components/backend/UserCell";

interface CommissionDef {
  id: number;
  title: string;
  commission_type: string;
  commission_value: number;
  type: string;
}

interface EarningRow {
  employee_id: number;
  full_name: string;
  email: string;
  mobile: string;
  profile_image?: string;
  total_appointments: number;
  total_service_amount: number;
  total_commission: number;
  doctor_commission?: number;
  admin_earnings: number;
  bed_charges?: number;
  clinicadmin_earning?: number;
  pending_amount?: number;
  unpaid_amount: number;
  paid_amount: number;
  payout_count: number;
  assigned_commissions?: CommissionDef[];
}

interface PayoutHistoryRow {
  id: number;
  employee_id: number;
  full_name: string;
  email: string;
  profile_image?: string;
  description: string;
  payment_type: string;
  payment_date: string;
  total_amount: number;
}

export function EarningsView({
  roleType,
  title,
  subtitle,
}: {
  roleType: "doctor" | "vendor" | "pharma";
  title: string;
  subtitle: string;
}) {
  const [rows, setRows] = useState<EarningRow[]>([]);
  const [history, setHistory] = useState<PayoutHistoryRow[]>([]);
  const [currency, setCurrency] = useState("₦");
  const [canPayout, setCanPayout] = useState(true);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  const [commModalRow, setCommModalRow] = useState<EarningRow | null>(null);
  const [payoutModalRow, setPayoutModalRow] = useState<EarningRow | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("bank");
  const [payoutDesc, setPayoutDesc] = useState("Commission Payout");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/backend/earnings?type=${roleType}`);
      const d = await res.json();
      if (d.status) {
        setRows(d.data || []);
        setHistory(d.payout_history || []);
        setCanPayout(Boolean(d.can_payout));
        setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
      }
    } finally {
      setLoading(false);
    }
  }, [roleType]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openPayoutModal = (row: EarningRow) => {
    setPayoutModalRow(row);
    setPaymentMethod("bank");
    setPayoutDesc(`${roleType === "doctor" ? "Doctor" : roleType === "vendor" ? "Clinic Admin" : "Pharma"} Commission Payout`);
  };

  const handleSubmitPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutModalRow) return;
    if (!payoutDesc.trim()) {
      toast.error("Please enter a payout description.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/backend/earnings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_id: payoutModalRow.employee_id,
          user_type: roleType,
          payment_type: paymentMethod,
          description: payoutDesc.trim(),
          amount: payoutModalRow.unpaid_amount,
        }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message);
        setPayoutModalRow(null);
        loadData();
      } else {
        toast.error(d.message || "Payout failed");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const countLabel =
    roleType === "pharma" ? "Prescriptions" : "Appointments";
  const revenueLabel =
    roleType === "pharma" ? "Medicine Revenue" : "Service Revenue (Excl. Tax)";

  const commModal =
    commModalRow && mounted
      ? createPortal(
          <>
            <div className="react-modal-backdrop" onClick={() => setCommModalRow(null)} />
            <div className="modal d-block show" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content border-0 shadow">
                  <div className="modal-header">
                    <h6 className="modal-title fw-bold mb-0">
                      Assigned Commission Plans — {commModalRow.full_name}
                    </h6>
                    <button type="button" className="btn-close" onClick={() => setCommModalRow(null)} />
                  </div>
                  <div className="modal-body">
                    {!commModalRow.assigned_commissions?.length ? (
                      <p className="text-muted small mb-0">No individual commission plans assigned.</p>
                    ) : (
                      <div className="list-group list-group-flush">
                        {commModalRow.assigned_commissions.map((c) => (
                          <div key={c.id} className="list-group-item d-flex justify-content-between align-items-center px-0">
                            <div>
                              <div className="fw-semibold small">{c.title}</div>
                              <div className="text-muted" style={{ fontSize: 11 }}>{c.type.replace(/_/g, " ")}</div>
                            </div>
                            <span className="badge bg-primary-subtle text-primary">
                              {c.commission_type === "fixed"
                                ? `${currency}${Number(c.commission_value).toFixed(2)}`
                                : `${c.commission_value}%`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-sm btn-primary-subtle" onClick={() => setCommModalRow(null)}>
                      Close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  const payoutModal =
    payoutModalRow && mounted
      ? createPortal(
          <>
            <div className="react-modal-backdrop" onClick={() => setPayoutModalRow(null)} />
            <div className="modal d-block show" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered">
                <form onSubmit={handleSubmitPayout} className="modal-content border-0 shadow">
                  <div className="modal-header">
                    <h6 className="modal-title fw-bold mb-0">Commission Payout</h6>
                    <button type="button" className="btn-close" onClick={() => setPayoutModalRow(null)} />
                  </div>
                  <div className="modal-body d-flex flex-column gap-3">
                    <div className="p-3 rounded bg-body-tertiary">
                      <UserCell
                        name={payoutModalRow.full_name}
                        email={payoutModalRow.email}
                        image={payoutModalRow.profile_image}
                      />
                    </div>
                    <div className="d-flex justify-content-between align-items-center p-2 border rounded">
                      <span className="small text-muted">Unpaid Settlement Balance</span>
                      <strong className="text-primary fs-5">
                        {currency}{payoutModalRow.unpaid_amount.toFixed(2)}
                      </strong>
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">
                        Payment Method <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                      >
                        <option value="bank">Bank Transfer</option>
                        <option value="cash">Cash</option>
                        <option value="online">Online Transfer</option>
                      </select>
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">
                        Description <span className="text-danger">*</span>
                      </label>
                      <textarea
                        rows={2}
                        className="form-control"
                        required
                        value={payoutDesc}
                        onChange={(e) => setPayoutDesc(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-light" onClick={() => setPayoutModalRow(null)}>
                      Cancel
                    </button>
                    <button type="submit" disabled={submitting} className="btn btn-primary">
                      {submitting ? "Settling..." : "Pay Out"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <div>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">{title}</h4>
        <p className="text-muted small mb-0">{subtitle}</p>
      </div>

      <div className="card border-0 shadow-sm mb-4">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>{roleType === "doctor" ? "Doctor" : roleType === "vendor" ? "Clinic Admin" : "Pharmacist"}</th>
                <th>{countLabel}</th>
                <th>{revenueLabel}</th>
                <th>{roleType === "vendor" ? "Staff Commission" : "Commission Earned"}</th>
                <th>Admin Earning</th>
                {roleType === "vendor" && <th>Bed Charges</th>}
                {roleType === "vendor" && <th>Clinic Admin Share</th>}
                <th>Paid Out</th>
                <th>Total Pay (Unpaid)</th>
                {canPayout && <th className="text-end">Action</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="text-center py-4">
                    <div className="spinner-border spinner-border-sm text-primary" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-5 text-muted">
                    No earnings records found.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.employee_id}>
                    <td>
                      <UserCell
                        name={r.full_name}
                        email={r.email}
                        image={r.profile_image}
                      />
                    </td>
                    <td>{r.total_appointments}</td>
                    <td>{currency}{r.total_service_amount.toFixed(2)}</td>
                    <td>
                      {roleType === "vendor" ? (
                        <span>{currency}{Number(r.doctor_commission || 0).toFixed(2)}</span>
                      ) : (
                        <div className="d-inline-flex align-items-center gap-2">
                          <span className="fw-semibold">{currency}{r.total_commission.toFixed(2)}</span>
                          <button
                            type="button"
                            onClick={() => setCommModalRow(r)}
                            className="btn btn-sm btn-info-subtle"
                            title="View Assigned Commissions"
                          >
                            <i className="ph ph-eye" />
                          </button>
                        </div>
                      )}
                    </td>
                    <td>{currency}{r.admin_earnings.toFixed(2)}</td>
                    {roleType === "vendor" && (
                      <td>{currency}{Number(r.bed_charges || 0).toFixed(2)}</td>
                    )}
                    {roleType === "vendor" && (
                      <td className="fw-semibold">{currency}{Number(r.total_commission || 0).toFixed(2)}</td>
                    )}
                    <td className="text-success fw-semibold">{currency}{r.paid_amount.toFixed(2)}</td>
                    <td className="fw-bold text-primary">
                      {currency}{r.unpaid_amount.toFixed(2)}
                      {Number(r.pending_amount || 0) > 0 && (
                        <div className="text-muted fw-normal" style={{ fontSize: 11 }}>
                          Pending checkout: {currency}{Number(r.pending_amount).toFixed(2)}
                        </div>
                      )}
                    </td>
                    {canPayout && (
                      <td className="text-end">
                        <button
                          type="button"
                          disabled={r.unpaid_amount <= 0}
                          onClick={() => openPayoutModal(r)}
                          className="btn btn-sm btn-primary"
                        >
                          <i className="ph ph-hand-coins me-1" /> Pay Out
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payout Settlement History */}
      <div className="card border-0 shadow-sm">
        <div className="card-header bg-transparent py-3">
          <h6 className="fw-semibold mb-0">Recent Payout Settlements ({history.length})</h6>
        </div>
        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>#</th>
                <th>Date</th>
                <th>Recipient</th>
                <th>Description</th>
                <th>Method</th>
                <th className="text-end">Amount</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted small">
                    No payouts recorded yet.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id}>
                    <td className="fw-semibold text-primary">#{h.id}</td>
                    <td>{h.payment_date}</td>
                    <td>
                      <UserCell name={h.full_name} email={h.email} image={h.profile_image} size={32} />
                    </td>
                    <td className="small">{h.description}</td>
                    <td>
                      <span className="badge bg-primary-subtle text-primary text-uppercase">
                        {h.payment_type}
                      </span>
                    </td>
                    <td className="text-end fw-bold text-success">
                      {currency}{h.total_amount.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {commModal}
      {payoutModal}
    </div>
  );
}

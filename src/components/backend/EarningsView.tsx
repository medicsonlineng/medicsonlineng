"use client";

import React, { useEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { UserCell } from "@/components/backend/UserCell";
import { SortableTh, useClientTableSort } from "@/components/backend/SortableTh";

interface CommissionDef {
  id: number;
  title: string;
  commission_type: string;
  commission_value: number;
  type: string;
}

interface BankDetails {
  payout_method: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  bank_code?: string;
  payout_notes?: string;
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
  pending_requested_amount?: number;
  available_to_request?: number;
  payer_role?: "admin" | "vendor";
  payer_label?: string;
  commission_source_label?: string;
  clinic_name?: string;
  can_pay_out?: boolean;
  bank_details?: BankDetails;
  assigned_commissions?: CommissionDef[];
}

interface PayoutRequestRow {
  id: number;
  employee_id: number;
  full_name: string;
  email: string;
  profile_image?: string;
  user_type: string;
  requested_amount: number;
  payout_method: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  bank_code?: string;
  notes?: string;
  status: string;
  rejection_reason?: string;
  created_at: string;
  processed_at?: string;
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
  const [requests, setRequests] = useState<PayoutRequestRow[]>([]);
  const [history, setHistory] = useState<PayoutHistoryRow[]>([]);
  const [currency, setCurrency] = useState("₦");
  const [canPayout, setCanPayout] = useState(true);
  const [canRequestPayout, setCanRequestPayout] = useState(false);
  const {
    sortedRows: sortedEarnings,
    sortBy: earnSortBy,
    sortDir: earnSortDir,
    handleSort: handleEarnSort,
  } = useClientTableSort(rows);
  const {
    sortedRows: sortedRequests,
    sortBy: reqSortBy,
    sortDir: reqSortDir,
    handleSort: handleReqSort,
  } = useClientTableSort(requests);
  const {
    sortedRows: sortedHistory,
    sortBy: histSortBy,
    sortDir: histSortDir,
    handleSort: handleHistSort,
  } = useClientTableSort(history);
  const [myBank, setMyBank] = useState<BankDetails>({
    payout_method: "bank_transfer",
    bank_name: "",
    account_number: "",
    account_name: "",
    bank_code: "",
    payout_notes: "",
  });
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  const [commModalRow, setCommModalRow] = useState<EarningRow | null>(null);
  const [payoutModalRow, setPayoutModalRow] = useState<EarningRow | null>(null);
  const [approveModalReq, setApproveModalReq] = useState<PayoutRequestRow | null>(null);
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [requestModalOpen, setRequestModalOpen] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState("bank");
  const [payoutDesc, setPayoutDesc] = useState("Commission Payout");
  const [approveRef, setApproveRef] = useState("");
  const [requestAmount, setRequestAmount] = useState("");
  const [requestNotes, setRequestNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/backend/earnings?type=${roleType}`, { credentials: "include" });
      const d = await res.json();
      if (d.status) {
        setRows(d.data || []);
        setRequests(d.payout_requests || []);
        setHistory(d.payout_history || []);
        setCanPayout(Boolean(d.can_payout));
        setCanRequestPayout(Boolean(d.can_request_payout));
        if (d.my_bank_details) {
          setMyBank(d.my_bank_details);
        }
        setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
      }
    } finally {
      setLoading(false);
    }
  }, [roleType]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const myRow = rows.length === 1 && canRequestPayout ? rows[0] : null;
  const availableToRequest = Number(myRow?.available_to_request ?? myRow?.unpaid_amount ?? 0);
  const hasSavedBank = Boolean(myBank.bank_name && myBank.account_number && myBank.account_name);

  const openPayoutModal = (row: EarningRow) => {
    setPayoutModalRow(row);
    setPaymentMethod("bank");
    setPayoutDesc(`${roleType === "doctor" ? "Doctor" : roleType === "vendor" ? "Clinic Admin" : "Pharma"} Commission Payout`);
  };

  const openRequestModal = () => {
    if (!hasSavedBank) {
      toast.info("Please save your Bank Name, Account Number, and Account Holder Name first.");
      setBankModalOpen(true);
      return;
    }
    setRequestAmount(availableToRequest > 0 ? availableToRequest.toFixed(2) : "");
    setRequestNotes("");
    setRequestModalOpen(true);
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
        credentials: "include",
        body: JSON.stringify({
          action: "pay_out",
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

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/backend/earnings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "save_bank_details", ...myBank }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message || "Bank account saved!");
        setBankModalOpen(false);
        loadData();
      } else {
        toast.error(d.message || "Failed to save bank account.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/backend/earnings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "request_payout",
          user_type: roleType,
          amount: Number(requestAmount || 0),
          notes: requestNotes.trim(),
          ...myBank,
        }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message || "Payout request submitted!");
        setRequestModalOpen(false);
        loadData();
      } else {
        toast.error(d.message || "Could not submit payout request.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveModalReq) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/backend/earnings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "approve_request",
          request_id: approveModalReq.id,
          payment_type: paymentMethod,
          reference: approveRef.trim(),
        }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message);
        setApproveModalReq(null);
        setApproveRef("");
        loadData();
      } else {
        toast.error(d.message || "Approval failed.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectRequest = async (reqRow: PayoutRequestRow) => {
    const result = await Swal.fire({
      title: `Reject Payout Request #${reqRow.id}?`,
      input: "text",
      inputLabel: "Reason (shown to recipient)",
      inputPlaceholder: "e.g. Account name mismatch — please update bank details",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      confirmButtonText: "Reject Request",
    });
    if (!result.isConfirmed) return;
    const res = await fetch("/api/backend/earnings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        action: "reject_request",
        request_id: reqRow.id,
        rejection_reason: result.value || "Declined by administrator",
      }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Payout request rejected.");
      loadData();
    } else {
      toast.error(d.message || "Rejection failed.");
    }
  };

  const copyAccountNumber = (acct: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(acct);
      toast.success("Account number copied!");
    }
  };

  const countLabel = roleType === "pharma" ? "Prescriptions" : "Appointments";
  const revenueLabel = roleType === "pharma" ? "Medicine Revenue" : "Service Revenue (Excl. Tax)";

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
                    <h6 className="modal-title fw-bold mb-0">Settle Commission Payout</h6>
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
                    <div className="p-3 rounded border bg-primary-subtle bg-opacity-25">
                      <div className="text-muted small fw-semibold mb-1">Recipient Bank / Payout Account</div>
                      {payoutModalRow.bank_details?.account_number ? (
                        <div className="d-flex justify-content-between align-items-center">
                          <div>
                            <div className="fw-bold">{payoutModalRow.bank_details.bank_name}</div>
                            <div className="small">
                              Acct: <strong className="text-primary">{payoutModalRow.bank_details.account_number}</strong> •{" "}
                              {payoutModalRow.bank_details.account_name}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyAccountNumber(payoutModalRow.bank_details!.account_number)}
                            className="btn btn-sm btn-outline-primary"
                            title="Copy Account Number"
                          >
                            <i className="ph ph-copy" />
                          </button>
                        </div>
                      ) : (
                        <span className="badge bg-warning-subtle text-warning">
                          Recipient has not added a bank account yet
                        </span>
                      )}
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
                        Description / Reference <span className="text-danger">*</span>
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

  const approveModal =
    approveModalReq && mounted
      ? createPortal(
          <>
            <div className="react-modal-backdrop" onClick={() => setApproveModalReq(null)} />
            <div className="modal d-block show" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered">
                <form onSubmit={handleApproveRequest} className="modal-content border-0 shadow">
                  <div className="modal-header">
                    <h6 className="modal-title fw-bold mb-0">
                      Approve &amp; Settle Request #{approveModalReq.id}
                    </h6>
                    <button type="button" className="btn-close" onClick={() => setApproveModalReq(null)} />
                  </div>
                  <div className="modal-body d-flex flex-column gap-3">
                    <div className="p-3 rounded bg-body-tertiary">
                      <UserCell
                        name={approveModalReq.full_name}
                        email={approveModalReq.email}
                        image={approveModalReq.profile_image}
                      />
                    </div>
                    <div className="p-3 rounded border bg-primary-subtle bg-opacity-25">
                      <div className="small text-muted fw-semibold mb-1">Transfer To Bank Account</div>
                      <div className="d-flex justify-content-between align-items-center">
                        <div>
                          <div className="fw-bold">{approveModalReq.bank_name}</div>
                          <div className="small">
                            <strong className="text-primary">{approveModalReq.account_number}</strong> •{" "}
                            {approveModalReq.account_name}
                          </div>
                          {approveModalReq.bank_code && (
                            <small className="text-muted">Code: {approveModalReq.bank_code}</small>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => copyAccountNumber(approveModalReq.account_number)}
                          className="btn btn-sm btn-outline-primary"
                          title="Copy Account Number"
                        >
                          <i className="ph ph-copy" />
                        </button>
                      </div>
                    </div>
                    <div className="d-flex justify-content-between align-items-center p-2 border rounded">
                      <span className="small text-muted">Amount Requested</span>
                      <strong className="text-success fs-5">
                        {currency}{approveModalReq.requested_amount.toFixed(2)}
                      </strong>
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">Settlement Method</label>
                      <select
                        className="form-select"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                      >
                        <option value="bank">Bank Transfer</option>
                        <option value="online">Online Transfer / Paystack Transfer</option>
                        <option value="cash">Cash Settlement</option>
                      </select>
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">Transfer Reference / Note (Optional)</label>
                      <input
                        className="form-control"
                        placeholder="e.g. NIP-20261208-00149"
                        value={approveRef}
                        onChange={(e) => setApproveRef(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-light" onClick={() => setApproveModalReq(null)}>
                      Cancel
                    </button>
                    <button type="submit" disabled={submitting} className="btn btn-success">
                      {submitting ? "Settling..." : "Approve & Mark Paid"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  const bankModal =
    bankModalOpen && mounted
      ? createPortal(
          <>
            <div className="react-modal-backdrop" onClick={() => setBankModalOpen(false)} />
            <div className="modal d-block show" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered">
                <form onSubmit={handleSaveBankDetails} className="modal-content border-0 shadow">
                  <div className="modal-header">
                    <h6 className="modal-title fw-bold mb-0">Payout Bank Account Details</h6>
                    <button type="button" className="btn-close" onClick={() => setBankModalOpen(false)} />
                  </div>
                  <div className="modal-body d-flex flex-column gap-3">
                    <div>
                      <label className="form-label small fw-semibold">Payout Method</label>
                      <select
                        className="form-select"
                        value={myBank.payout_method}
                        onChange={(e) => setMyBank({ ...myBank, payout_method: e.target.value })}
                      >
                        <option value="bank_transfer">Bank Transfer</option>
                        <option value="mobile_money">Mobile Money / Fintech</option>
                        <option value="international_wire">International Wire</option>
                      </select>
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">Bank Name <span className="text-danger">*</span></label>
                      <input
                        required
                        className="form-control"
                        placeholder="e.g. GTBank, Access Bank, Zenith Bank"
                        value={myBank.bank_name}
                        onChange={(e) => setMyBank({ ...myBank, bank_name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">Account Number <span className="text-danger">*</span></label>
                      <input
                        required
                        className="form-control"
                        placeholder="e.g. 0123456789"
                        value={myBank.account_number}
                        onChange={(e) => setMyBank({ ...myBank, account_number: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">Account Holder Name <span className="text-danger">*</span></label>
                      <input
                        required
                        className="form-control"
                        placeholder="Exact name matching bank account"
                        value={myBank.account_name}
                        onChange={(e) => setMyBank({ ...myBank, account_name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">Bank Code / Sort Code (Optional)</label>
                      <input
                        className="form-control"
                        placeholder="Optional routing or bank code"
                        value={myBank.bank_code || ""}
                        onChange={(e) => setMyBank({ ...myBank, bank_code: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-light" onClick={() => setBankModalOpen(false)}>
                      Cancel
                    </button>
                    <button type="submit" disabled={submitting} className="btn btn-primary">
                      {submitting ? "Saving..." : "Save Bank Account"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  const requestModal =
    requestModalOpen && mounted
      ? createPortal(
          <>
            <div className="react-modal-backdrop" onClick={() => setRequestModalOpen(false)} />
            <div className="modal d-block show" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered">
                <form onSubmit={handleSubmitRequest} className="modal-content border-0 shadow">
                  <div className="modal-header">
                    <h6 className="modal-title fw-bold mb-0">Request Commission Payout</h6>
                    <button type="button" className="btn-close" onClick={() => setRequestModalOpen(false)} />
                  </div>
                  <div className="modal-body d-flex flex-column gap-3">
                    <div className="p-3 rounded border bg-body-tertiary">
                      <div className="d-flex justify-content-between align-items-start">
                        <div>
                          <div className="small text-muted fw-semibold">Settlement Destination</div>
                          <div className="fw-bold">{myBank.bank_name}</div>
                          <div className="small">
                            {myBank.account_number} • {myBank.account_name}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setRequestModalOpen(false);
                            setBankModalOpen(true);
                          }}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Change
                        </button>
                      </div>
                    </div>
                    <div className="d-flex justify-content-between align-items-center p-2 border rounded">
                      <span className="small text-muted">Available to Request</span>
                      <strong className="text-primary fs-6">{currency}{availableToRequest.toFixed(2)}</strong>
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">
                        Amount to Request ({currency}) <span className="text-danger">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min={1}
                        max={availableToRequest}
                        required
                        className="form-control"
                        value={requestAmount}
                        onChange={(e) => setRequestAmount(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label small fw-semibold">Notes (Optional)</label>
                      <textarea
                        rows={2}
                        className="form-control"
                        placeholder="Optional message for finance / super admin..."
                        value={requestNotes}
                        onChange={(e) => setRequestNotes(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-light" onClick={() => setRequestModalOpen(false)}>
                      Cancel
                    </button>
                    <button type="submit" disabled={submitting || availableToRequest <= 0} className="btn btn-primary">
                      {submitting ? "Submitting..." : "Submit Payout Request"}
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
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">{title}</h4>
          <p className="text-muted small mb-0">{subtitle}</p>
        </div>
        {canRequestPayout && (
          <div className="d-flex flex-wrap gap-2">
            <button type="button" onClick={() => setBankModalOpen(true)} className="btn btn-sm btn-outline-primary">
              <i className="ph ph-bank me-1" /> {hasSavedBank ? "Update Bank Account" : "Add Bank Account"}
            </button>
            <button
              type="button"
              onClick={openRequestModal}
              disabled={availableToRequest <= 0}
              className="btn btn-sm btn-primary"
            >
              <i className="ph ph-paper-plane-tilt me-1" /> Request Payout
            </button>
          </div>
        )}
      </div>

      {/* Earner Self-Service Wallet & Bank Summary Strip */}
      {canRequestPayout && myRow && (
        <div className="row g-3 mb-4">
          <div className="col-md-3">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-body">
                <div className="small text-muted">Available to Request</div>
                <div className="fs-4 fw-bold text-primary">{currency}{availableToRequest.toFixed(2)}</div>
                <small className="text-muted">Unpaid: {currency}{myRow.unpaid_amount.toFixed(2)}</small>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-body">
                <div className="small text-muted">In Pending Request</div>
                <div className="fs-4 fw-bold text-warning">
                  {currency}{Number(myRow.pending_requested_amount || 0).toFixed(2)}
                </div>
                <small className="text-muted">Awaiting Admin Settlement</small>
              </div>
            </div>
          </div>
          <div className="col-md-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-body d-flex justify-content-between align-items-center">
                <div>
                  <div className="small text-muted fw-semibold">Saved Payout Bank Account</div>
                  {hasSavedBank ? (
                    <>
                      <div className="fw-bold">{myBank.bank_name} • {myBank.account_number}</div>
                      <small className="text-muted">{myBank.account_name}</small>
                    </>
                  ) : (
                    <div className="text-warning small fw-semibold mt-1">
                      No bank details saved — add your account number to request payouts.
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => setBankModalOpen(true)} className="btn btn-sm btn-primary-subtle">
                  {hasSavedBank ? "Edit" : "Setup"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Earnings Table */}
      <div className="card border-0 shadow-sm mb-4">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <SortableTh sortKey="full_name" sortBy={earnSortBy} sortDir={earnSortDir} onSort={handleEarnSort} label={roleType === "doctor" ? "Doctor" : roleType === "vendor" ? "Clinic Admin" : "Pharmacist"} />
                <SortableTh sortKey="total_appointments" sortBy={earnSortBy} sortDir={earnSortDir} onSort={handleEarnSort} label={countLabel} />
                <SortableTh sortKey="total_service_amount" sortBy={earnSortBy} sortDir={earnSortDir} onSort={handleEarnSort} label={revenueLabel} />
                <SortableTh sortKey={roleType === "vendor" ? "doctor_commission" : "total_commission"} sortBy={earnSortBy} sortDir={earnSortDir} onSort={handleEarnSort} label={roleType === "vendor" ? "Staff Commission" : "Commission Earned"} />
                {roleType === "doctor" && <th>Payer &amp; Rule</th>}
                <SortableTh sortKey="admin_earnings" sortBy={earnSortBy} sortDir={earnSortDir} onSort={handleEarnSort} label="Admin Earning" />
                {roleType === "vendor" && <SortableTh sortKey="bed_charges" sortBy={earnSortBy} sortDir={earnSortDir} onSort={handleEarnSort} label="Bed Charges" />}
                {roleType === "vendor" && <SortableTh sortKey="total_commission" sortBy={earnSortBy} sortDir={earnSortDir} onSort={handleEarnSort} label="Clinic Admin Share" />}
                <th>Payout Account</th>
                <SortableTh sortKey="paid_amount" sortBy={earnSortBy} sortDir={earnSortDir} onSort={handleEarnSort} label="Paid Out" />
                <SortableTh sortKey="unpaid_amount" sortBy={earnSortBy} sortDir={earnSortDir} onSort={handleEarnSort} label="Total Pay (Unpaid)" />
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={12} className="text-center py-4">
                    <div className="spinner-border spinner-border-sm text-primary" />
                  </td>
                </tr>
              ) : sortedEarnings.length === 0 ? (
                <tr>
                  <td colSpan={12} className="text-center py-5 text-muted">
                    No earnings records found.
                  </td>
                </tr>
              ) : (
                sortedEarnings.map((r) => (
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
                    {roleType === "doctor" && (
                      <td>
                        <div className="d-flex flex-column gap-1">
                          <span
                            className={`badge ${
                              r.payer_role === "vendor"
                                ? "bg-warning-subtle text-warning"
                                : "bg-primary-subtle text-primary"
                            }`}
                          >
                            {r.payer_label || "Super Admin (MedicsOnline)"}
                          </span>
                          <small className="text-muted">
                            {r.commission_source_label || "Doctor Plan"}
                          </small>
                        </div>
                      </td>
                    )}
                    <td>{currency}{r.admin_earnings.toFixed(2)}</td>
                    {roleType === "vendor" && (
                      <td>{currency}{Number(r.bed_charges || 0).toFixed(2)}</td>
                    )}
                    {roleType === "vendor" && (
                      <td className="fw-semibold">{currency}{Number(r.total_commission || 0).toFixed(2)}</td>
                    )}
                    <td>
                      {r.bank_details?.account_number ? (
                        <div style={{ minWidth: 165 }}>
                          <div className="fw-semibold small">{r.bank_details.bank_name}</div>
                          <small className="text-muted d-block">
                            {r.bank_details.account_number} • {r.bank_details.account_name}
                          </small>
                        </div>
                      ) : (
                        <span className="badge bg-secondary-subtle text-secondary">Not Added</span>
                      )}
                    </td>
                    <td className="text-success fw-semibold">{currency}{r.paid_amount.toFixed(2)}</td>
                    <td className="fw-bold text-primary">
                      {currency}{r.unpaid_amount.toFixed(2)}
                      {Number(r.pending_requested_amount || 0) > 0 && (
                        <span className="badge bg-warning-subtle text-warning d-block mt-1">
                          Requested: {currency}{Number(r.pending_requested_amount).toFixed(2)}
                        </span>
                      )}
                      {Number(r.pending_amount || 0) > 0 && (
                        <div className="text-muted fw-normal" style={{ fontSize: 11 }}>
                          Pending checkout: {currency}{Number(r.pending_amount).toFixed(2)}
                        </div>
                      )}
                    </td>
                    <td className="text-end">
                      {(r.can_pay_out ?? canPayout) ? (
                        <button
                          type="button"
                          disabled={r.unpaid_amount <= 0}
                          onClick={() => openPayoutModal(r)}
                          className="btn btn-sm btn-primary"
                        >
                          <i className="ph ph-hand-coins me-1" /> Pay Out
                        </button>
                      ) : (
                        <span className="badge bg-info-subtle text-info">
                          {r.payer_role === "vendor" ? "Hospital Settles" : "Platform Settles"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payout Requests Queue */}
      <div className="card border-0 shadow-sm mb-4">
        <div className="card-header bg-transparent py-3 d-flex justify-content-between align-items-center">
          <h6 className="fw-semibold mb-0">
            Payout Requests ({requests.filter((rq) => rq.status === "pending").length} Pending)
          </h6>
          <small className="text-muted">Submitted bank transfer requests &amp; settlement status</small>
        </div>
        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <SortableTh sortKey="id" sortBy={reqSortBy} sortDir={reqSortDir} onSort={handleReqSort} label="#" />
                <SortableTh sortKey="created_at" sortBy={reqSortBy} sortDir={reqSortDir} onSort={handleReqSort} label="Date" />
                <SortableTh sortKey="full_name" sortBy={reqSortBy} sortDir={reqSortDir} onSort={handleReqSort} label="Recipient" />
                <th>Bank &amp; Account Details</th>
                <th>Notes</th>
                <SortableTh sortKey="status" sortBy={reqSortBy} sortDir={reqSortDir} onSort={handleReqSort} label="Status" />
                <SortableTh sortKey="requested_amount" sortBy={reqSortBy} sortDir={reqSortDir} onSort={handleReqSort} className="text-end" label="Requested" />
                {canPayout && <th className="text-end">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {sortedRequests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted small">
                    No payout requests submitted yet.
                  </td>
                </tr>
              ) : (
                sortedRequests.map((rq) => (
                  <tr key={rq.id}>
                    <td className="fw-semibold text-primary">#{rq.id}</td>
                    <td className="text-nowrap">{rq.created_at || "-"}</td>
                    <td>
                      <UserCell name={rq.full_name} email={rq.email} image={rq.profile_image} size={32} />
                    </td>
                    <td>
                      <div className="fw-semibold small">{rq.bank_name}</div>
                      <small className="text-muted">
                        <strong>{rq.account_number}</strong> • {rq.account_name}
                      </small>
                    </td>
                    <td className="small text-muted">
                      {rq.rejection_reason ? `Reason: ${rq.rejection_reason}` : rq.notes || "-"}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          rq.status === "paid"
                            ? "bg-success-subtle text-success"
                            : rq.status === "rejected"
                            ? "bg-danger-subtle text-danger"
                            : "bg-warning-subtle text-warning"
                        }`}
                      >
                        {rq.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="text-end fw-bold">{currency}{rq.requested_amount.toFixed(2)}</td>
                    {canPayout && (
                      <td className="text-end">
                        {rq.status === "pending" ? (
                          <div className="d-inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setApproveModalReq(rq);
                                setPaymentMethod("bank");
                                setApproveRef("");
                              }}
                              className="btn btn-sm btn-success"
                              title="Approve & Settle"
                            >
                              <i className="ph ph-check me-1" /> Settle
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectRequest(rq)}
                              className="btn btn-sm btn-outline-danger"
                              title="Reject"
                            >
                              <i className="ph ph-x" />
                            </button>
                          </div>
                        ) : (
                          <small className="text-muted">{rq.processed_at || "Closed"}</small>
                        )}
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
                <SortableTh sortKey="id" sortBy={histSortBy} sortDir={histSortDir} onSort={handleHistSort} label="#" />
                <SortableTh sortKey="payment_date" sortBy={histSortBy} sortDir={histSortDir} onSort={handleHistSort} label="Date" />
                <SortableTh sortKey="full_name" sortBy={histSortBy} sortDir={histSortDir} onSort={handleHistSort} label="Recipient" />
                <th>Description</th>
                <SortableTh sortKey="payment_type" sortBy={histSortBy} sortDir={histSortDir} onSort={handleHistSort} label="Method" />
                <SortableTh sortKey="total_amount" sortBy={histSortBy} sortDir={histSortDir} onSort={handleHistSort} className="text-end" label="Amount" />
              </tr>
            </thead>
            <tbody>
              {sortedHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted small">
                    No payouts recorded yet.
                  </td>
                </tr>
              ) : (
                sortedHistory.map((h) => (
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
      {approveModal}
      {bankModal}
      {requestModal}
    </div>
  );
}

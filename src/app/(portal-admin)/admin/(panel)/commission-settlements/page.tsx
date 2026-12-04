"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import AdminModal from "@/components/admin/AdminModal";
import ConfirmModal from "@/components/shared/ConfirmModal";
import PaginationBar from "@/components/shared/PaginationBar";
import {
  formatExchangeRateText,
  getBookingStatusInfo,
  PaymentGatewayConst,
} from "@/lib/constants";

interface CommissionKPIs {
  totalCashCommission: number;
  totalSettled: number;
  totalPendingReview: number;
  totalOutstanding: number;
  hospitalsWithBalanceCount: number;
}

interface HospitalCommissionBalance {
  hospital_id: string;
  hospital_name: string;
  email: string;
  username: string;
  online_wallet_balance: number;
  offline_wallet_balance: number;
  accrued_commission: number;
  upcoming_cash_commission: number;
  settled_commission: number;
  pending_settlement: number;
  outstanding_commission: number;
  available_to_settle: number;
  completed_cash_count: number;
}

interface SettlementRow {
  _id: string;
  trx_id: string;
  request_amount: number;
  request_currency: string;
  exchange_rate?: number;
  total_payable: number;
  payment_currency: string;
  status: number;
  remark?: string;
  reject_reason?: string;
  proof_url?: string | null;
  details?: {
    mode?: string;
    reference?: string;
    payment_channel?: string;
    notes?: string;
    gateway_name?: string;
    initiated_by?: string;
    proof_name?: string;
  };
  hospital_id?: { _id?: string; hospital_name?: string; email?: string };
  payment_gateway_currency_id?: { name?: string; currency_code?: string };
  createdAt: string;
}

function AdminCommissionSettlementsInner() {
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status");
  const initialFilter =
    statusParam === "pending" || statusParam === "complete" || statusParam === "canceled"
      ? statusParam
      : "all";

  const [mainTab, setMainTab] = useState<"logs" | "balances">("logs");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "complete" | "canceled">(
    initialFilter
  );
  const [hospitalFilterId, setHospitalFilterId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [onlyDueBalances, setOnlyDueBalances] = useState(true);

  const [currencyCode, setCurrencyCode] = useState("NGN");
  const [kpis, setKpis] = useState<CommissionKPIs>({
    totalCashCommission: 0,
    totalSettled: 0,
    totalPendingReview: 0,
    totalOutstanding: 0,
    hospitalsWithBalanceCount: 0,
  });
  const [hospitalBalances, setHospitalBalances] = useState<HospitalCommissionBalance[]>([]);
  const [logs, setLogs] = useState<SettlementRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<SettlementRow | null>(null);
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const [collectTarget, setCollectTarget] = useState<HospitalCommissionBalance | null>(null);
  const [collectAmount, setCollectAmount] = useState("");
  const [collectNote, setCollectNote] = useState("");
  const [collecting, setCollecting] = useState(false);

  const [logsPage, setLogsPage] = useState(1);
  const [balancesPage, setBalancesPage] = useState(1);
  const perPage = 10;

  useEffect(() => {
    setStatusFilter(initialFilter);
  }, [initialFilter]);

  const loadData = useCallback(async (sf = statusFilter, hf = hospitalFilterId) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (sf !== "all") qs.set("status", sf);
      if (hf) qs.set("hospital_id", hf);
      const qStr = qs.toString();
      const res = await fetch(`/api/admin/commission-settlements${qStr ? `?${qStr}` : ""}`);
      const json = await res.json();
      if (!res.ok || !json?.data) {
        if (json?.message?.error?.[0]) toast.error(json.message.error[0]);
        return;
      }
      setCurrencyCode(json.data.currency?.code || "NGN");
      setKpis(json.data.kpis);
      setHospitalBalances(json.data.hospitalBalances || []);
      setLogs(json.data.logs || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, hospitalFilterId]);

  useEffect(() => {
    void loadData(statusFilter, hospitalFilterId);
  }, [statusFilter, hospitalFilterId, loadData]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.trx_id?.toLowerCase().includes(q) ||
        l.hospital_id?.hospital_name?.toLowerCase().includes(q) ||
        l.hospital_id?.email?.toLowerCase().includes(q) ||
        l.details?.reference?.toLowerCase().includes(q) ||
        l.details?.gateway_name?.toLowerCase().includes(q)
    );
  }, [logs, search]);

  const filteredBalances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hospitalBalances.filter((row) => {
      if (onlyDueBalances && row.outstanding_commission <= 0 && row.pending_settlement <= 0) {
        return false;
      }
      if (!q) return true;
      return (
        row.hospital_name.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.username.toLowerCase().includes(q)
      );
    });
  }, [hospitalBalances, onlyDueBalances, search]);

  useEffect(() => {
    setLogsPage(1);
    setBalancesPage(1);
  }, [search, statusFilter, hospitalFilterId, onlyDueBalances]);

  const logsTotalPages = Math.max(1, Math.ceil(filteredLogs.length / perPage));
  const paginatedLogs = filteredLogs.slice((logsPage - 1) * perPage, logsPage * perPage);

  const balancesTotalPages = Math.max(1, Math.ceil(filteredBalances.length / perPage));
  const paginatedBalances = filteredBalances.slice(
    (balancesPage - 1) * perPage,
    balancesPage * perPage
  );

  const approveSettlement = async (id: string) => {
    setApproving(true);
    try {
      const res = await fetch("/api/admin/commission-settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "approve", id }),
      });
      const json = await res.json();
      if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed to approve.");
      toast.success("Cash commission settlement approved!");
      setApproveConfirmOpen(false);
      setSelected(null);
      await loadData();
    } finally {
      setApproving(false);
    }
  };

  const rejectSettlement = async (id: string) => {
    if (!rejectReason.trim()) return toast.error("Please enter a rejection reason.");
    const res = await fetch("/api/admin/commission-settlements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "reject", id, reason: rejectReason.trim() }),
    });
    const json = await res.json();
    if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed to reject.");
    toast.success("Settlement rejected and hospital notified.");
    setRejectReason("");
    setRejectModalOpen(false);
    setSelected(null);
    await loadData();
  };

  const handleWalletCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    const amt = parseFloat(collectAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return toast.error("Enter a valid positive amount.");
    }
    setCollecting(true);
    try {
      const res = await fetch("/api/admin/commission-settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "deduct-wallet",
          hospital_id: collectTarget.hospital_id,
          amount: amt,
          note: collectNote.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) return toast.error(json?.message?.error?.[0] || "Collection failed.");
      toast.success("Commission deducted from hospital online wallet!");
      setCollectTarget(null);
      setCollectAmount("");
      setCollectNote("");
      await loadData();
    } finally {
      setCollecting(false);
    }
  };

  const openCollectModal = (row: HospitalCommissionBalance) => {
    const maxCollectible = Math.min(row.available_to_settle, row.online_wallet_balance);
    setCollectTarget(row);
    setCollectAmount(maxCollectible > 0 ? maxCollectible.toFixed(2) : "");
    setCollectNote("");
  };

  return (
    <div>
      {/* Admin KPI Summary Row (Matches Admin Theme Light/Dark CSS) */}
      <div className="dashboard-area mb-4">
        <div className="dashboard-item-area">
          <div className="row mb-15-none">
            {[
              {
                label: "Total Completed Cash Commission",
                value: `${kpis.totalCashCommission.toFixed(2)} ${currencyCode}`,
                badge: "Accrued Platform Fee",
                badgeClass: "badge badge--info",
                icon: "las la-coins text-primary",
              },
              {
                label: "Total Settled to Platform",
                value: `${kpis.totalSettled.toFixed(2)} ${currencyCode}`,
                badge: "Verified & Collected",
                badgeClass: "badge badge--success",
                icon: "las la-check-circle text-success",
              },
              {
                label: "Pending Verification",
                value: `${kpis.totalPendingReview.toFixed(2)} ${currencyCode}`,
                badge: "Awaiting Admin Review",
                badgeClass: "badge badge--warning",
                icon: "las la-hourglass-half text-warning",
              },
              {
                label: "Total Outstanding Due",
                value: `${kpis.totalOutstanding.toFixed(2)} ${currencyCode}`,
                badge: `${kpis.hospitalsWithBalanceCount} hospital(s) owe commission`,
                badgeClass: "badge badge--danger",
                icon: "las la-file-invoice-dollar text-danger",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="col-xxl-3 col-xl-3 col-lg-6 col-md-6 col-sm-12 mb-15"
              >
                <div className="dashbord-item h-100">
                  <div className="dashboard-content h-100">
                    <div className="left">
                      <h6 className="title">{card.label}</h6>
                      <div className="user-info">
                        <h2 className="user-count">{card.value}</h2>
                      </div>
                      <div className="user-badge">
                        <span className={card.badgeClass}>{card.badge}</span>
                      </div>
                    </div>
                    <div className="right d-flex align-items-center justify-content-center">
                      <i className={`${card.icon} fs-2`} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="table-area">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div className="d-flex flex-wrap align-items-center gap-2">
            <button
              type="button"
              className={`btn btn-sm ${
                mainTab === "logs" ? "btn--base text-white" : "btn-outline-secondary"
              }`}
              onClick={() => setMainTab("logs")}
            >
              Settlement Requests ({logs.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${
                mainTab === "balances" ? "btn--base text-white" : "btn-outline-secondary"
              }`}
              onClick={() => setMainTab("balances")}
            >
              Hospital Balances ({hospitalBalances.length})
            </button>
            {hospitalFilterId && mainTab === "logs" && (
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                onClick={() => setHospitalFilterId("")}
              >
                Clear Hospital Filter <i className="las la-times ms-1" />
              </button>
            )}
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <input
              type="text"
              className="form--control"
              style={{ width: "230px", height: "34px" }}
              placeholder={
                mainTab === "logs"
                  ? "Search TRX ID, hospital, ref..."
                  : "Search hospital name or email..."
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            {mainTab === "logs" ? (
              <div className="btn-group">
                {(["all", "pending", "complete", "canceled"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`btn btn-sm ${
                      statusFilter === st ? "btn--base text-white" : "btn-outline-secondary"
                    }`}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st === "complete"
                      ? "SETTLED"
                      : st === "canceled"
                        ? "REJECTED"
                        : st.toUpperCase()}
                  </button>
                ))}
              </div>
            ) : (
              <label className="d-flex align-items-center gap-2 small fw-semibold mb-0">
                <input
                  type="checkbox"
                  checked={onlyDueBalances}
                  onChange={(e) => setOnlyDueBalances(e.target.checked)}
                />
                Only Due / Pending Balances
              </label>
            )}
          </div>
        </div>

        {mainTab === "logs" ? (
          <>
            <div className="table-responsive">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>TRX ID</th>
                    <th>Hospital</th>
                    <th>Settlement Method</th>
                    <th>Commission Settled</th>
                    <th>Gateway Paid</th>
                    <th>Reference / Proof</th>
                    <th>Status</th>
                    <th>Created Time</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="text-center py-4">
                        Loading cash commission settlements...
                      </td>
                    </tr>
                  ) : paginatedLogs.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-4">
                        No commission settlement logs found.
                      </td>
                    </tr>
                  ) : (
                    paginatedLogs.map((l) => {
                      const badge = getBookingStatusInfo(l.status);
                      const methodLabel =
                        l.details?.mode === "wallet"
                          ? l.details?.initiated_by === "admin"
                            ? "Admin Wallet Deduction"
                            : "Online Wallet"
                          : l.details?.mode === "manual"
                            ? l.details?.payment_channel || "Manual Bank"
                            : l.payment_gateway_currency_id?.name ||
                              l.details?.gateway_name ||
                              "Gateway";
                      return (
                        <tr key={l._id}>
                          <td className="fw-semibold">{l.trx_id}</td>
                          <td>
                            <div className="fw-semibold">
                              {l.hospital_id?.hospital_name || "N/A"}
                            </div>
                            {l.hospital_id?.email && (
                              <small className="text-muted">{l.hospital_id.email}</small>
                            )}
                          </td>
                          <td>
                            <span className="badge bg-light text-dark border text-capitalize me-1">
                              {l.details?.mode || "manual"}
                            </span>
                            <span className="small">{methodLabel}</span>
                          </td>
                          <td className="fw-bold">
                            {Number(l.request_amount).toFixed(2)} {l.request_currency}
                          </td>
                          <td>
                            {Number(l.total_payable || l.request_amount).toFixed(2)}{" "}
                            {l.payment_currency || l.request_currency}
                          </td>
                          <td>
                            <div className="small">{l.details?.reference || "-"}</div>
                            {l.proof_url && (
                              <a
                                href={l.proof_url}
                                target="_blank"
                                rel="noreferrer"
                                className="small text-primary text-decoration-underline"
                              >
                                View Receipt
                              </a>
                            )}
                          </td>
                          <td>
                            <span className={badge.class}>{badge.value}</span>
                          </td>
                          <td>{l.createdAt ? new Date(l.createdAt).toLocaleString() : "-"}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm btn--base"
                              onClick={() => setSelected(l)}
                            >
                              <i className="las la-info-circle" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={logsPage}
              totalPages={logsTotalPages}
              onPageChange={setLogsPage}
            />
          </>
        ) : (
          <>
            <div className="table-responsive">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Hospital</th>
                    <th>Completed Cash Bookings</th>
                    <th>Accrued Commission</th>
                    <th>Settled</th>
                    <th>Pending Review</th>
                    <th>Outstanding Due</th>
                    <th>Online Wallet</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4">
                        Loading hospital commission balances...
                      </td>
                    </tr>
                  ) : paginatedBalances.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4">
                        No hospitals match the current filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedBalances.map((row) => {
                      const canCollect =
                        row.available_to_settle > 0 && row.online_wallet_balance > 0;
                      return (
                        <tr key={row.hospital_id}>
                          <td>
                            <div className="fw-semibold">{row.hospital_name}</div>
                            <small className="text-muted">{row.email}</small>
                          </td>
                          <td>
                            <span className="fw-semibold">{row.completed_cash_count}</span>
                            {row.upcoming_cash_commission > 0 && (
                              <div className="small text-muted">
                                +{row.upcoming_cash_commission.toFixed(2)} {currencyCode} upcoming
                              </div>
                            )}
                          </td>
                          <td>
                            {row.accrued_commission.toFixed(2)} {currencyCode}
                          </td>
                          <td className="text-success fw-semibold">
                            {row.settled_commission.toFixed(2)} {currencyCode}
                          </td>
                          <td className="text-warning fw-semibold">
                            {row.pending_settlement.toFixed(2)} {currencyCode}
                          </td>
                          <td>
                            <span
                              className={`fw-bold ${
                                row.outstanding_commission > 0 ? "text-danger" : "text-success"
                              }`}
                            >
                              {row.outstanding_commission.toFixed(2)} {currencyCode}
                            </span>
                          </td>
                          <td>
                            {row.online_wallet_balance.toFixed(2)} {currencyCode}
                          </td>
                          <td>
                            <div className="d-flex flex-wrap gap-1">
                              <button
                                type="button"
                                className="btn btn-sm btn--base"
                                disabled={!canCollect}
                                title={
                                  canCollect
                                    ? "Deduct owed commission from hospital online wallet"
                                    : "Requires unsettled cash commission and positive online wallet balance"
                                }
                                onClick={() => openCollectModal(row)}
                              >
                                <i className="las la-wallet me-1" /> Collect
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                onClick={() => {
                                  setHospitalFilterId(row.hospital_id);
                                  setMainTab("logs");
                                }}
                              >
                                Logs
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={balancesPage}
              totalPages={balancesTotalPages}
              onPageChange={setBalancesPage}
            />
          </>
        )}
      </div>

      {/* Settlement Detail Inspection Card */}
      {selected && (
        <div className="mt-4 p-4 bg-white rounded shadow-sm">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">Cash Commission Settlement Details — {selected.trx_id}</h5>
            <button
              type="button"
              className="btn btn-sm btn--secondary"
              onClick={() => setSelected(null)}
            >
              Close
            </button>
          </div>
          <div className="row g-3 mb-4">
            <div className="col-md-6">
              <strong>Hospital:</strong> {selected.hospital_id?.hospital_name} (
              {selected.hospital_id?.email})
            </div>
            <div className="col-md-6">
              <strong>Commission Settled:</strong> {Number(selected.request_amount).toFixed(2)}{" "}
              {selected.request_currency}
            </div>
            <div className="col-md-6">
              <strong>Method:</strong>{" "}
              {selected.payment_gateway_currency_id?.name ||
                selected.details?.gateway_name ||
                selected.details?.payment_channel ||
                selected.details?.mode ||
                "Manual"}
            </div>
            <div className="col-md-6">
              <strong>Rate / Paid:</strong>{" "}
              {formatExchangeRateText(
                selected.request_currency,
                selected.payment_currency || selected.request_currency,
                Number(selected.exchange_rate || 1)
              )}{" "}
              · Paid {Number(selected.total_payable || selected.request_amount).toFixed(2)}{" "}
              {selected.payment_currency || selected.request_currency}
            </div>
            {selected.details?.reference && (
              <div className="col-md-6">
                <strong>Transfer Reference:</strong> {selected.details.reference}
              </div>
            )}
            {(selected.details?.notes || selected.remark) && (
              <div className="col-md-6">
                <strong>Notes:</strong> {selected.details?.notes || selected.remark}
              </div>
            )}
            {selected.proof_url && (
              <div className="col-12">
                <strong>Remittance Proof:</strong>{" "}
                <a
                  href={selected.proof_url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm btn-outline-primary ms-2"
                >
                  Open Proof File
                </a>
              </div>
            )}
            {selected.reject_reason && (
              <div className="col-12 alert alert-danger py-2 mb-0">
                <strong>Rejection Reason:</strong> {selected.reject_reason}
              </div>
            )}
          </div>

          {selected.status === PaymentGatewayConst.STATUS_PENDING && (
            <div className="border-top pt-3 d-flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn--success"
                onClick={() => setApproveConfirmOpen(true)}
              >
                <i className="las la-check-circle me-1" /> Approve Settlement
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={() => setRejectModalOpen(true)}
              >
                <i className="las la-times-circle me-1" /> Reject Settlement
              </button>
            </div>
          )}
        </div>
      )}

      {/* Approve Confirm Modal */}
      <ConfirmModal
        open={approveConfirmOpen && Boolean(selected)}
        onOpenChange={setApproveConfirmOpen}
        title="Approve Cash Commission Settlement"
        description={
          selected
            ? `Mark settlement ${selected.trx_id} (${Number(selected.request_amount).toFixed(2)} ${selected.request_currency}) from ${selected.hospital_id?.hospital_name} as settled?`
            : ""
        }
        confirmLabel="Approve Settlement"
        loading={approving}
        onConfirm={async () => {
          if (selected) await approveSettlement(selected._id);
        }}
      />

      {/* Reject Reason Modal */}
      <AdminModal
        open={rejectModalOpen && Boolean(selected)}
        onClose={() => setRejectModalOpen(false)}
        title={`Reject Cash Settlement — ${selected?.trx_id || ""}`}
        size="md"
      >
        {selected && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await rejectSettlement(selected._id);
            }}
          >
            <div className="mb-3">
              <label className="small fw-bold mb-1">Rejection Reason *</label>
              <textarea
                className="form--control"
                rows={4}
                required
                placeholder="Explain why this settlement proof is rejected..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
            <div className="d-flex justify-content-end gap-2 pt-3 border-top">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setRejectModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn--danger">
                Reject Submission
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Collect from Hospital Online Wallet Modal */}
      <AdminModal
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        title={`Collect Cash Commission — ${collectTarget?.hospital_name || ""}`}
        size="md"
      >
        {collectTarget && (
          <form onSubmit={handleWalletCollect}>
            <div className="alert alert-info small mb-3">
              <div>
                <strong>Available Unsettled Cash Commission:</strong>{" "}
                {collectTarget.available_to_settle.toFixed(2)} {currencyCode}
              </div>
              <div>
                <strong>Hospital Online Wallet Balance:</strong>{" "}
                {collectTarget.online_wallet_balance.toFixed(2)} {currencyCode}
              </div>
            </div>
            <div className="mb-3">
              <label className="small fw-bold mb-1">Amount to Collect ({currencyCode}) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={Math.min(
                  collectTarget.available_to_settle,
                  collectTarget.online_wallet_balance
                )}
                required
                className="form--control"
                value={collectAmount}
                onChange={(e) => setCollectAmount(e.target.value)}
              />
            </div>
            <div className="mb-3">
              <label className="small fw-bold mb-1">Admin Note (Optional)</label>
              <input
                type="text"
                className="form--control"
                placeholder="e.g. Monthly cash commission auto-offset"
                value={collectNote}
                onChange={(e) => setCollectNote(e.target.value)}
              />
            </div>
            <div className="d-flex justify-content-end gap-2 pt-3 border-top">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setCollectTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn--base" disabled={collecting}>
                {collecting ? "Collecting..." : "Collect from Online Wallet"}
              </button>
            </div>
          </form>
        )}
      </AdminModal>
    </div>
  );
}

export default function AdminCommissionSettlementsPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading cash commission settlements...</div>}>
      <AdminCommissionSettlementsInner />
    </Suspense>
  );
}

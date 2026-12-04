"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";
import {
  formatExchangeRateText,
  getBookingStatusInfo,
  PaymentGatewayConst,
} from "@/lib/constants";
import AdminModal from "@/components/admin/AdminModal";

interface MoneyOutRow {
  _id: string;
  trx_id: string;
  request_amount: number;
  request_currency: string;
  exchange_rate?: number;
  total_charge: number;
  total_payable: number;
  receive_amount: number;
  payment_currency: string;
  status: number;
  reject_reason?: string;
  details?: {
    input_values?: Array<{ type: string; label: string; value?: string }>;
  };
  hospital_id?: { hospital_name?: string; email?: string };
  payment_gateway_currency_id?: { name?: string };
  createdAt: string;
}

function AdminMoneyOutInner() {
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status");
  const initialTab =
    statusParam === "pending" || statusParam === "complete" || statusParam === "canceled"
      ? statusParam
      : "all";
  const [tab, setTab] = useState<"all" | "pending" | "complete" | "canceled">(initialTab);
  const [search, setSearch] = useState("");
  const [logs, setLogs] = useState<MoneyOutRow[]>([]);
  const [selected, setSelected] = useState<MoneyOutRow | null>(null);
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const load = (t = tab) => {
    const qs = t === "all" ? "" : `?status=${t}`;
    fetch(`/api/admin/money-out${qs}`)
      .then((r) => r.json())
      .then((j) => setLogs(j?.data?.logs || []));
  };

  useEffect(() => {
    load(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const approve = async (id: string) => {
    setApproving(true);
    try {
      const res = await fetch("/api/admin/money-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "approve", id }),
      });
      const json = await res.json();
      if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed.");
      toast.success("Withdrawal approved!");
      setApproveConfirmOpen(false);
      setSelected(null);
      load(tab);
    } finally {
      setApproving(false);
    }
  };

  const reject = async (id: string) => {
    if (!rejectReason.trim()) return toast.error("Please enter a rejection reason.");
    const res = await fetch("/api/admin/money-out", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "reject", id, reason: rejectReason.trim() }),
    });
    const json = await res.json();
    if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed.");
    toast.success("Withdrawal rejected and refunded to hospital wallet!");
    setRejectReason("");
    setSelected(null);
    load(tab);
  };

  const filtered = logs.filter((l) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      l.trx_id?.toLowerCase().includes(q) ||
      l.hospital_id?.hospital_name?.toLowerCase().includes(q) ||
      l.hospital_id?.email?.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="table-area">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <h5 className="title mb-0">Hospital Money Out Logs</h5>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <input
              type="text"
              className="form--control"
              style={{ width: "220px", height: "34px" }}
              placeholder="Search TRX ID, hospital..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="btn-group">
              {(["all", "pending", "complete", "canceled"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`btn btn-sm ${tab === t ? "btn--base text-white" : "btn-outline-secondary"}`}
                  onClick={() => setTab(t)}
                >
                  {t.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>TRX ID</th>
                <th>Hospital</th>
                <th>Gateway</th>
                <th>Amount</th>
                <th>Charge</th>
                <th>Payable</th>
                <th>Will Get</th>
                <th>Rate</th>
                <th>Status</th>
                <th>Created Time</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={11} className="text-center py-4">No withdrawal logs found.</td></tr>
              ) : (
                filtered.map((l) => {
                  const badge = getBookingStatusInfo(l.status);
                  return (
                    <tr key={l._id}>
                      <td>{l.trx_id}</td>
                      <td>
                        <div className="fw-semibold">{l.hospital_id?.hospital_name || "N/A"}</div>
                        {l.hospital_id?.email && <small className="text-muted">{l.hospital_id.email}</small>}
                      </td>
                      <td>{l.payment_gateway_currency_id?.name || "Manual"}</td>
                      <td>{Number(l.request_amount).toFixed(2)} {l.request_currency}</td>
                      <td>{Number(l.total_charge || 0).toFixed(2)} {l.request_currency}</td>
                      <td>{Number(l.total_payable).toFixed(2)} {l.request_currency}</td>
                      <td>{Number(l.receive_amount || 0).toFixed(2)} {l.payment_currency}</td>
                      <td>{formatExchangeRateText(l.request_currency, l.payment_currency, Number(l.exchange_rate || 1))}</td>
                      <td><span className={badge.class}>{badge.value}</span></td>
                      <td>{l.createdAt ? new Date(l.createdAt).toLocaleString() : "-"}</td>
                      <td>
                        <button type="button" className="btn btn-sm btn--base" onClick={() => setSelected(l)}>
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
      </div>

      {selected && (
        <div className="mt-4 p-4 bg-white rounded">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="mb-0">Withdrawal Details — {selected.trx_id}</h5>
            <button type="button" className="btn btn-sm btn--secondary" onClick={() => setSelected(null)}>Close</button>
          </div>
          <div className="row g-3 mb-4">
            <div className="col-md-6"><strong>Hospital:</strong> {selected.hospital_id?.hospital_name} ({selected.hospital_id?.email})</div>
            <div className="col-md-6"><strong>Payout:</strong> {Number(selected.receive_amount).toFixed(2)} {selected.payment_currency}</div>
            <div className="col-md-6"><strong>Fee / Charge:</strong> {Number(selected.total_charge || 0).toFixed(2)} {selected.request_currency}</div>
            <div className="col-md-6"><strong>Total Deducted:</strong> {Number(selected.total_payable || 0).toFixed(2)} {selected.request_currency}</div>
            {selected.reject_reason && (
              <div className="col-12 alert alert-danger py-2 mb-0">
                <strong>Rejection Reason:</strong> {selected.reject_reason}
              </div>
            )}
            {(selected.details?.input_values || []).map((f, idx) => (
              <div key={idx} className="col-md-6">
                <strong>{f.label}:</strong>{" "}
                {f.type === "file" && f.value ? (
                  <a href={`/api/files/signed?key=${encodeURIComponent(f.value)}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary ms-2">
                    View Proof File
                  </a>
                ) : (
                  <span>{f.value || "N/A"}</span>
                )}
              </div>
            ))}
          </div>

          {selected.status === PaymentGatewayConst.STATUS_PENDING && (
            <div className="border-top pt-3 d-flex flex-wrap gap-2">
              <button type="button" className="btn btn--success" onClick={() => setApproveConfirmOpen(true)}>
                <i className="las la-check-circle me-1" /> Approve Withdrawal
              </button>
              <button type="button" className="btn btn--danger" onClick={() => setRejectModalOpen(true)}>
                <i className="las la-times-circle me-1" /> Reject &amp; Refund Wallet
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={approveConfirmOpen && Boolean(selected)}
        onOpenChange={setApproveConfirmOpen}
        title="Confirm Withdrawal Approval"
        description={
          selected
            ? `Approve payout of ${Number(selected.receive_amount).toFixed(2)} ${selected.payment_currency} to ${selected.hospital_id?.hospital_name}?`
            : ""
        }
        confirmLabel="Approve Payout"
        loading={approving}
        onConfirm={async () => {
          if (selected) await approve(selected._id);
        }}
      />

      <AdminModal
        open={rejectModalOpen && Boolean(selected)}
        onClose={() => setRejectModalOpen(false)}
        title={`Reject Withdrawal — ${selected?.trx_id || ""}`}
        size="md"
      >
        {selected && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await reject(selected._id);
              setRejectModalOpen(false);
            }}
          >
            <div className="mb-3">
              <label className="small fw-bold mb-1">Rejection Reason *</label>
              <textarea
                className="form--control"
                rows={4}
                required
                placeholder="Explain why this payout request is rejected..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
            <div className="d-flex justify-content-end gap-2 pt-3 border-top">
              <button type="button" className="btn btn--secondary" onClick={() => setRejectModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn--danger">Reject &amp; Refund</button>
            </div>
          </form>
        )}
      </AdminModal>
    </div>
  );
}

export default function AdminMoneyOutPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading money out logs...</div>}>
      <AdminMoneyOutInner />
    </Suspense>
  );
}

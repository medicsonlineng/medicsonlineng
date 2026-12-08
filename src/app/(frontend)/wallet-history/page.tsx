"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";

type TxFilter = "all" | "credit" | "debit";

interface ApprovedGateway {
  id: string;
  key: string;
  label: string;
  description: string;
  icon: string;
  configured: boolean;
}

const ACTIVITY_LABELS: Record<string, string> = {
  paid_for_appointment: "Paid for Appointment",
  wallet_deduction: "Wallet Deduction",
  wallet_refund: "Wallet Refund",
  wallet_topup: "Wallet Top-Up",
  wallet_credit: "Wallet Credit",
};

export default function PatientWalletHistoryPage() {
  const { formatCurrency, refreshAuth } = useApp();
  const [balance, setBalance] = useState(0);
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [approvedMethods, setApprovedMethods] = useState<ApprovedGateway[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TxFilter>("all");
  const [showTopupModal, setShowTopupModal] = useState(false);
  const [topupAmount, setTopupAmount] = useState("10000");
  const [topupMethod, setTopupMethod] = useState("");
  const [toppingUp, setToppingUp] = useState(false);

  const loadWallet = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const r = await fetch("/api/frontend/patient?section=wallet", { cache: "no-store" });
      const d = await r.json();
      setBalance(Number(d.balance || 0));
      setHistory(d.data || []);
      const methods: ApprovedGateway[] = Array.isArray(d.payment_methods) ? d.payment_methods : [];
      setApprovedMethods(methods);
      setTopupMethod((prev) => {
        if (prev && methods.some((m) => m.id === prev)) return prev;
        return methods[0]?.id || "";
      });
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWallet();
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const status = sp.get("payment");
      const reason = sp.get("reason");
      if (status === "success") {
        toast.success("Wallet funded successfully! Payment verified.");
        refreshAuth();
        window.history.replaceState({}, "", "/wallet-history");
      } else if (status === "failed") {
        toast.error(reason || "Wallet funding payment verification failed.");
        window.history.replaceState({}, "", "/wallet-history");
      } else if (status === "cancelled") {
        toast.info("Wallet funding was cancelled.");
        window.history.replaceState({}, "", "/wallet-history");
      }
    }
  }, [loadWallet, refreshAuth]);

  const handleTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(topupAmount || 0);
    if (!Number.isFinite(amt) || amt < 100) {
      toast.error("Please enter at least ₦100 to top up your wallet.");
      return;
    }
    if (!topupMethod) {
      toast.error("Please select an admin-approved payment gateway.");
      return;
    }
    setToppingUp(true);
    try {
      const res = await fetch("/api/frontend/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "wallet_topup", amount: amt, payment_method: topupMethod }),
      });
      const d = await res.json();
      if (!d.status) {
        toast.error(d.message || "Could not start payment gateway checkout.");
        return;
      }
      if (d.payment?.redirectUrl) {
        window.location.href = d.payment.redirectUrl;
        return;
      }
      toast.error("Real-time checkout redirect URL not returned by gateway.");
    } finally {
      setToppingUp(false);
    }
  };

  const parsedHistory = history.map((h) => {
    let parsed: Record<string, unknown> = {};
    try {
      parsed =
        typeof h.activity_data === "string"
          ? JSON.parse(h.activity_data)
          : ((h.activity_data as Record<string, unknown>) || {});
    } catch {
      parsed = {};
    }
    const actType = String(h.activity_type || "").toLowerCase();
    const isDebit = ["paid_for_appointment", "wallet_deduction"].includes(actType) || parsed.transaction_type === "debit";
    const amount = Number(parsed.credit_debit_amount ?? parsed.amount ?? 0);
    const apptId = parsed.appointment_id ? Number(parsed.appointment_id) : null;
    return {
      ...h,
      id: Number(h.id || 0),
      activity_message: String(h.activity_message || ""),
      datetime: String(h.datetime || ""),
      actType,
      isDebit,
      amount,
      apptId,
      title: String(ACTIVITY_LABELS[actType] || h.activity_message || parsed.title || "Wallet Activity"),
    };
  });

  const visibleHistory = parsedHistory.filter((item) => {
    if (filter === "credit") return !item.isDebit;
    if (filter === "debit") return item.isDebit;
    return true;
  });

  return (
    <div>
      <Breadcrumb title="Wallet History" />
      <section className="section-spacing">
        <div className="container">
          <div
            className="rounded p-4 p-md-5 mb-4 text-white d-flex flex-wrap justify-content-between align-items-center gap-3 shadow-sm"
            style={{ background: "#5670CC" }}
          >
            <div>
              <span className="text-white-50 font-size-14 d-block mb-1">Available Wallet Balance</span>
              <h2 className="text-white fw-bold mb-0">{formatCurrency(balance)}</h2>
            </div>
            <div className="d-flex align-items-center gap-3">
              <button
                type="button"
                onClick={() => setShowTopupModal(true)}
                className="btn btn-secondary px-4 fw-semibold"
              >
                <i className="ph ph-plus-circle me-2" /> Add Funds
              </button>
              <i className="ph ph-wallet d-none d-sm-inline" style={{ fontSize: 44 }} />
            </div>
          </div>

          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
            <ul className="nav nav-pills gap-2">
              {(["all", "credit", "debit"] as const).map((tab) => (
                <li key={tab} className="nav-item">
                  <button
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={`nav-link text-capitalize ${filter === tab ? "active" : ""}`}
                  >
                    {tab === "all" ? "All Transactions" : tab === "credit" ? "Credits" : "Debits"}
                  </button>
                </li>
              ))}
            </ul>
            <Link href="/services" className="btn btn-primary btn-sm px-3">
              Book with Wallet
            </Link>
          </div>

          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" />
            </div>
          ) : visibleHistory.length === 0 ? (
            <div className="section-bg rounded p-5 text-center text-muted">
              No wallet transactions found yet.
            </div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {visibleHistory.map((item) => (
                <div key={Number(item.id)} className="wallet-detail section-bg rounded p-4">
                  <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-2">
                    <div className="d-flex flex-wrap align-items-center gap-3">
                      <span
                        className={`rating-meta rounded-pill badge px-3 py-2 ${
                          item.isDebit ? "bg-danger-subtle text-danger" : "bg-primary-subtle text-primary"
                        }`}
                      >
                        {item.isDebit ? "Debit" : "Credit"}
                      </span>
                      <h6 className="m-0 font-size-18 fw-semibold">
                        {item.title}
                        {item.apptId ? (
                          <>
                            {" "}
                            <Link href={`/appointment-details/${item.apptId}`} className="text-primary">
                              #{item.apptId}
                            </Link>
                          </>
                        ) : null}
                      </h6>
                    </div>
                    <span className={`${item.isDebit ? "text-danger" : "text-success"} font-size-18 fw-bold`}>
                      {item.isDebit ? "-" : "+"}
                      {formatCurrency(item.amount)}
                    </span>
                  </div>
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 font-size-14 text-muted">
                    <span>{String(item.activity_message || "")}</span>
                    <span>{String(item.datetime || "")}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {showTopupModal && (
        <>
          <div className="react-modal-backdrop" onClick={() => setShowTopupModal(false)} />
          <div className="modal fade show d-block" tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered modal-md">
              <div className="modal-content section-bg rounded">
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fw-semibold">Add Funds to Wallet</h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowTopupModal(false)}
                    aria-label="Close"
                  />
                </div>
                <form onSubmit={handleTopup}>
                  <div className="modal-body d-flex flex-column gap-3">
                    <div>
                      <label className="form-label fw-semibold font-size-14">Quick Select (₦)</label>
                      <div className="d-flex flex-wrap gap-2">
                        {["5000", "10000", "25000", "50000"].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setTopupAmount(preset)}
                            className={`btn btn-sm ${
                              topupAmount === preset ? "btn-primary" : "btn-outline-primary"
                            }`}
                          >
                            ₦{Number(preset).toLocaleString()}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="form-label fw-semibold font-size-14">Amount (₦) *</label>
                      <input
                        type="number"
                        min={100}
                        step={100}
                        className="form-control"
                        value={topupAmount}
                        onChange={(e) => setTopupAmount(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="form-label fw-semibold font-size-14 mb-2">
                        Approved Payment Gateways
                      </label>
                      {approvedMethods.length === 0 ? (
                        <div className="alert alert-warning font-size-13 mb-0">
                          No online payment gateways are currently enabled by the administrator.
                        </div>
                      ) : (
                        <div className="d-flex flex-column gap-2">
                          {approvedMethods.map((gw) => (
                            <label
                              key={gw.id}
                              className={`d-flex align-items-center justify-content-between p-3 rounded border cursor-pointer ${
                                topupMethod === gw.id ? "border-primary border-2 bg-primary-subtle bg-opacity-25" : "bg-body"
                              }`}
                            >
                              <span className="d-flex align-items-center gap-3">
                                <img
                                  src={gw.icon}
                                  width={26}
                                  height={26}
                                  alt={gw.label}
                                  className="flex-shrink-0"
                                />
                                <span>
                                  <span className="d-block fw-semibold font-size-14">{gw.label}</span>
                                  <small className="text-muted">{gw.description}</small>
                                </span>
                              </span>
                              <input
                                type="radio"
                                className="form-check-input ms-2"
                                name="wallet_topup_gateway"
                                checked={topupMethod === gw.id}
                                onChange={() => setTopupMethod(gw.id)}
                              />
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="modal-footer border-top">
                    <button type="button" className="btn btn-light" onClick={() => setShowTopupModal(false)}>
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={toppingUp || approvedMethods.length === 0 || !topupMethod}
                      className="btn btn-secondary px-4"
                    >
                      {toppingUp ? "Connecting Gateway..." : `Pay ${formatCurrency(Number(topupAmount || 0))}`}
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

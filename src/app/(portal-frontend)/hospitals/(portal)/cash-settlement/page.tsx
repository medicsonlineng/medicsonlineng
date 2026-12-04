"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import PaginationBar from "@/components/shared/PaginationBar";
import { useI18n } from "@/components/shared/I18nContext";
import {
  formatExchangeRateText,
  getBookingStatusInfo,
  PaymentGatewayConst,
} from "@/lib/constants";

interface GatewayCurrency {
  _id: string;
  alias: string;
  name: string;
  currency_code: string;
  rate: number;
  min_limit: number;
  max_limit: number;
}

interface CashBookingItem {
  id: string;
  kind: "doctor" | "home-service" | "health-package";
  trx_id: string;
  label: string;
  date: string;
  base_fee: number;
  commission: number;
  payable_price: number;
  createdAt: string;
}

interface CommissionSummary {
  totalAccruedCommission: number;
  pendingUpcomingCommission: number;
  totalSettledCommission: number;
  pendingSettlementAmount: number;
  outstandingCommission: number;
  availableToSettle: number;
  completedCashCount: number;
  cashItems: CashBookingItem[];
}

interface SettlementLog {
  _id: string;
  trx_id: string;
  request_amount: number;
  request_currency: string;
  total_payable: number;
  payment_currency: string;
  exchange_rate?: number;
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
    proof_name?: string;
    initiated_by?: string;
  };
  payment_gateway_currency_id?: { name?: string; currency_code?: string };
  createdAt: string;
}

type SettlementMode = "gateway" | "wallet" | "manual";

function HospitalCashSettlementInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useI18n();

  const [loading, setLoading] = useState(true);
  const [currencyCode, setCurrencyCode] = useState("NGN");
  const [walletBalance, setWalletBalance] = useState(0);
  const [offlineBalance, setOfflineBalance] = useState(0);
  const [summary, setSummary] = useState<CommissionSummary>({
    totalAccruedCommission: 0,
    pendingUpcomingCommission: 0,
    totalSettledCommission: 0,
    pendingSettlementAmount: 0,
    outstandingCommission: 0,
    availableToSettle: 0,
    completedCashCount: 0,
    cashItems: [],
  });
  const [gatewayCurrencies, setGatewayCurrencies] = useState<GatewayCurrency[]>([]);
  const [settlements, setSettlements] = useState<SettlementLog[]>([]);

  const [mode, setMode] = useState<SettlementMode>("gateway");
  const [amount, setAmount] = useState("");
  const [selectedAlias, setSelectedAlias] = useState("");
  const [reference, setReference] = useState("");
  const [paymentChannel, setPaymentChannel] = useState("Bank Transfer");
  const [notes, setNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [activeListTab, setActiveListTab] = useState<"history" | "bookings">("history");
  const [openId, setOpenId] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [bookingsPage, setBookingsPage] = useState(1);
  const perPage = 8;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hospitals/cash-settlement");
      const json = await res.json();
      if (!res.ok || !json?.data) {
        if (json?.message?.error?.[0]) toast.error(json.message.error[0]);
        return;
      }
      const d = json.data;
      const cur = d.currency?.code || d.wallet?.currency_id?.code || "NGN";
      setCurrencyCode(cur);
      setWalletBalance(Number(d.wallet?.balance || 0));
      setOfflineBalance(Number(d.offlineWalletBalance || 0));
      setSummary(d.summary);
      const gcs: GatewayCurrency[] = d.onlineGatewayCurrencies || [];
      setGatewayCurrencies(gcs);
      if (gcs.length > 0) {
        setSelectedAlias((prev) => (prev && gcs.some((g) => g.alias === prev) ? prev : gcs[0].alias));
      } else {
        setMode((prev) => (prev === "gateway" ? "wallet" : prev));
      }
      const logs: SettlementLog[] = d.settlements || [];
      setSettlements(logs);
      if (logs[0]?._id) setOpenId(logs[0]._id);
      if (d.summary?.availableToSettle > 0) {
        setAmount((prev) => prev || String(d.summary.availableToSettle));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const payment = searchParams.get("payment");
    const msg = searchParams.get("msg");
    if (!payment) return;
    if (payment === "success") {
      toast.success(t("Cash commission payment confirmed and settled!"));
      router.replace("/hospitals/cash-settlement");
    } else if (payment === "pending") {
      toast.info(t("Payment recorded and awaiting gateway confirmation."));
      router.replace("/hospitals/cash-settlement");
    } else if (payment === "canceled") {
      toast.info(t("Commission payment was canceled."));
      router.replace("/hospitals/cash-settlement");
    } else if (payment === "error" || payment === "failed") {
      toast.error(msg || t("Commission payment verification failed."));
      router.replace("/hospitals/cash-settlement");
    }
  }, [searchParams, router, t]);

  const activeGw = gatewayCurrencies.find((g) => g.alias === selectedAlias);

  const parsedAmount = useMemo(() => {
    const v = parseFloat(amount);
    return Number.isFinite(v) && v > 0 ? v : 0;
  }, [amount]);

  const gatewayCalc = useMemo(() => {
    if (!activeGw) {
      return { rate: 1, payable: 0, min: 0, max: 0 };
    }
    const rate = Number(activeGw.rate || 1);
    return {
      rate,
      payable: parsedAmount * rate,
      min: rate > 0 ? activeGw.min_limit / rate : 0,
      max: rate > 0 ? activeGw.max_limit / rate : 0,
    };
  }, [activeGw, parsedAmount]);

  const fillAmountFraction = (fraction: number) => {
    const raw = summary.availableToSettle * fraction;
    setAmount(raw > 0 ? raw.toFixed(2) : "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount <= 0) {
      return toast.error(t("Please enter a valid settlement amount."));
    }
    if (parsedAmount > summary.availableToSettle + 0.009) {
      return toast.error(t("Amount exceeds available unsettled cash commission."));
    }
    if (mode === "wallet" && parsedAmount > walletBalance + 0.009) {
      return toast.error(t("Insufficient hospital online wallet balance."));
    }
    if (mode === "manual" && reference.trim().length < 3) {
      return toast.error(t("Please enter a valid bank/transfer reference number."));
    }

    setSubmitting(true);
    try {
      let res: Response;
      if (mode === "manual") {
        const fd = new FormData();
        fd.append("mode", "manual");
        fd.append("amount", parsedAmount.toFixed(2));
        fd.append("payment_channel", paymentChannel.trim() || "Bank Transfer");
        fd.append("reference", reference.trim());
        fd.append("notes", notes.trim());
        if (proofFile) {
          fd.append("proof_file", proofFile);
        }
        res = await fetch("/api/hospitals/cash-settlement", {
          method: "POST",
          body: fd,
        });
      } else {
        res = await fetch("/api/hospitals/cash-settlement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            amount: parsedAmount,
            gateway_currency: selectedAlias,
            notes: notes.trim(),
          }),
        });
      }

      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not process settlement."));
        return;
      }

      if (mode === "gateway" && json?.data?.redirectUrl) {
        window.location.assign(json.data.redirectUrl);
        return;
      }

      toast.success(
        json?.message?.success?.[0] || t("Cash commission settlement submitted!")
      );
      setReference("");
      setNotes("");
      setProofFile(null);
      setAmount("");
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const historyTotalPages = Math.max(1, Math.ceil(settlements.length / perPage));
  const paginatedSettlements = settlements.slice(
    (historyPage - 1) * perPage,
    historyPage * perPage
  );

  const bookingsTotalPages = Math.max(1, Math.ceil(summary.cashItems.length / perPage));
  const paginatedBookings = summary.cashItems.slice(
    (bookingsPage - 1) * perPage,
    bookingsPage * perPage
  );

  const cards = [
    {
      label: t("Completed Cash Commission"),
      value: summary.totalAccruedCommission.toFixed(2),
      code: currencyCode,
      icon: "las la-coins",
      sub: `${summary.completedCashCount} ${t("completed cash bookings")}`,
    },
    {
      label: t("Settled to Admin"),
      value: summary.totalSettledCommission.toFixed(2),
      code: currencyCode,
      icon: "las la-check-circle",
      sub: t("Approved remittances"),
    },
    {
      label: t("Pending Review"),
      value: summary.pendingSettlementAmount.toFixed(2),
      code: currencyCode,
      icon: "las la-hourglass-half",
      sub: t("Awaiting Admin confirmation"),
    },
    {
      label: t("Outstanding Balance Due"),
      value: summary.outstandingCommission.toFixed(2),
      code: currencyCode,
      icon: "las la-file-invoice-dollar",
      sub: `${t("Available to settle")}: ${summary.availableToSettle.toFixed(2)} ${currencyCode}`,
    },
  ];

  return (
    <div className="mt-10">
      {/* Top KPI Cards (PHP Hospital Portal Style) */}
      <div className="dashboard-card-area pt-2 pb-4">
        <div className="row mb-20-none">
          {cards.map((c) => (
            <div key={c.label} className="col-xxl-3 col-xl-3 col-lg-6 col-md-6 col-sm-6 mb-20">
              <div
                className="dasboard-card-item bg-overlay bg_img"
                style={{ backgroundImage: "url(/frontend/images/element/card-bg.webp)" }}
              >
                <div className="card-title">
                  <span className="title">{c.label}</span>
                  <h4 className="sub-title text--base">
                    {c.value} <span>{c.code}</span>
                  </h4>
                  <small className="d-block text-white-50 mt-1" style={{ fontSize: "12px" }}>
                    {c.sub}
                  </small>
                </div>
                <div className="card-icon">
                  <i className={c.icon} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Settlement Form & Summary */}
      <div className="row mb-30-none">
        <div className="col-xl-7 col-lg-7 mb-30">
          <div className="custom-card p-4 bg-white rounded shadow-sm withdraw-form">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <h4 className="title mb-0">{t("Settle Cash Commission")}</h4>
              {summary.availableToSettle > 0 && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => fillAmountFraction(1)}
                >
                  {t("Fill Full Due")} ({summary.availableToSettle.toFixed(2)} {currencyCode})
                </button>
              )}
            </div>

            {/* 3 Settlement Mode Tabs */}
            <div className="d-flex flex-wrap gap-2 mb-3">
              <button
                type="button"
                className={`btn btn-sm ${
                  mode === "gateway" ? "btn--base text-white" : "btn-outline-secondary"
                }`}
                disabled={gatewayCurrencies.length === 0}
                onClick={() => setMode("gateway")}
              >
                <i className="las la-credit-card me-1" />
                {t("Pay Online Gateway")}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${
                  mode === "wallet" ? "btn--base text-white" : "btn-outline-secondary"
                }`}
                onClick={() => setMode("wallet")}
              >
                <i className="las la-wallet me-1" />
                {t("Deduct Online Wallet")}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${
                  mode === "manual" ? "btn--base text-white" : "btn-outline-secondary"
                }`}
                onClick={() => setMode("manual")}
              >
                <i className="las la-university me-1" />
                {t("Manual Bank Proof")}
              </button>
            </div>

            {mode === "gateway" && activeGw && (
              <div
                className="exchange-area text-center p-2 mb-3 rounded"
                style={{ background: "#f4f6ff" }}
              >
                <span className="fw-bold text--base">
                  {formatExchangeRateText(currencyCode, activeGw.currency_code, gatewayCalc.rate)}
                </span>
              </div>
            )}

            {mode === "wallet" && (
              <div
                className="exchange-area d-flex justify-content-between align-items-center p-2 px-3 mb-3 rounded"
                style={{ background: "#f4f6ff" }}
              >
                <span className="small fw-semibold">{t("Hospital Online Wallet Balance")}:</span>
                <span className="fw-bold text--base">
                  {walletBalance.toFixed(2)} {currencyCode}
                </span>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              {mode === "gateway" && (
                <div className="mb-3">
                  <label className="form-label fw-semibold">{t("Payment Gateway")} *</label>
                  <select
                    className="form--control"
                    value={selectedAlias}
                    onChange={(e) => setSelectedAlias(e.target.value)}
                  >
                    {gatewayCurrencies.map((gc) => (
                      <option key={gc._id} value={gc.alias}>
                        {gc.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="mb-3">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <label className="form-label fw-semibold mb-0">
                    {t("Settlement Amount")} ({currencyCode}) *
                  </label>
                  {summary.availableToSettle > 0 && (
                    <div className="d-flex gap-1">
                      {[0.25, 0.5, 1].map((f) => (
                        <button
                          key={f}
                          type="button"
                          className="btn btn-xs btn-outline-secondary py-0 px-2"
                          style={{ fontSize: "11px" }}
                          onClick={() => fillAmountFraction(f)}
                        >
                          {f === 1 ? t("100%") : `${f * 100}%`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={summary.availableToSettle > 0 ? summary.availableToSettle : undefined}
                  className="form--control"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={t("Enter amount to settle")}
                />
                <div className="d-flex flex-wrap justify-content-between gap-2 small text-muted mt-1">
                  <span>
                    {t("Available Unsettled Due")}:{" "}
                    <strong>
                      {summary.availableToSettle.toFixed(2)} {currencyCode}
                    </strong>
                  </span>
                  {mode === "gateway" && activeGw && (
                    <span>
                      {t("Limit")}: {gatewayCalc.min.toFixed(2)} - {gatewayCalc.max.toFixed(2)}{" "}
                      {currencyCode}
                    </span>
                  )}
                </div>
              </div>

              {mode === "manual" && (
                <>
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="form-label fw-semibold">
                        {t("Payment Channel / Bank")} *
                      </label>
                      <input
                        type="text"
                        className="form--control"
                        required
                        value={paymentChannel}
                        onChange={(e) => setPaymentChannel(e.target.value)}
                        placeholder="e.g. GTBank / Zenith / NIP Transfer"
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label fw-semibold">
                        {t("Transfer Reference / Session ID")} *
                      </label>
                      <input
                        type="text"
                        className="form--control"
                        required
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        placeholder={t("Enter bank transaction reference")}
                      />
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-semibold">
                      {t("Receipt Proof (Image or PDF, Optional)")}
                    </label>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="form--control"
                      onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                    />
                  </div>
                </>
              )}

              {(mode === "wallet" || mode === "manual") && (
                <div className="mb-3">
                  <label className="form-label fw-semibold">{t("Notes (Optional)")}</label>
                  <input
                    type="text"
                    className="form--control"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t("Add optional settlement reference or note")}
                  />
                </div>
              )}

              <button
                type="submit"
                className="btn--base w-100"
                disabled={
                  loading ||
                  submitting ||
                  summary.availableToSettle <= 0 ||
                  (mode === "wallet" && parsedAmount > walletBalance + 0.009)
                }
              >
                {submitting
                  ? t("Processing...")
                  : summary.availableToSettle <= 0
                    ? t("No Unsettled Cash Commission Due")
                    : mode === "gateway"
                      ? t("Proceed to Online Payment")
                      : mode === "wallet"
                        ? t("Settle Instantly from Online Wallet")
                        : t("Submit Remittance Proof")}
              </button>
            </form>
          </div>
        </div>

        {/* Right Accounting Summary Card */}
        <div className="col-xl-5 col-lg-5 mb-30">
          <div className="custom-card p-4 bg-white rounded shadow-sm h-100">
            <h4 className="title mb-3">{t("Cash Commission Breakdown")}</h4>
            <div className="preview-list-wrapper">
              {[
                {
                  icon: "las la-check-double",
                  label: t("Completed Cash Accrued"),
                  value: `${summary.totalAccruedCommission.toFixed(2)} ${currencyCode}`,
                  color: "text--base",
                },
                {
                  icon: "las la-clock",
                  label: t("Upcoming (Pending Cash)"),
                  value: `${summary.pendingUpcomingCommission.toFixed(2)} ${currencyCode}`,
                  color: "text-muted",
                },
                {
                  icon: "las la-check-circle",
                  label: t("Already Settled to Admin"),
                  value: `${summary.totalSettledCommission.toFixed(2)} ${currencyCode}`,
                  color: "text--success",
                },
                {
                  icon: "las la-hourglass-half",
                  label: t("Pending Admin Verification"),
                  value: `${summary.pendingSettlementAmount.toFixed(2)} ${currencyCode}`,
                  color: "text--warning",
                },
                {
                  icon: "las la-exclamation-circle",
                  label: t("Available to Settle Now"),
                  value: `${summary.availableToSettle.toFixed(2)} ${currencyCode}`,
                  color: "text--danger",
                },
                {
                  icon: "las la-wallet",
                  label: t("Online Wallet / Offline Cash"),
                  value: `${walletBalance.toFixed(2)} / ${offlineBalance.toFixed(2)} ${currencyCode}`,
                  color: "text--base",
                },
                ...(mode === "gateway" && activeGw && parsedAmount > 0
                  ? [
                      {
                        icon: "las la-credit-card",
                        label: t("Gateway Payable"),
                        value: `${gatewayCalc.payable.toFixed(2)} ${activeGw.currency_code}`,
                        color: "text--base",
                      },
                    ]
                  : []),
              ].map((row) => (
                <div
                  key={row.label}
                  className="preview-list-item d-flex justify-content-between align-items-center py-3 border-bottom"
                >
                  <div className="preview-list-left d-flex align-items-center gap-2">
                    <div className="preview-list-user-icon">
                      <i className={`${row.icon} fs-5 ${row.color}`} />
                    </div>
                    <span className="fw-semibold">{row.label}</span>
                  </div>
                  <div className="preview-list-right">
                    <span className={`fw-bold ${row.color}`}>{row.value}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="alert alert-info mt-3 mb-0 small">
              <i className="las la-info-circle me-1" />
              {t(
                "Patients who select Pay Cash pay the full amount (hospital fee + platform commission) directly at your desk. Remit completed booking commissions here via online card, wallet deduction, or bank transfer proof."
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Area: Settlement History & Completed Cash Bookings */}
      <div className="dashboard-list-area mt-4">
        <div className="dashboard-header-wrapper d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div className="d-flex flex-wrap gap-2">
            <button
              type="button"
              className={`btn btn-sm ${
                activeListTab === "history" ? "btn--base text-white" : "btn-outline-secondary"
              }`}
              onClick={() => setActiveListTab("history")}
            >
              {t("Settlement History")} ({settlements.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${
                activeListTab === "bookings" ? "btn--base text-white" : "btn-outline-secondary"
              }`}
              onClick={() => setActiveListTab("bookings")}
            >
              {t("Completed Cash Bookings")} ({summary.cashItems.length})
            </button>
          </div>
        </div>

        {activeListTab === "history" ? (
          <div className="dashboard-list-wrapper">
            {settlements.length === 0 ? (
              <div className="dashboard-list-item-wrapper">
                <div className="alert alert-primary text-center mb-0">
                  {t("No cash commission settlements recorded yet.")}
                </div>
              </div>
            ) : (
              <>
                {paginatedSettlements.map((s) => {
                  const badge = getBookingStatusInfo(s.status);
                  const isOpen = openId === s._id;
                  const modeLabel =
                    s.details?.mode === "wallet"
                      ? s.details?.initiated_by === "admin"
                        ? t("Admin Online Wallet Collection")
                        : t("Hospital Online Wallet")
                      : s.details?.mode === "manual"
                        ? `${t("Manual")} (${s.details?.payment_channel || "Bank Transfer"})`
                        : s.payment_gateway_currency_id?.name ||
                          s.details?.gateway_name ||
                          t("Online Gateway");
                  return (
                    <div
                      key={s._id}
                      className={`dashboard-list-item-wrapper ${isOpen ? "active show" : ""}`}
                    >
                      <div
                        className="dashboard-list-item sent"
                        onClick={() => setOpenId(isOpen ? null : s._id)}
                      >
                        <div className="dashboard-list-left">
                          <div className="dashboard-list-user-wrapper">
                            <div className="dashboard-list-user-icon">
                              <i
                                className={
                                  s.status === PaymentGatewayConst.STATUS_SUCCESS
                                    ? "las la-check-circle"
                                    : s.status === PaymentGatewayConst.STATUS_REJECTED
                                      ? "las la-times-circle"
                                      : "las la-hourglass-half"
                                }
                              />
                            </div>
                            <div className="dashboard-list-user-content">
                              <h4 className="title">
                                {t("Cash Commission Settlement via")} {modeLabel}
                              </h4>
                              <span className={badge.class}>{badge.value}</span>
                            </div>
                          </div>
                        </div>
                        <div className="dashboard-list-right">
                          <h4 className="main-money text--base">
                            {Number(s.request_amount).toFixed(2)} {s.request_currency}
                          </h4>
                          <h6 className="sub-money text-muted">
                            {Number(s.total_payable || s.request_amount).toFixed(2)}{" "}
                            {s.payment_currency || s.request_currency}
                          </h6>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="preview-list-wrapper" style={{ display: "block" }}>
                          {[
                            ["las la-hashtag", t("Transaction ID"), s.trx_id],
                            [
                              "las la-exchange-alt",
                              t("Exchange Rate"),
                              formatExchangeRateText(
                                s.request_currency,
                                s.payment_currency || s.request_currency,
                                Number(s.exchange_rate || 1)
                              ),
                            ],
                            ...(s.details?.reference
                              ? [["las la-receipt", t("Transfer Reference"), s.details.reference]]
                              : []),
                            ...(s.remark ? [["las la-sticky-note", t("Note"), s.remark]] : []),
                            [
                              "las la-clock",
                              t("Time & Date"),
                              new Date(s.createdAt).toLocaleString(),
                            ],
                            ...(s.reject_reason
                              ? [
                                  [
                                    "las la-exclamation-triangle",
                                    t("Reject Reason"),
                                    s.reject_reason,
                                  ],
                                ]
                              : []),
                          ].map(([icon, k, v]) => (
                            <div key={k} className="preview-list-item">
                              <div className="preview-list-left">
                                <div className="preview-list-user-wrapper">
                                  <div className="preview-list-user-icon">
                                    <i className={icon} />
                                  </div>
                                  <div className="preview-list-user-content">
                                    <span>{k}</span>
                                  </div>
                                </div>
                              </div>
                              <div className="preview-list-right">
                                <span>{v}</span>
                              </div>
                            </div>
                          ))}
                          {s.proof_url && (
                            <div className="preview-list-item">
                              <div className="preview-list-left">
                                <div className="preview-list-user-wrapper">
                                  <div className="preview-list-user-icon">
                                    <i className="las la-file-invoice" />
                                  </div>
                                  <div className="preview-list-user-content">
                                    <span>{t("Uploaded Proof")}</span>
                                  </div>
                                </div>
                              </div>
                              <div className="preview-list-right">
                                <a
                                  href={s.proof_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn btn-sm btn-outline-primary"
                                >
                                  {t("View Proof")}
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                <PaginationBar
                  page={historyPage}
                  totalPages={historyTotalPages}
                  onPageChange={setHistoryPage}
                />
              </>
            )}
          </div>
        ) : (
          <div className="custom-card p-3 bg-white rounded shadow-sm">
            <div className="table-responsive">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>{t("TRX ID")}</th>
                    <th>{t("Type")}</th>
                    <th>{t("Service / Doctor")}</th>
                    <th>{t("Date")}</th>
                    <th>{t("Hospital Fee")}</th>
                    <th>{t("Platform Commission")}</th>
                    <th>{t("Total Collected (Cash)")}</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.cashItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        {t("No completed cash bookings found yet.")}
                      </td>
                    </tr>
                  ) : (
                    paginatedBookings.map((b) => (
                      <tr key={b.id}>
                        <td className="fw-semibold">{b.trx_id}</td>
                        <td>
                          <span className="badge bg-light text-dark border text-capitalize">
                            {b.kind.replace("-", " ")}
                          </span>
                        </td>
                        <td>{b.label}</td>
                        <td>{b.date}</td>
                        <td>
                          {b.base_fee.toFixed(2)} {currencyCode}
                        </td>
                        <td className="fw-bold text--danger">
                          {b.commission.toFixed(2)} {currencyCode}
                        </td>
                        <td className="fw-semibold">
                          {b.payable_price.toFixed(2)} {currencyCode}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={bookingsPage}
              totalPages={bookingsTotalPages}
              onPageChange={setBookingsPage}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function HospitalCashSettlementPage() {
  return (
    <Suspense fallback={<div className="p-4 text-center">Loading cash settlements...</div>}>
      <HospitalCashSettlementInner />
    </Suspense>
  );
}

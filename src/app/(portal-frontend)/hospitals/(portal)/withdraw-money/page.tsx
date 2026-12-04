"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";
import { formatExchangeRateText, getBookingStatusInfo } from "@/lib/constants";

interface GatewayCurrency {
  _id: string;
  alias: string;
  name: string;
  currency_code: string;
  rate: number;
  min_limit: number;
  max_limit: number;
  fixed_charge: number;
  percent_charge: number;
}

interface WithdrawLog {
  _id: string;
  trx_id: string;
  request_amount: number;
  request_currency: string;
  total_charge: number;
  total_payable: number;
  receive_amount: number;
  payment_currency: string;
  exchange_rate?: number;
  status: number;
  reject_reason?: string;
  payment_gateway_currency_id?: { name?: string };
  createdAt: string;
}

export default function HospitalWithdrawMoneyPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [balance, setBalance] = useState(0);
  const [walletCode, setWalletCode] = useState("NGN");
  const [walletRate, setWalletRate] = useState(1);
  const [gatewayCurrencies, setGatewayCurrencies] = useState<GatewayCurrency[]>([]);
  const [logs, setLogs] = useState<WithdrawLog[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [selectedAlias, setSelectedAlias] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/hospitals/withdraw")
      .then((r) => r.json())
      .then((j) => {
        if (!j?.data) return;
        setBalance(Number(j.data.wallet?.balance || 0));
        setWalletCode(j.data.wallet?.currency_id?.code || j.data.currency?.code || "NGN");
        setWalletRate(Number(j.data.wallet?.currency_id?.rate || 1));
        const gcs: GatewayCurrency[] = j.data.gatewayCurrencies || [];
        setGatewayCurrencies(gcs);
        if (gcs[0]) setSelectedAlias(gcs[0].alias);
        const list: WithdrawLog[] = j.data.logs || [];
        setLogs(list);
        if (list[0]?._id) setOpenId(list[0]._id);
      });
  }, []);

  const activeGw = gatewayCurrencies.find((g) => g.alias === selectedAlias);

  const calc = useMemo(() => {
    const amt = parseFloat(amount) || 0;
    if (!activeGw) {
      return { rate: 1, charge: 0, willGet: 0, payable: 0, min: 0, max: 0, fixedInWallet: 0 };
    }
    const rate = (1 / (walletRate || 1)) * (activeGw.rate || 1);
    const fixedInWallet = activeGw.fixed_charge / rate;
    const pct = amt * (activeGw.percent_charge / 100);
    const charge = fixedInWallet + pct;
    return {
      rate,
      charge,
      fixedInWallet,
      willGet: amt * rate,
      payable: amt + charge,
      min: activeGw.min_limit / rate,
      max: activeGw.max_limit / rate,
    };
  }, [amount, activeGw, walletRate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/hospitals/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(amount),
          gateway_currency: selectedAlias,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not start withdrawal."));
        return;
      }
      router.push(json.data.redirect);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-10">
      <div className="row mb-30-none">
        <div className="col-xl-7 col-lg-7 mb-30">
          <div className="custom-card p-4 bg-white rounded shadow-sm withdraw-form">
            <h4 className="title mb-3">{t("Withdraw Money")}</h4>
            {activeGw && (
              <div className="exchange-area text-center p-2 mb-3 rounded" style={{ background: "#f4f6ff" }}>
                <span className="fw-bold text--base">
                  {formatExchangeRateText(walletCode, activeGw.currency_code, calc.rate)}
                </span>
              </div>
            )}
            <form onSubmit={handleSubmit}>
              <div className="mb-3">
                <label className="form-label fw-semibold">{t("Receiving Gateway")} *</label>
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
              <div className="mb-3">
                <label className="form-label fw-semibold">
                  {t("Amount")} ({walletCode}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  className="form--control"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={t("Enter amount")}
                />
              </div>
              <div className="d-flex flex-wrap justify-content-between gap-2 small text-muted mb-3">
                <span>
                  {t("Available Balance")}: <strong>{balance.toFixed(2)} {walletCode}</strong>
                </span>
                <span>
                  {t("Limit")}: {calc.min.toFixed(2)} - {calc.max.toFixed(2)} {walletCode}
                </span>
                {activeGw && (
                  <span>
                    {t("Charge")}: {calc.fixedInWallet.toFixed(2)} {walletCode} + {Number(activeGw.percent_charge || 0).toFixed(2)}%
                  </span>
                )}
              </div>
              <button type="submit" className="btn--base w-100" disabled={submitting}>
                {submitting ? t("Processing...") : t("Withdraw Money")}
              </button>
            </form>
          </div>
        </div>

        <div className="col-xl-5 col-lg-5 mb-30">
          <div className="custom-card p-4 bg-white rounded shadow-sm h-100">
            <h4 className="title mb-3">{t("Summary")}</h4>
            <div className="preview-list-wrapper">
              {[
                {
                  icon: "las la-receipt",
                  label: t("Entered Amount"),
                  value: `${(parseFloat(amount) || 0).toFixed(2)} ${walletCode}`,
                  color: "text--base",
                },
                {
                  icon: "las la-battery-half",
                  label: t("Total Fees & Charges"),
                  value: `${calc.charge.toFixed(2)} ${walletCode}`,
                  color: "text--warning",
                },
                {
                  icon: "las la-get-pocket",
                  label: t("Will Get"),
                  value: `${calc.willGet.toFixed(2)} ${activeGw?.currency_code || walletCode}`,
                  color: "text--success",
                },
                {
                  icon: "las la-money-check-alt",
                  label: t("Total Payable Amount"),
                  value: `${calc.payable.toFixed(2)} ${walletCode}`,
                  color: "text--danger",
                },
              ].map((row) => (
                <div key={row.label} className="preview-list-item d-flex justify-content-between align-items-center py-3 border-bottom">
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
          </div>
        </div>
      </div>

      <div className="dashboard-list-area mt-4">
        <div className="dashboard-header-wrapper d-flex justify-content-between align-items-center mb-3">
          <h4 className="title mb-0">{t("Latest Withdraw Money")}</h4>
          <Link href="/hospitals/withdraw-money/logs" className="btn--base" style={{ padding: "6px 14px", fontSize: "12px" }}>
            {t("View More")} <i className="las la-arrow-right ms-1" />
          </Link>
        </div>

        <div className="dashboard-list-wrapper">
          {logs.length === 0 ? (
            <div className="dashboard-list-item-wrapper">
              <div className="alert alert-primary text-center mb-0">{t("No withdrawal logs yet.")}</div>
            </div>
          ) : (
            logs.slice(0, 6).map((l) => {
              const badge = getBookingStatusInfo(l.status);
              const isOpen = openId === l._id;
              return (
                <div key={l._id} className={`dashboard-list-item-wrapper ${isOpen ? "active show" : ""}`}>
                  <div
                    className="dashboard-list-item sent"
                    onClick={() => setOpenId(isOpen ? null : l._id)}
                  >
                    <div className="dashboard-list-left">
                      <div className="dashboard-list-user-wrapper">
                        <div className="dashboard-list-user-icon">
                          <i className="las la-arrow-up" />
                        </div>
                        <div className="dashboard-list-user-content">
                          <h4 className="title">
                            {t("Withdraw Money via")} {l.payment_gateway_currency_id?.name || "Manual"}
                          </h4>
                          <span className={badge.class}>{badge.value}</span>
                        </div>
                      </div>
                    </div>
                    <div className="dashboard-list-right">
                      <h4 className="main-money text--base">
                        {Number(l.request_amount).toFixed(2)} {l.request_currency}
                      </h4>
                      <h6 className="sub-money text-muted">
                        {Number(l.receive_amount).toFixed(2)} {l.payment_currency}
                      </h6>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="preview-list-wrapper" style={{ display: "block" }}>
                      {[
                        ["las la-hashtag", t("Transaction ID"), l.trx_id],
                        ["las la-exchange-alt", t("Exchange Rate"), formatExchangeRateText(l.request_currency, l.payment_currency, Number(l.exchange_rate || 1))],
                        ["las la-battery-half", t("Fees & Charges"), `${Number(l.total_charge).toFixed(2)} ${l.request_currency}`],
                        ["las la-wallet", t("Total Payable"), `${Number(l.total_payable).toFixed(2)} ${l.request_currency}`],
                        ["las la-clock", t("Time & Date"), new Date(l.createdAt).toLocaleString()],
                        ...(l.reject_reason ? [["las la-exclamation-triangle", t("Reject Reason"), l.reject_reason]] : []),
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
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

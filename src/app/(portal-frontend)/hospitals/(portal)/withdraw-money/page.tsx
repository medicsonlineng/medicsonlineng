"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { getBookingStatusInfo } from "@/lib/constants";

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
  status: number;
  reject_reason?: string;
  createdAt: string;
}

export default function HospitalWithdrawMoneyPage() {
  const router = useRouter();
  const [balance, setBalance] = useState(0);
  const [walletCode, setWalletCode] = useState("NGN");
  const [walletRate, setWalletRate] = useState(1);
  const [gatewayCurrencies, setGatewayCurrencies] = useState<GatewayCurrency[]>([]);
  const [logs, setLogs] = useState<WithdrawLog[]>([]);
  const [amount, setAmount] = useState("");
  const [selectedAlias, setSelectedAlias] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/hospitals/withdraw")
      .then((r) => r.json())
      .then((j) => {
        if (!j?.data) return;
        setBalance(Number(j.data.wallet?.balance || 0));
        setWalletCode(j.data.wallet?.currency_id?.code || "NGN");
        setWalletRate(Number(j.data.wallet?.currency_id?.rate || 1));
        const gcs: GatewayCurrency[] = j.data.gatewayCurrencies || [];
        setGatewayCurrencies(gcs);
        if (gcs[0]) setSelectedAlias(gcs[0].alias);
        setLogs(j.data.logs || []);
      });
  }, []);

  const activeGw = gatewayCurrencies.find((g) => g.alias === selectedAlias);

  const calc = useMemo(() => {
    const amt = parseFloat(amount) || 0;
    if (!activeGw) {
      return { rate: 1, charge: 0, willGet: 0, payable: 0, min: 0, max: 0 };
    }
    const rate = (1 / (walletRate || 1)) * (activeGw.rate || 1);
    const fixed = activeGw.fixed_charge / rate;
    const pct = amt * (activeGw.percent_charge / 100);
    const charge = fixed + pct;
    return {
      rate,
      charge,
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
        toast.error(json?.message?.error?.[0] || "Could not start withdrawal.");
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
            <h4 className="title mb-3">Withdraw Money</h4>
            {activeGw && (
              <div className="exchange-area text-center p-2 mb-3 rounded" style={{ background: "#f4f6ff" }}>
                <span className="fw-bold text--base">
                  1 {walletCode} = {calc.rate.toFixed(4)} {activeGw.currency_code}
                </span>
              </div>
            )}
            <form onSubmit={handleSubmit}>
              <div className="mb-3">
                <label className="form-label fw-semibold">Receiving Gateway *</label>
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
                <label className="form-label fw-semibold">Amount ({walletCode}) *</label>
                <input
                  type="number"
                  step="0.01"
                  className="form--control"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Enter amount"
                />
              </div>
              <div className="d-flex flex-wrap justify-content-between small text-muted mb-3">
                <span>Available Balance: <strong>{balance.toFixed(2)} {walletCode}</strong></span>
                <span>Limit: {calc.min.toFixed(2)} - {calc.max.toFixed(2)} {walletCode}</span>
              </div>
              <button type="submit" className="btn--base w-100" disabled={submitting}>
                {submitting ? "Processing..." : "Withdraw Money"}
              </button>
            </form>
          </div>
        </div>

        <div className="col-xl-5 col-lg-5 mb-30">
          <div className="custom-card p-4 bg-white rounded shadow-sm h-100">
            <h4 className="title mb-3">Summary</h4>
            <div className="preview-list-wrapper">
              {[
                ["Entered Amount", `${(parseFloat(amount) || 0).toFixed(2)} ${walletCode}`],
                ["Total Fees & Charges", `${calc.charge.toFixed(2)} ${walletCode}`],
                ["Will Get", `${calc.willGet.toFixed(2)} ${activeGw?.currency_code || walletCode}`],
                ["Total Payable Amount", `${calc.payable.toFixed(2)} ${walletCode}`],
              ].map(([k, v]) => (
                <div key={k} className="preview-list-item d-flex justify-content-between py-2 border-bottom">
                  <span className="fw-semibold">{k}</span>
                  <span>{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="table-wrapper mt-4">
        <h4 className="title mb-3">Latest Withdraw Money</h4>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>TRX ID</th>
                <th>Amount</th>
                <th>Fees</th>
                <th>Will Get</th>
                <th>Payable</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4">No withdrawal logs yet.</td>
                </tr>
              ) : (
                logs.map((l) => {
                  const badge = getBookingStatusInfo(l.status);
                  return (
                    <tr key={l._id}>
                      <td>{l.trx_id}</td>
                      <td>{Number(l.request_amount).toFixed(2)} {l.request_currency}</td>
                      <td>{Number(l.total_charge).toFixed(2)} {l.request_currency}</td>
                      <td>{Number(l.receive_amount).toFixed(2)} {l.payment_currency}</td>
                      <td>{Number(l.total_payable).toFixed(2)} {l.request_currency}</td>
                      <td>
                        <span className={badge.class}>{badge.value}</span>
                        {l.reject_reason && (
                          <div className="small text-danger mt-1">{l.reject_reason}</div>
                        )}
                      </td>
                      <td>{new Date(l.createdAt).toLocaleDateString()}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";

export default function PatientWalletHistoryPage() {
  const { formatCurrency } = useApp();
  const [balance, setBalance] = useState(0);
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/frontend/patient?section=wallet")
      .then((r) => r.json())
      .then((d) => {
        setBalance(Number(d.balance || 0));
        setHistory(d.data || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <Breadcrumb title="Wallet History" />
      <section className="section-spacing">
        <div className="container">
          <div className="rounded p-4 mb-4 text-white d-flex justify-content-between align-items-center" style={{ background: "#5670CC" }}>
            <div>
              <span className="text-white-50 font-size-14">Available Wallet Balance</span>
              <h2 className="text-white fw-bold mb-0">{formatCurrency(balance)}</h2>
            </div>
            <i className="ph ph-wallet" style={{ fontSize: 48 }} />
          </div>

          {loading ? (
            <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
          ) : history.length === 0 ? (
            <div className="section-bg rounded p-5 text-center text-muted">No wallet transactions yet.</div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {history.map((h) => {
                let parsed: Record<string, unknown> = {};
                try {
                  parsed = typeof h.activity_data === "string" ? JSON.parse(h.activity_data) : (h.activity_data as Record<string, unknown>) || {};
                } catch {}
                const isCredit = parsed.transaction_type === "credit" || String(h.activity_type || "").includes("refund");
                return (
                  <div key={Number(h.id)} className="section-bg rounded p-4 d-flex justify-content-between align-items-center">
                    <div>
                      <h6 className="fw-semibold mb-1">{String(h.activity_message || parsed.title || "Wallet Activity")}</h6>
                      <small className="text-muted">{String(h.datetime || "")}</small>
                    </div>
                    <strong className={isCredit ? "text-success fs-5" : "text-danger fs-5"}>
                      {isCredit ? "+" : "-"}{formatCurrency(Number(parsed.credit_debit_amount || parsed.amount || 0))}
                    </strong>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

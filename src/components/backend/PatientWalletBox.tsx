"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

export function PatientWalletBox({
  userId,
  initialBalance,
}: {
  userId: number;
  initialBalance: number;
}) {
  const { formatCurrency } = useApp();
  const [balance, setBalance] = useState(initialBalance);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<"credit" | "debit">("credit");
  const [busy, setBusy] = useState(false);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount || 0);
    if (!num || num <= 0) {
      toast.error("Enter a valid positive amount.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/backend/wallet-adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId, amount: num, mode, note }),
      });
      const d = await res.json();
      if (!d.status) {
        toast.error(d.message || "Update failed.");
        return;
      }
      setBalance(Number(d.balance ?? balance));
      setAmount("");
      setNote("");
      toast.success(d.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 pt-3 border-top">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <strong className="small">Wallet Balance:</strong>
        <span className="badge bg-success-subtle text-success fs-6 fw-bold">
          {formatCurrency(balance)}
        </span>
      </div>
      <form onSubmit={handleAdjust} className="d-flex flex-column gap-2">
        <div className="input-group input-group-sm">
          <select
            className="form-select"
            style={{ maxWidth: 95 }}
            value={mode}
            onChange={(e) => setMode(e.target.value as "credit" | "debit")}
          >
            <option value="credit">+ Credit</option>
            <option value="debit">- Debit</option>
          </select>
          <input
            type="number"
            min={1}
            className="form-control"
            placeholder="Amount (₦)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <button type="submit" disabled={busy} className="btn btn-primary">
            {busy ? "..." : "Apply"}
          </button>
        </div>
        <input
          type="text"
          className="form-control form-control-sm"
          placeholder="Adjustment note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </div>
  );
}

"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import Swal from "sweetalert2";

interface EarningRow {
  employee_id: number;
  full_name: string;
  email: string;
  mobile: string;
  total_appointments: number;
  total_commission: number;
  unpaid_amount: number;
  paid_amount: number;
  payout_count: number;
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
  const [currency, setCurrency] = useState("₦");
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/backend/earnings?type=${roleType}`);
      const d = await res.json();
      if (d.status) {
        setRows(d.data || []);
        setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
      }
    } finally {
      setLoading(false);
    }
  }, [roleType]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePayout = async (row: EarningRow) => {
    const resSwal = await Swal.fire({
      title: `Pay Out ${row.full_name}`,
      html: `<p class="small text-muted">Unpaid Commission Balance: <strong>${currency}${row.unpaid_amount.toFixed(2)}</strong></p>`,
      input: "select",
      inputOptions: { bank: "Bank Transfer", cash: "Cash", online: "Online Transfer" },
      inputValue: "bank",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
      confirmButtonText: "Record Payout",
    });
    if (!resSwal.isConfirmed) return;

    const res = await fetch("/api/backend/earnings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        employee_id: row.employee_id,
        user_type: roleType,
        payment_type: resSwal.value || "bank",
        amount: row.unpaid_amount,
      }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      loadData();
    } else {
      toast.error(d.message || "Payout failed");
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">{title}</h4>
        <p className="text-muted small mb-0">{subtitle}</p>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Transactions</th>
                <th>Total Commission</th>
                <th>Paid Out</th>
                <th>Unpaid Balance</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary" /></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-5 text-muted">No earnings records found.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.employee_id}>
                    <td className="fw-semibold">{r.full_name || `#${r.employee_id}`}</td>
                    <td className="small text-muted">{r.email}</td>
                    <td>{r.total_appointments}</td>
                    <td className="fw-semibold">{currency}{r.total_commission.toFixed(2)}</td>
                    <td className="text-success">{currency}{r.paid_amount.toFixed(2)}</td>
                    <td className="fw-bold text-primary">{currency}{r.unpaid_amount.toFixed(2)}</td>
                    <td className="text-end">
                      <button
                        type="button"
                        disabled={r.unpaid_amount <= 0}
                        onClick={() => handlePayout(r)}
                        className="btn btn-sm btn-primary"
                      >
                        <i className="ph ph-hand-coins me-1" /> Pay Out
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

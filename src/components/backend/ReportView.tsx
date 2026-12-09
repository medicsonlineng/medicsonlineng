"use client";

import React, { useEffect, useState, useCallback } from "react";
import { SortableTh, useClientTableSort } from "@/components/backend/SortableTh";

interface SummaryCard {
  label: string;
  value: number;
  isCurrency?: boolean;
  color?: string;
}

interface StaffOption {
  id: number;
  name: string;
}

export function ReportView({
  reportType,
  title,
  subtitle,
  showDateFilter = true,
}: {
  reportType: string;
  title: string;
  subtitle: string;
  showDateFilter?: boolean;
}) {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [summary, setSummary] = useState<SummaryCard[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [currency, setCurrency] = useState("₦");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);

  const isPayoutReport = ["doctor-payout", "vendor-payout", "pharma-payout"].includes(reportType);
  const { sortedRows, sortBy, sortDir, handleSort } = useClientTableSort(rows);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ type: reportType });
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      if (employeeId) qs.set("employee_id", employeeId);
      const res = await fetch(`/api/backend/reports?${qs.toString()}`);
      const d = await res.json();
      if (d.status) {
        setRows(d.data || []);
        setSummary(d.summary || []);
        setStaffOptions(d.staff_options || []);
        setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
      }
    } finally {
      setLoading(false);
    }
  }, [reportType, from, to, employeeId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const cols = rows.length ? Object.keys(rows[0]) : [];
  const exportQs = `type=${reportType}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}${
    employeeId ? `&employee_id=${employeeId}` : ""
  }`;

  const isMoneyColumn = (col: string) =>
    ["amount", "revenue", "price", "commission", "pay", "income", "charges"].some((k) =>
      col.toLowerCase().includes(k)
    );

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">{title}</h4>
          <p className="text-muted small mb-0">{subtitle}</p>
        </div>
        <div className="d-flex gap-2">
          <a href={`/api/backend/reports?${exportQs}&export=csv`} className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-download-simple me-1" /> Export CSV
          </a>
          <a href={`/api/backend/reports?${exportQs}&export=xlsx`} className="btn btn-sm btn-primary">
            <i className="ph ph-file-xls me-1" /> Export Excel
          </a>
        </div>
      </div>

      {/* KPI Summary Cards */}
      {summary.length > 0 && (
        <div className="row g-3 mb-4">
          {summary.map((s) => (
            <div key={s.label} className="col-sm-6 col-xl-3">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-body">
                  <div className="small text-muted mb-1">{s.label}</div>
                  <h4 className={`fw-bold mb-0 text-${s.color || "primary"}`}>
                    {s.isCurrency ? `${currency}${Number(s.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : Number(s.value || 0).toLocaleString()}
                  </h4>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showDateFilter && (
        <div className="card border-0 shadow-sm mb-3">
          <div className="card-body row g-2 align-items-end py-3">
            <div className={isPayoutReport ? "col-md-3" : "col-md-4"}>
              <label className="form-label small fw-semibold mb-1">From Date</label>
              <input type="date" className="form-control form-control-sm" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className={isPayoutReport ? "col-md-3" : "col-md-4"}>
              <label className="form-label small fw-semibold mb-1">To Date</label>
              <input type="date" className="form-control form-control-sm" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            {isPayoutReport && (
              <div className="col-md-3">
                <label className="form-label small fw-semibold mb-1">Recipient</label>
                <select className="form-select form-select-sm" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                  <option value="">All Recipients</option>
                  {staffOptions.map((st) => (
                    <option key={st.id} value={st.id}>{st.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className={isPayoutReport ? "col-md-3" : "col-md-4"}>
              <button type="button" onClick={loadData} className="btn btn-sm btn-primary">
                <i className="ph ph-funnel me-1" /> Apply Filter
              </button>
              <button
                type="button"
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setEmployeeId("");
                }}
                className="btn btn-sm btn-primary-subtle ms-2"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                {cols.map((c) => (
                  <SortableTh
                    key={c}
                    sortKey={c}
                    sortBy={sortBy}
                    sortDir={sortDir}
                    onSort={handleSort}
                    className="text-capitalize"
                    label={c.replace(/_/g, " ")}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={Math.max(1, cols.length)} className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary" /></td></tr>
              ) : sortedRows.length === 0 ? (
                <tr><td colSpan={Math.max(1, cols.length)} className="text-center py-5 text-muted">No report entries found.</td></tr>
              ) : (
                sortedRows.map((r, idx) => (
                  <tr key={idx}>
                    {cols.map((c) => {
                      const val = r[c];
                      const isMoney = isMoneyColumn(c);
                      return (
                        <td key={c}>
                          {isMoney ? (
                            <strong>{currency}{Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                          ) : c === "status" || c === "role" || c === "payment_status" || c === "payment_type" ? (
                            <span
                              className={`badge text-capitalize ${
                                String(val).toLowerCase() === "paid" || String(val).toLowerCase() === "checkout"
                                  ? "bg-success-subtle text-success"
                                  : String(val).toLowerCase() === "cancelled"
                                  ? "bg-danger-subtle text-danger"
                                  : "bg-primary-subtle text-primary"
                              }`}
                            >
                              {String(val || "")}
                            </span>
                          ) : (
                            String(val ?? "-")
                          )}
                        </td>
                      );
                    })}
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

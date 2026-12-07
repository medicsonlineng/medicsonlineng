"use client";

import React, { useEffect, useState, useCallback } from "react";

export function ReportView({
  reportType,
  title,
  subtitle,
  showDateFilter = false,
}: {
  reportType: string;
  title: string;
  subtitle: string;
  showDateFilter?: boolean;
}) {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [currency, setCurrency] = useState("₦");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ type: reportType });
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const res = await fetch(`/api/backend/reports?${qs.toString()}`);
      const d = await res.json();
      if (d.status) {
        setRows(d.data || []);
        setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
      }
    } finally {
      setLoading(false);
    }
  }, [reportType, from, to]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const cols = rows.length ? Object.keys(rows[0]) : [];
  const exportQs = `type=${reportType}${from ? `&from=${from}` : ""}${to ? `&to=${to}` : ""}`;

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">{title}</h4>
          <p className="text-muted small mb-0">{subtitle}</p>
        </div>
        <div className="d-flex gap-2">
          <a href={`/api/backend/reports?${exportQs}&export=csv`} className="btn btn-sm btn-outline-secondary">
            <i className="ph ph-download-simple me-1" /> Export CSV
          </a>
          <a href={`/api/backend/reports?${exportQs}&export=xlsx`} className="btn btn-sm btn-outline-secondary">
            <i className="ph ph-file-xls me-1" /> Export Excel
          </a>
        </div>
      </div>

      {showDateFilter && (
        <div className="card border-0 shadow-sm mb-3">
          <div className="card-body row g-2 align-items-end py-2">
            <div className="col-md-4">
              <label className="form-label small mb-1">From Date</label>
              <input type="date" className="form-control form-control-sm" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="col-md-4">
              <label className="form-label small mb-1">To Date</label>
              <input type="date" className="form-control form-control-sm" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="col-md-4">
              <button type="button" onClick={loadData} className="btn btn-sm btn-primary">Filter</button>
              <button
                type="button"
                onClick={() => {
                  setFrom("");
                  setTo("");
                }}
                className="btn btn-sm btn-light ms-2"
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
                  <th key={c} className="text-capitalize">{c.replace(/_/g, " ")}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={Math.max(1, cols.length)} className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary" /></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={Math.max(1, cols.length)} className="text-center py-5 text-muted">No report entries found.</td></tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={idx}>
                    {cols.map((c) => {
                      const val = r[c];
                      const isMoney = c.includes("amount") || c.includes("revenue");
                      return (
                        <td key={c}>
                          {isMoney ? (
                            <strong>{currency}{Number(val || 0).toFixed(2)}</strong>
                          ) : c === "status" || c === "role" ? (
                            <span className="badge bg-primary-subtle text-primary text-capitalize">{String(val || "")}</span>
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

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/backend/backups?mode=logs")
      .then((r) => r.json())
      .then((d) => {
        if (d.status) setLogs(d.data || []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h4 className="fw-bold mb-1">System Activity Logs</h4>
          <p className="text-muted small mb-0">Audit log of administrative actions, clinical checkouts, payouts & backups</p>
        </div>
        <Link href="/app/backups" className="btn btn-sm btn-outline-primary">
          <i className="ph ph-database me-1" /> DB Backups
        </Link>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>ID</th>
                <th>Module</th>
                <th>Event</th>
                <th>Description</th>
                <th>Actor ID</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary" /></td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-5 text-muted">No activity logs recorded yet.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={Number(l.id)}>
                    <td>#{String(l.id)}</td>
                    <td><span className="badge bg-primary-subtle text-primary">{String(l.log_name || "system")}</span></td>
                    <td><span className="badge bg-light text-dark text-capitalize">{String(l.event || "-")}</span></td>
                    <td className="small">{String(l.description || "-")}</td>
                    <td className="small text-muted">{l.causer_id ? `User #${l.causer_id}` : "System"}</td>
                    <td className="small text-muted">{l.created_at ? new Date(String(l.created_at)).toLocaleString() : "-"}</td>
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

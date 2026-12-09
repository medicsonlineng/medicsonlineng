"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { SortableTh, useClientTableSort } from "@/components/backend/SortableTh";

interface BackupRow extends Record<string, unknown> {
  id: number;
  name: string;
  size: number;
  download_url: string;
  created_at: string;
}

export default function BackupsPage() {
  const [rows, setRows] = useState<BackupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const { sortedRows, sortBy, sortDir, handleSort } = useClientTableSort(rows);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/backups");
      const d = await res.json();
      if (d.status) setRows(d.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const createBackup = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/backend/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create" }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message);
        loadData();
      } else {
        toast.error(d.message || "Backup failed");
      }
    } finally {
      setCreating(false);
    }
  };

  const deleteBackup = async (id: number) => {
    const res = await fetch("/api/backend/backups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Backup deleted.");
      loadData();
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Database Backups</h4>
          <p className="text-muted small mb-0">
            Generate full MongoDB JSON snapshots stored securely in Cloudflare R2 Private Bucket
          </p>
        </div>
        <div className="d-flex gap-2">
          <Link href="/app/backups/logs" className="btn btn-sm btn-primary-subtle">
            <i className="ph ph-clock-clockwise me-1" /> Activity Logs
          </Link>
          <button type="button" disabled={creating} onClick={createBackup} className="btn btn-sm btn-primary">
            <i className="ph ph-cloud-arrow-up me-1" /> {creating ? "Creating Snapshot..." : "Create New Backup"}
          </button>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <SortableTh sortKey="name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Backup File" />
                <SortableTh sortKey="size" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Size" />
                <SortableTh sortKey="created_at" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Created At" />
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary" /></td></tr>
              ) : sortedRows.length === 0 ? (
                <tr><td colSpan={4} className="text-center py-5 text-muted">No backups yet. Click &quot;Create New Backup&quot; to archive MongoDB to Cloudflare R2.</td></tr>
              ) : (
                sortedRows.map((r) => (
                  <tr key={r.id}>
                    <td className="fw-semibold">
                      <i className="ph ph-file-code me-2 text-primary" />
                      {r.name}
                    </td>
                    <td>{(r.size / 1024).toFixed(1)} KB</td>
                    <td className="small text-muted">{r.created_at ? new Date(r.created_at).toLocaleString() : "-"}</td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-1">
                        <a href={r.download_url} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary">
                          <i className="ph ph-download-simple me-1" /> Download
                        </a>
                        <button type="button" onClick={() => deleteBackup(r.id)} className="btn btn-sm btn-outline-danger">
                          <i className="ph ph-trash" />
                        </button>
                      </div>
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

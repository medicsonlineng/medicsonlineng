"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

interface NotifRow {
  id: string;
  subject: string;
  message: string;
  group: string;
  read_at: string | null;
  created_at: string;
}

export default function BackendNotificationsPage() {
  const { refreshAuth } = useApp();
  const [rows, setRows] = useState<NotifRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/notifications");
      const d = await res.json();
      if (d.status) setRows(d.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const act = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/backend/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      await loadData();
      await refreshAuth();
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Notifications</h4>
          <p className="text-muted small mb-0">System, appointment, billing & payout alerts</p>
        </div>
        <div className="d-flex gap-2">
          <button type="button" onClick={() => act({ action: "mark_all_read" })} className="btn btn-sm btn-outline-primary">
            <i className="ph ph-checks me-1" /> Mark All Read
          </button>
          <button type="button" onClick={() => act({ action: "delete_all" })} className="btn btn-sm btn-outline-danger">
            <i className="ph ph-trash me-1" /> Clear All
          </button>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="list-group list-group-flush">
          {loading ? (
            <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
          ) : rows.length === 0 ? (
            <div className="text-center py-5 text-muted">No notifications yet.</div>
          ) : (
            rows.map((n) => (
              <div
                key={n.id}
                className={`list-group-item d-flex justify-content-between align-items-start gap-3 py-3 ${
                  !n.read_at ? "bg-primary-subtle bg-opacity-10" : ""
                }`}
              >
                <div>
                  <div className="d-flex align-items-center gap-2 mb-1">
                    {!n.read_at && <span className="badge bg-primary">New</span>}
                    <span className="fw-semibold">{n.subject}</span>
                    <span className="badge bg-light text-muted text-capitalize">{n.group}</span>
                  </div>
                  <div className="small text-muted">{n.message}</div>
                  <div className="text-muted mt-1" style={{ fontSize: 11 }}>
                    {n.created_at ? new Date(n.created_at).toLocaleString() : ""}
                  </div>
                </div>
                <div className="d-flex gap-1">
                  {!n.read_at && (
                    <button
                      type="button"
                      onClick={() => act({ action: "mark_read", id: n.id })}
                      className="btn btn-sm btn-outline-primary"
                      title="Mark as read"
                    >
                      <i className="ph ph-check" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => act({ action: "delete", id: n.id })}
                    className="btn btn-sm btn-outline-danger"
                    title="Delete"
                  >
                    <i className="ph ph-trash" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

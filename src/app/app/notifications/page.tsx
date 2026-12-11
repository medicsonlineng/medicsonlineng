"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { SortableTh, useClientTableSort } from "@/components/backend/SortableTh";

interface NotifRow extends Record<string, unknown> {
  id: string;
  subject: string;
  type_label: string;
  message: string;
  group: string;
  target_id: string | null;
  href: string;
  user_name: string;
  user_email: string;
  user_avatar: string;
  date_label?: string;
  time_label?: string;
  relative_time?: string;
  read_at: string | null;
  created_at: string;
}

export default function BackendNotificationsPage() {
  const router = useRouter();
  const { refreshAuth } = useApp();
  const [rows, setRows] = useState<NotifRow[]>([]);
  const [loading, setLoading] = useState(true);
  const { sortedRows, sortBy, sortDir, handleSort } = useClientTableSort(rows);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/notifications", { cache: "no-store" });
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
      window.dispatchEvent(new Event("medics:notifications-updated"));
    }
  };

  const handleOpen = async (n: NotifRow) => {
    if (!n.read_at) {
      await fetch("/api/backend/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_read", id: n.id }),
      });
      await refreshAuth();
    }
    if (n.href && n.href !== "/app/notifications") {
      router.push(n.href);
    } else {
      await loadData();
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Notifications</h4>
          <p className="text-muted small mb-0">System, appointment, billing &amp; payout alerts</p>
        </div>
        <div className="d-flex gap-2">
          <button
            type="button"
            onClick={() => act({ action: "mark_all_read" })}
            className="btn btn-sm btn-primary"
          >
            <i className="ph ph-checks me-1" /> Mark All Read
          </button>
          <button
            type="button"
            onClick={() => act({ action: "delete_all" })}
            className="btn btn-sm btn-outline-danger"
          >
            <i className="ph ph-trash me-1" /> Clear All
          </button>
        </div>
      </div>

      {/* Exact PHP notifications/index.blade.php table with table-info unread highlighting */}
      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body p-0">
          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" />
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-5 text-muted">No notifications yet.</div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0 notification-table">
                <thead className="table-light">
                  <tr>
                    <SortableTh sortKey="target_id" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="ID" />
                    <SortableTh sortKey="group" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Type" />
                    <SortableTh sortKey="subject" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Text" />
                    <SortableTh sortKey="user_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Patient / User" />
                    <SortableTh sortKey="created_at" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Updated At" />
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((n) => {
                    const isUnread = !n.read_at;
                    return (
                      <tr key={n.id} className={isUnread ? "table-info" : "kivi-notif-read"}>
                        <td className="text-nowrap">
                          {n.target_id ? (
                            <Link
                              href={n.href}
                              onClick={() => {
                                if (isUnread) {
                                  fetch("/api/backend/notifications", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ action: "mark_read", id: n.id }),
                                  }).then(() => refreshAuth());
                                }
                              }}
                              className={isUnread ? "fw-bold text-decoration-none" : "text-decoration-none"}
                            >
                              #{n.target_id}
                            </Link>
                          ) : (
                            <span className={isUnread ? "fw-bold" : ""}>#{n.id.slice(0, 6)}</span>
                          )}
                        </td>
                        <td>
                          <span className={`text-capitalize ${isUnread ? "fw-bold" : "fw-normal"}`}>
                            {n.group}
                          </span>
                        </td>
                        <td>
                          <div
                            onClick={() => handleOpen(n)}
                            className="cursor-pointer"
                          >
                            <div className={isUnread ? "fw-bold" : "fw-normal"}>{n.subject}</div>
                            {n.message && n.message !== n.subject && (
                              <div className={`small ${isUnread ? "fw-semibold" : "fw-normal"}`}>
                                {n.message}
                              </div>
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="d-flex gap-2 align-items-center">
                            <img
                              src={n.user_avatar || "/img/avatar/avatar.webp"}
                              alt={n.user_name}
                              width={36}
                              height={36}
                              className="rounded-circle object-fit-cover flex-shrink-0"
                            />
                            <div className="min-w-0">
                              <div className={`small text-truncate ${isUnread ? "fw-bold" : "fw-normal"}`}>
                                {n.user_name}
                              </div>
                              <div className="small text-truncate opacity-75">
                                {n.user_email || "--"}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="text-nowrap small">
                          <div className={isUnread ? "fw-bold" : ""}>
                            {n.date_label && n.time_label
                              ? `${n.date_label} ${n.time_label}`
                              : n.created_at
                              ? new Date(n.created_at).toLocaleString()
                              : "-"}
                          </div>
                          {n.relative_time && (
                            <div className="text-muted" style={{ fontSize: 11 }}>
                              {n.relative_time}
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="d-flex gap-1">
                            {isUnread && (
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
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";

export default function UserNotificationsPage() {
  const { refreshAuth } = useApp();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/frontend/patient?section=notifications")
      .then((r) => r.json())
      .then((d) => {
        setRows(d.data || []);
        refreshAuth();
      })
      .finally(() => setLoading(false));
  }, [refreshAuth]);

  return (
    <div>
      <Breadcrumb title="Notifications" />
      <section className="section-spacing">
        <div className="container" style={{ maxWidth: 820 }}>
          {loading ? (
            <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
          ) : rows.length === 0 ? (
            <div className="section-bg rounded p-5 text-center text-muted">You have no notifications yet.</div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {rows.map((n) => {
                let parsed: { subject?: string; data?: { notification_msg?: string } } = {};
                try {
                  parsed = typeof n.data === "string" ? JSON.parse(n.data) : (n.data as typeof parsed) || {};
                } catch {}
                return (
                  <div key={String(n.id)} className="section-bg rounded p-4 d-flex gap-3 align-items-start">
                    <div className="bg-primary-subtle text-primary rounded-circle p-2">
                      <i className="ph ph-bell-ringing fs-5" />
                    </div>
                    <div className="flex-grow-1">
                      <h6 className="fw-semibold mb-1">{parsed.subject || "MedicsOnline Notification"}</h6>
                      <p className="font-size-14 text-body mb-1">
                        {parsed.data?.notification_msg || ""}
                      </p>
                      <small className="text-muted">
                        {n.created_at ? new Date(String(n.created_at)).toLocaleString() : ""}
                      </small>
                    </div>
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

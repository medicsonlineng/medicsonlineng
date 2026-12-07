"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

export default function PluginsPage() {
  const { refreshAuth } = useApp();
  const [plugins, setPlugins] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  const loadPlugins = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/crud/plugins?limit=50");
      const d = await res.json();
      if (d.status) setPlugins(d.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlugins();
  }, [loadPlugins]);

  const togglePlugin = async (p: Record<string, unknown>) => {
    const next = Number(p.status) === 1 ? 0 : 1;
    const res = await fetch("/api/backend/crud/plugins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "toggle_status", id: p.id, status: next }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(`${p.name || p.plugin_name} ${next === 1 ? "activated" : "deactivated"}.`);
      await loadPlugins();
      await refreshAuth();
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">Plugins & Addons</h4>
        <p className="text-muted small mb-0">
          Activate or deactivate optional MedicsOnline modules (Pharma Addon controls pharmacy inventory, prescriptions & profit commissions)
        </p>
      </div>

      {loading ? (
        <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
      ) : (
        <div className="row g-4">
          {plugins.map((p) => {
            const active = Number(p.status) === 1;
            return (
              <div className="col-md-6 col-xl-4" key={Number(p.id)}>
                <div className="card border-0 shadow-sm h-100">
                  <div className="card-body d-flex flex-column">
                    <div className="d-flex justify-content-between align-items-start mb-3">
                      <div className="d-flex align-items-center gap-2">
                        <div className="rounded bg-primary-subtle text-primary p-2">
                          <i className="ph ph-puzzle-piece fs-4" />
                        </div>
                        <div>
                          <h6 className="fw-bold mb-0">{String(p.name || p.plugin_name)}</h6>
                          <small className="text-muted">Version {String(p.version || "1.0.0")}</small>
                        </div>
                      </div>
                      <span className={`badge ${active ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary"}`}>
                        {active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="small text-muted flex-grow-1">
                      {String(
                        p.description ||
                          "Full pharmacy management suite including medicines, batches, expiry alerts, purchase orders, suppliers, prescription dispensing & profit commissions."
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => togglePlugin(p)}
                      className={`btn btn-sm ${active ? "btn-outline-danger" : "btn-primary"} w-100`}
                    >
                      {active ? "Deactivate Plugin" : "Activate Plugin"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {plugins.length === 0 && (
            <div className="col-12">
              <div className="alert alert-info">No plugins registered yet.</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

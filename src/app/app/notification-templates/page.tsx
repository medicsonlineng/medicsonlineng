"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";

const CHANNELS = [
  { key: "IS_MAIL", label: "Email" },
  { key: "PUSH_NOTIFICATION", label: "Push" },
  { key: "IS_CUSTOM_WEBHOOK", label: "Webhook" },
  { key: "IS_SMS", label: "SMS" },
  { key: "IS_WHATSAPP", label: "WhatsApp" },
];

export default function NotificationTemplatesPage() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/notification-templates");
      const d = await res.json();
      if (d.status) {
        setTemplates(d.data || []);
        if (!selectedId && d.data?.length) setSelectedId(Number(d.data[0].id));
      }
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const current = templates.find((t) => Number(t.id) === selectedId);
  const activeMapping = current?.mappings?.[0] || {
    user_type: "user",
    subject: current?.label || "",
    template_detail: "",
    mail_subject: current?.label || "",
    mail_template_detail: "",
  };

  const updateCurrent = (patch: Record<string, unknown>) => {
    setTemplates((prev) => prev.map((t) => (Number(t.id) === selectedId ? { ...t, ...patch } : t)));
  };

  const updateMapping = (patch: Record<string, unknown>) => {
    setTemplates((prev) =>
      prev.map((t) => {
        if (Number(t.id) !== selectedId) return t;
        const maps = [...(t.mappings || [])];
        maps[0] = { ...(maps[0] || activeMapping), ...patch };
        return { ...t, mappings: maps };
      })
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current) return;
    setSaving(true);
    try {
      const res = await fetch("/api/backend/notification-templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: current.id,
          label: current.label,
          status: current.status,
          channels: current.channels,
          mapping: activeMapping,
        }),
      });
      const d = await res.json();
      if (d.status) toast.success(d.message);
      else toast.error(d.message || "Update failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">Notification Templates</h4>
        <p className="text-muted small mb-0">
          Configure all 23 event templates, multi-channel toggles (Mail, Push, SMS, WhatsApp, Webhook) & dynamic [[variables]]
        </p>
      </div>

      {loading ? (
        <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm" style={{ maxHeight: 650, overflowY: "auto" }}>
              <div className="list-group list-group-flush">
                {templates.map((t) => (
                  <button
                    key={Number(t.id)}
                    type="button"
                    onClick={() => setSelectedId(Number(t.id))}
                    className={`list-group-item list-group-item-action text-start ${
                      Number(t.id) === selectedId ? "active" : ""
                    }`}
                  >
                    <div className="fw-semibold small">{String(t.label || t.name)}</div>
                    <div style={{ fontSize: 11, opacity: 0.75 }}>{String(t.type)}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            {current && (
              <form onSubmit={handleSave} className="card border-0 shadow-sm">
                <div className="card-header bg-transparent d-flex justify-content-between align-items-center">
                  <div>
                    <h6 className="fw-bold mb-0">{String(current.label || current.name)}</h6>
                    <small className="text-muted">Event Key: <code>{String(current.type)}</code></small>
                  </div>
                  <div className="form-check form-switch m-0">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      checked={Number(current.status ?? 1) === 1}
                      onChange={(e) => updateCurrent({ status: e.target.checked ? 1 : 0 })}
                    />
                    <label className="form-check-label small">Enabled</label>
                  </div>
                </div>

                <div className="card-body d-flex flex-column gap-3">
                  <div>
                    <label className="form-label small fw-semibold d-block mb-2">Delivery Channels</label>
                    <div className="d-flex flex-wrap gap-3">
                      {CHANNELS.map((ch) => (
                        <div className="form-check form-switch" key={ch.key}>
                          <input
                            type="checkbox"
                            className="form-check-input"
                            id={`ch-${ch.key}`}
                            checked={String(current.channels?.[ch.key]) === "1"}
                            onChange={(e) =>
                              updateCurrent({
                                channels: { ...(current.channels || {}), [ch.key]: e.target.checked ? "1" : "0" },
                              })
                            }
                          />
                          <label className="form-check-label small" htmlFor={`ch-${ch.key}`}>
                            {ch.label}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="form-label small fw-semibold">Notification / Push Subject</label>
                    <input
                      className="form-control form-control-sm"
                      value={String(activeMapping.subject || "")}
                      onChange={(e) => updateMapping({ subject: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label small fw-semibold">In-App & Push Body</label>
                    <textarea
                      rows={3}
                      className="form-control form-control-sm"
                      value={String(activeMapping.template_detail || "")}
                      onChange={(e) => updateMapping({ template_detail: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label small fw-semibold">Email Subject</label>
                    <input
                      className="form-control form-control-sm"
                      value={String(activeMapping.mail_subject || "")}
                      onChange={(e) => updateMapping({ mail_subject: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label small fw-semibold">Email HTML Body</label>
                    <textarea
                      rows={6}
                      className="form-control form-control-sm font-monospace"
                      value={String(activeMapping.mail_template_detail || "")}
                      onChange={(e) => updateMapping({ mail_template_detail: e.target.value })}
                    />
                    <small className="text-muted">
                      Available placeholders: <code>[[company_name]]</code>, <code>[[user_name]]</code>, <code>[[id]]</code>, <code>[[appointment_date]]</code>, <code>[[appointment_time]]</code>
                    </small>
                  </div>

                  <div className="border-top pt-3 d-flex justify-content-end">
                    <button type="submit" disabled={saving} className="btn btn-primary px-4">
                      {saving ? "Saving..." : "Save Template"}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

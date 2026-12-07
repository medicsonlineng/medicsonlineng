"use client";

import React, { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";

const SECTION_META: Array<{ key: string; type: string; title: string; subtitle: string }> = [
  { key: "section_1", type: "landing-page-setting", title: "Section 1 — Hero Banner", subtitle: "Main landing headline, search toggles & hero media" },
  { key: "section_2", type: "landing-page-setting", title: "Section 2 — Categories", subtitle: "Featured medical specialties carousel" },
  { key: "section_3", type: "landing-page-setting", title: "Section 3 — Popular Services", subtitle: "Featured clinical services grid" },
  { key: "section_4", type: "landing-page-setting", title: "Section 4 — Mobile App Promo", subtitle: "Download app banner & store badges" },
  { key: "section_5", type: "landing-page-setting", title: "Section 5 — Featured Clinics", subtitle: "Top medical centers & hospitals" },
  { key: "section_6", type: "landing-page-setting", title: "Section 6 — Specialist Doctors", subtitle: "Featured verified doctors showcase" },
  { key: "section_7", type: "landing-page-setting", title: "Section 7 — FAQ Accordion", subtitle: "Frequently asked patient questions" },
  { key: "section_8", type: "landing-page-setting", title: "Section 8 — Testimonials", subtitle: "Patient ratings & reviews strip" },
  { key: "section_9", type: "landing-page-setting", title: "Section 9 — Latest Blogs", subtitle: "Health articles & news section" },
  { key: "heder-menu-setting", type: "heder-menu-setting", title: "Header Menu", subtitle: "Top public navigation visibility & links" },
  { key: "footer-setting", type: "footer-setting", title: "Footer Setting", subtitle: "Footer columns, copyright & social links" },
];

export default function FrontendSettingPage() {
  const [sections, setSections] = useState<
    Record<string, { status: number; type: string; value: Record<string, unknown> }>
  >({});
  const [activeKey, setActiveKey] = useState("section_1");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/frontend-settings");
      const d = await res.json();
      if (d.status) setSections(d.sections || {});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeMeta = SECTION_META.find((m) => m.key === activeKey) || SECTION_META[0];
  const current = sections[activeKey] || {
    status: 1,
    type: activeMeta.type,
    value: { title: activeMeta.title, subtitle: "", description: "" },
  };

  const updateCurrentValue = (k: string, v: unknown) => {
    setSections((prev) => ({
      ...prev,
      [activeKey]: {
        ...current,
        value: { ...(current.value || {}), [k]: v },
      },
    }));
  };

  const updateStatus = (st: number) => {
    setSections((prev) => ({
      ...prev,
      [activeKey]: { ...current, status: st },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/backend/frontend-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: activeKey,
          type: activeMeta.type,
          status: current.status,
          value: current.value,
        }),
      });
      const d = await res.json();
      if (d.status) toast.success(d.message);
      else toast.error(d.message || "Failed to save section.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h4 className="fw-bold mb-1">Frontend CMS Settings</h4>
        <p className="text-muted small mb-0">
          Control every section of the MedicsOnline public homepage, header navigation & footer
        </p>
      </div>

      {loading ? (
        <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
      ) : (
        <div className="row g-4">
          <div className="col-lg-3">
            <div className="card border-0 shadow-sm">
              <div className="list-group list-group-flush">
                {SECTION_META.map((m) => {
                  const sec = sections[m.key];
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setActiveKey(m.key)}
                      className={`list-group-item list-group-item-action d-flex justify-content-between align-items-center small ${
                        activeKey === m.key ? "active" : ""
                      }`}
                    >
                      <span>{m.title}</span>
                      <span
                        className={`badge rounded-pill ${
                          Number(sec?.status ?? 1) === 1
                            ? activeKey === m.key
                              ? "bg-white text-primary"
                              : "bg-success-subtle text-success"
                            : "bg-secondary-subtle text-secondary"
                        }`}
                      >
                        {Number(sec?.status ?? 1) === 1 ? "ON" : "OFF"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="col-lg-9">
            <form onSubmit={handleSave} className="card border-0 shadow-sm">
              <div className="card-header bg-transparent d-flex justify-content-between align-items-center py-3">
                <div>
                  <h6 className="fw-bold mb-0">{activeMeta.title}</h6>
                  <small className="text-muted">{activeMeta.subtitle}</small>
                </div>
                <div className="form-check form-switch m-0">
                  <input
                    type="checkbox"
                    className="form-check-input"
                    id="secToggle"
                    checked={Number(current.status ?? 1) === 1}
                    onChange={(e) => updateStatus(e.target.checked ? 1 : 0)}
                  />
                  <label className="form-check-label small fw-semibold" htmlFor="secToggle">
                    Visible on Site
                  </label>
                </div>
              </div>

              <div className="card-body row g-3">
                {Object.entries(current.value || {}).map(([fieldKey, fieldVal]) => {
                  const isBool =
                    typeof fieldVal === "boolean" ||
                    fieldKey.startsWith("enable_") ||
                    fieldKey.startsWith("show_") ||
                    fieldKey.includes("status");
                  const isLong = typeof fieldVal === "string" && fieldVal.length > 90;
                  const isObj = typeof fieldVal === "object" && fieldVal !== null;

                  return (
                    <div className={isLong || isObj ? "col-12" : "col-md-6"} key={fieldKey}>
                      <label className="form-label small fw-semibold text-capitalize">
                        {fieldKey.replace(/_/g, " ")}
                      </label>
                      {isBool ? (
                        <div className="form-check form-switch">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={Boolean(Number(fieldVal) === 1 || fieldVal === true || fieldVal === "on")}
                            onChange={(e) => updateCurrentValue(fieldKey, e.target.checked ? 1 : 0)}
                          />
                        </div>
                      ) : isObj ? (
                        <textarea
                          rows={3}
                          className="form-control form-control-sm font-monospace"
                          value={JSON.stringify(fieldVal, null, 2)}
                          onChange={(e) => {
                            try {
                              updateCurrentValue(fieldKey, JSON.parse(e.target.value));
                            } catch {
                              // keep editing
                            }
                          }}
                        />
                      ) : isLong ? (
                        <textarea
                          rows={3}
                          className="form-control form-control-sm"
                          value={String(fieldVal ?? "")}
                          onChange={(e) => updateCurrentValue(fieldKey, e.target.value)}
                        />
                      ) : (
                        <input
                          className="form-control form-control-sm"
                          value={String(fieldVal ?? "")}
                          onChange={(e) => updateCurrentValue(fieldKey, e.target.value)}
                        />
                      )}
                    </div>
                  );
                })}

                <div className="col-12 border-top pt-3 d-flex justify-content-end">
                  <button type="submit" disabled={saving} className="btn btn-primary px-4">
                    <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Section"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

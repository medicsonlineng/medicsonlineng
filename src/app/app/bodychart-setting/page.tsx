"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import Swal from "sweetalert2";

interface BodyChartTemplate {
  id?: number;
  uniqueId: string;
  name: string;
  full_url: string;
  image_name: string;
  default: number;
}

const DEFAULT_FALLBACK_TEMPLATES: BodyChartTemplate[] = [
  {
    uniqueId: "tpl-full-body",
    name: "Full Body",
    full_url: "/dummy-images/body-chart/body_chart_4.png",
    image_name: "body_chart_4.png",
    default: 1,
  },
  {
    uniqueId: "tpl-head-neck",
    name: "Head & Neck",
    full_url: "/dummy-images/body-chart/body_chart_7.png",
    image_name: "body_chart_7.png",
    default: 0,
  },
  {
    uniqueId: "tpl-torso-chest",
    name: "Torso & Chest",
    full_url: "/dummy-images/body-chart/body_chart_8.png",
    image_name: "body_chart_8.png",
    default: 0,
  },
  {
    uniqueId: "tpl-skeletal",
    name: "Skeletal System",
    full_url: "/dummy-images/body-chart/body_chart_12.png",
    image_name: "body_chart_12.png",
    default: 0,
  },
];

function createUid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

export default function BodyChartSettingTemplatesPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingUid, setUploadingUid] = useState<string | null>(null);
  const [templates, setTemplates] = useState<BodyChartTemplate[]>([]);
  const [previewTemplate, setPreviewTemplate] = useState<BodyChartTemplate | null>(null);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/bodychart-templates", { cache: "no-store", credentials: "include" });
      const d = await res.json();
      if (d.status) {
        const list = Array.isArray(d.templates) && d.templates.length > 0 ? d.templates : [];
        setTemplates(list);
      } else {
        toast.error(d.message || "Unable to load body chart templates.");
      }
    } catch {
      toast.error("Failed to fetch body chart templates.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const handleUploadImage = async (uid: string, file: File | null) => {
    if (!file) return;
    setUploadingUid(uid);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "bodychart_template");
      const res = await fetch("/api/backend/upload", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const d = await res.json();
      if (d.status && d.url) {
        setTemplates((prev) =>
          prev.map((t) =>
            t.uniqueId === uid
              ? {
                  ...t,
                  full_url: d.url,
                  image_name: file.name,
                  name: t.name || file.name.replace(/\.[^.]+$/, ""),
                }
              : t
          )
        );
        toast.success("Template image uploaded. Click Save Changes to persist.");
      } else {
        toast.error(d.message || "Upload failed.");
      }
    } catch {
      toast.error("Failed to upload template image.");
    } finally {
      setUploadingUid(null);
    }
  };

  const handleAddTemplate = () => {
    setTemplates((prev) => [
      ...prev,
      {
        uniqueId: createUid(),
        name: "",
        full_url: "/dummy-images/body-chart/body_chart_4.png",
        image_name: "body_chart_4.png",
        default: prev.length === 0 ? 1 : 0,
      },
    ]);
  };

  const handleSetDefault = (uid: string) => {
    setTemplates((prev) => prev.map((t) => ({ ...t, default: t.uniqueId === uid ? 1 : 0 })));
  };

  const handleRemove = async (tpl: BodyChartTemplate) => {
    const res = await Swal.fire({
      title: "Remove template?",
      text: `Delete "${tpl.name || tpl.image_name || "Body Chart Template"}" from body chart templates?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, Remove",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc3545",
    });
    if (!res.isConfirmed) return;
    setTemplates((prev) => prev.filter((t) => t.uniqueId !== tpl.uniqueId));
  };

  const handleSeedDefaults = () => {
    const existingUrls = new Set(templates.map((t) => t.full_url));
    const additions = DEFAULT_FALLBACK_TEMPLATES.filter((d) => !existingUrls.has(d.full_url)).map((d) => ({
      ...d,
      uniqueId: createUid(),
      default: templates.length === 0 && d.default === 1 ? 1 : 0,
    }));
    if (additions.length === 0) {
      toast.info("All standard anatomical templates are already listed.");
      return;
    }
    setTemplates((prev) => [...prev, ...additions]);
    toast.success(`Added ${additions.length} anatomical starter template(s). Click Save Changes to persist.`);
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid = templates.find((t) => !t.name.trim() || !t.full_url.trim());
    if (invalid) {
      toast.error("Every template must have both a name and an uploaded image.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/backend/bodychart-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "save_all", templates }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message || "Body chart templates saved!");
        await loadTemplates();
      } else {
        toast.error(d.message || "Failed to save templates.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="d-flex flex-column gap-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div>
          <div className="d-flex align-items-center gap-2 mb-1">
            <Link href="/app/settings/bodychart-setting" className="btn btn-sm btn-outline-secondary">
              <i className="ph ph-arrow-left me-1" /> Back to Settings
            </Link>
            <h4 className="fw-bold mb-0">Body Chart Templates</h4>
          </div>
          <p className="text-muted small mb-0">
            Manage anatomical image templates, preview drawings, and select the default chart used inside Patient Encounters.
          </p>
        </div>

        <div className="d-flex flex-wrap gap-2">
          <button type="button" onClick={handleSeedDefaults} className="btn btn-sm btn-outline-primary">
            <i className="ph ph-images me-1" /> Add Standard Templates
          </button>
          <button type="button" onClick={handleAddTemplate} className="btn btn-sm btn-secondary">
            <i className="ph ph-plus-circle me-1" /> Add New Images
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card border-0 shadow-sm p-5 text-center">
          <div className="spinner-border text-primary mx-auto" />
        </div>
      ) : (
        <form onSubmit={handleSaveAll} className="card border-0 shadow-sm">
          <div className="card-header bg-transparent d-flex justify-content-between align-items-center py-3">
            <span className="fw-semibold">Image Template Section ({templates.length})</span>
            <span className="badge bg-primary-subtle text-primary">
              Default:{" "}
              {templates.find((t) => t.default === 1)?.name ||
                (templates[0]?.name ? `${templates[0].name} (First)` : "None")}
            </span>
          </div>
          <div className="card-body p-0">
            <div className="table-responsive">
              <table className="table align-middle mb-0">
                <thead>
                  <tr>
                    <th style={{ width: 92 }}>Preview</th>
                    <th>Name</th>
                    <th>Image Upload / File</th>
                    <th style={{ width: 120 }}>Default</th>
                    <th style={{ width: 170 }} className="text-end">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {templates.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-5 text-muted">
                        No body chart templates configured yet. Click <strong>Add New Images</strong> or{" "}
                        <strong>Add Standard Templates</strong> to begin.
                      </td>
                    </tr>
                  ) : (
                    templates.map((tpl, idx) => (
                      <tr key={tpl.uniqueId}>
                        <td>
                          <div
                            className="border rounded bg-body-tertiary d-flex align-items-center justify-content-center overflow-hidden cursor-pointer"
                            style={{ width: 72, height: 56 }}
                            onClick={() => setPreviewTemplate(tpl)}
                            title="Click to preview"
                          >
                            <img
                              src={tpl.full_url || "/dummy-images/body-chart/body_chart_4.png"}
                              alt={tpl.name || `Template ${idx + 1}`}
                              style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src =
                                  "/dummy-images/body-chart/body_chart_4.png";
                              }}
                            />
                          </div>
                        </td>
                        <td>
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="e.g. Muscular System"
                            required
                            value={tpl.name}
                            onChange={(e) =>
                              setTemplates((prev) =>
                                prev.map((t) =>
                                  t.uniqueId === tpl.uniqueId ? { ...t, name: e.target.value } : t
                                )
                              )
                            }
                          />
                        </td>
                        <td>
                          <div className="d-flex flex-column gap-1">
                            <input
                              type="file"
                              accept="image/*"
                              className="form-control form-control-sm"
                              disabled={uploadingUid === tpl.uniqueId}
                              onChange={(e) => handleUploadImage(tpl.uniqueId, e.target.files?.[0] || null)}
                            />
                            <small className="text-muted text-truncate" style={{ maxWidth: 260 }}>
                              {uploadingUid === tpl.uniqueId
                                ? "Uploading image..."
                                : tpl.image_name || tpl.full_url}
                            </small>
                          </div>
                        </td>
                        <td>
                          <div className="form-check">
                            <input
                              type="radio"
                              className="form-check-input"
                              name="defaultBodyChartTemplate"
                              id={`default-tpl-${tpl.uniqueId}`}
                              checked={Number(tpl.default) === 1}
                              onChange={() => handleSetDefault(tpl.uniqueId)}
                            />
                            <label htmlFor={`default-tpl-${tpl.uniqueId}`} className="form-check-label small">
                              Default
                            </label>
                          </div>
                        </td>
                        <td className="text-end">
                          <div className="d-inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => setPreviewTemplate(tpl)}
                              className="btn btn-sm btn-outline-primary"
                              title="Preview Template"
                            >
                              <i className="ph ph-eye" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemove(tpl)}
                              className="btn btn-sm btn-danger"
                            >
                              Remove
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
          <div className="card-footer bg-transparent d-flex justify-content-between align-items-center py-3">
            <button type="button" onClick={handleAddTemplate} className="btn btn-info text-white btn-sm">
              <i className="ph ph-plus me-1" /> Add New Images
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary px-4">
              <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      )}

      {/* Template Preview Modal */}
      {previewTemplate && (
        <>
          <div className="react-modal-backdrop" style={{ zIndex: 2040 }} onClick={() => setPreviewTemplate(null)} />
          <div className="modal fade show d-block" style={{ zIndex: 2050 }} tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered modal-lg">
              <div className="modal-content section-bg">
                <div className="modal-header border-bottom">
                  <h5 className="modal-title fw-bold">
                    {previewTemplate.name || "Body Chart Template Preview"}
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setPreviewTemplate(null)}
                    aria-label="Close"
                  />
                </div>
                <div className="modal-body text-center bg-body-tertiary">
                  <img
                    src={previewTemplate.full_url || "/dummy-images/body-chart/body_chart_4.png"}
                    alt={previewTemplate.name}
                    className="img-fluid rounded border bg-white"
                    style={{ maxHeight: 460, objectFit: "contain" }}
                  />
                  <div className="mt-2 small text-muted">{previewTemplate.image_name || previewTemplate.full_url}</div>
                </div>
                <div className="modal-footer border-top">
                  <button type="button" className="btn btn-secondary" onClick={() => setPreviewTemplate(null)}>
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

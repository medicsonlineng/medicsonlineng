"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

interface TrxSettingRow {
  _id?: string;
  slug: string;
  title?: string | null;
  fixed_charge: number;
  percent_charge: number;
  min_limit: number;
  max_limit: number;
  status: boolean;
}

const SLUG_LABELS: Record<string, string> = {
  doctor: "Doctor Booking Charges",
  "home-service": "Home Service Charges",
  "health-package": "Health Package Charges",
};

export default function AdminTrxSettingsPage() {
  const [settings, setSettings] = useState<TrxSettingRow[]>([]);
  const [curCode, setCurCode] = useState("NGN");
  const [loading, setLoading] = useState(true);
  const [savingSlug, setSavingSlug] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/admin/trx-settings");
      const j = await r.json();
      if (j?.data?.currency?.code) setCurCode(j.data.currency.code);
      if (Array.isArray(j?.data?.settings)) {
        setSettings(j.data.settings);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateField = (
    slug: string,
    field: "fixed_charge" | "percent_charge" | "min_limit" | "max_limit" | "status",
    value: number | boolean
  ) => {
    setSettings((prev) =>
      prev.map((item) => (item.slug === slug ? { ...item, [field]: value } : item))
    );
  };

  const handleSave = async (e: React.FormEvent, item: TrxSettingRow) => {
    e.preventDefault();
    setSavingSlug(item.slug);
    try {
      const res = await fetch("/api/admin/trx-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: item.slug,
          fixed_charge: Number(item.fixed_charge || 0),
          percent_charge: Number(item.percent_charge || 0),
          min_limit: Number(item.min_limit || 0),
          max_limit: Number(item.max_limit || 0),
          status: Boolean(item.status),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(`${item.title || SLUG_LABELS[item.slug] || item.slug} updated!`);
      } else {
        toast.error(json?.message?.error?.[0] || "Failed to update charges.");
      }
    } finally {
      setSavingSlug(null);
    }
  };

  if (loading) {
    return (
      <div className="custom-card p-4 bg-white rounded text-center text-muted">
        Loading fees &amp; charges...
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-4">
      <div className="custom-card p-3 bg-white rounded">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <h5 className="title mb-1">Platform Fees &amp; Charges</h5>
            <p className="small text-muted mb-0">
              Platform retains Fixed + Percent Charges on each confirmed booking while hospitals receive 100% of their listed service or consultation fee.
            </p>
          </div>
          <span className="badge badge--primary px-3 py-2">Default Currency: {curCode}</span>
        </div>
      </div>

      {settings.map((item) => {
        const title = item.title || SLUG_LABELS[item.slug] || item.slug;
        const sampleBase = 10000;
        const sampleCharge = item.status
          ? Number(item.fixed_charge || 0) + (Number(item.percent_charge || 0) / 100) * sampleBase
          : 0;
        return (
          <div key={item.slug} className="custom-card mb-10">
            <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
              <h6 className="title mb-0">{title}</h6>
              <div className="d-flex align-items-center gap-2">
                <span className="small text-muted">
                  Example ({sampleBase.toLocaleString()} {curCode}): Admin earns{" "}
                  <strong>
                    {sampleCharge.toFixed(2)} {curCode}
                  </strong>
                </span>
                <div className="form-check form-switch mb-0 ms-2">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id={`trx-status-${item.slug}`}
                    checked={Boolean(item.status)}
                    onChange={(e) => updateField(item.slug, "status", e.target.checked)}
                  />
                  <label className="form-check-label small" htmlFor={`trx-status-${item.slug}`}>
                    {item.status ? "Active" : "Paused"}
                  </label>
                </div>
              </div>
            </div>
            <div className="card-body">
              <form className="card-form" onSubmit={(e) => handleSave(e, item)}>
                <div className="row">
                  <div className="col-xl-6 col-lg-6 mb-10">
                    <div className="custom-inner-card">
                      <div className="card-inner-header">
                        <h5 className="title">Charges</h5>
                      </div>
                      <div className="card-inner-body">
                        <div className="row">
                          <div className="col-xxl-12 col-xl-6 col-lg-6 form-group">
                            <label>Fixed Charge*</label>
                            <div className="input-group">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                className="form--control"
                                required
                                value={item.fixed_charge}
                                onChange={(e) =>
                                  updateField(item.slug, "fixed_charge", Number(e.target.value))
                                }
                              />
                              <span className="input-group-text">{curCode}</span>
                            </div>
                          </div>
                          <div className="col-xxl-12 col-xl-6 col-lg-6 form-group">
                            <label>Percent Charge*</label>
                            <div className="input-group">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                className="form--control"
                                required
                                value={item.percent_charge}
                                onChange={(e) =>
                                  updateField(item.slug, "percent_charge", Number(e.target.value))
                                }
                              />
                              <span className="input-group-text">%</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="col-xl-6 col-lg-6 mb-10">
                    <div className="custom-inner-card">
                      <div className="card-inner-header">
                        <h5 className="title">Range (0 = No Limit)</h5>
                      </div>
                      <div className="card-inner-body">
                        <div className="row">
                          <div className="col-xxl-12 col-xl-6 col-lg-6 form-group">
                            <label>Minimum Amount</label>
                            <div className="input-group">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                className="form--control"
                                required
                                value={item.min_limit}
                                onChange={(e) =>
                                  updateField(item.slug, "min_limit", Number(e.target.value))
                                }
                              />
                              <span className="input-group-text">{curCode}</span>
                            </div>
                          </div>
                          <div className="col-xxl-12 col-xl-6 col-lg-6 form-group">
                            <label>Maximum Amount</label>
                            <div className="input-group">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                className="form--control"
                                required
                                value={item.max_limit}
                                onChange={(e) =>
                                  updateField(item.slug, "max_limit", Number(e.target.value))
                                }
                              />
                              <span className="input-group-text">{curCode}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="row mb-10-none">
                  <div className="col-xl-12 col-lg-12 form-group">
                    <button
                      type="submit"
                      className="btn--base w-100"
                      disabled={savingSlug === item.slug}
                    >
                      {savingSlug === item.slug ? "Updating..." : "Update"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })}
    </div>
  );
}

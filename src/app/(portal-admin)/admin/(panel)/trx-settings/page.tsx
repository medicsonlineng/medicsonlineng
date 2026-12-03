"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function AdminTrxSettingsPage() {
  const [fixedCharge, setFixedCharge] = useState("500");
  const [percentCharge, setPercentCharge] = useState("1");
  const [curCode, setCurCode] = useState("NGN");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/trx-settings")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.currency?.code) setCurCode(j.data.currency.code);
        const doc = (j?.data?.settings || []).find((s: { slug: string }) => s.slug === "doctor");
        if (doc) {
          setFixedCharge(String(doc.fixed_charge ?? 500));
          setPercentCharge(String(doc.percent_charge ?? 1));
        }
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/trx-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: "doctor",
          fixed_charge: Number(fixedCharge),
          percent_charge: Number(percentCharge),
        }),
      });
      if (res.ok) toast.success("Doctor booking charges updated!");
      else toast.error("Failed to update charges.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="custom-card p-4 bg-white rounded">
      <h5 className="title mb-4">Doctor Booking Charges</h5>
      <form onSubmit={handleSave}>
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label fw-bold">Fixed Charge ({curCode})</label>
            <input
              type="number"
              step="0.01"
              className="form--control"
              required
              value={fixedCharge}
              onChange={(e) => setFixedCharge(e.target.value)}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label fw-bold">Percent Charge (%)</label>
            <input
              type="number"
              step="0.01"
              className="form--control"
              required
              value={percentCharge}
              onChange={(e) => setPercentCharge(e.target.value)}
            />
          </div>
          <div className="col-12 mt-3">
            <button type="submit" className="btn--base w-100" disabled={saving}>
              {saving ? "Updating..." : "Update"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

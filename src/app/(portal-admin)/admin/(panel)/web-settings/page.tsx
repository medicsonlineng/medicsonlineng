"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function AdminWebSettingsPage() {
  const [tab, setTab] = useState<"basic" | "assets" | "seo">("basic");
  const [basic, setBasic] = useState<Record<string, unknown>>({});
  const [seo, setSeo] = useState<{ title: string; desc: string; tags: string }>({
    title: "",
    desc: "",
    tags: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/web-settings")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.basic) setBasic(j.data.basic);
        if (j?.data?.seo) {
          setSeo({
            title: j.data.seo.title || "",
            desc: j.data.seo.desc || "",
            tags: (j.data.seo.tags || []).join(", "),
          });
        }
      });
  }, []);

  const saveBasic = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/web-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "basic", data: basic }),
      });
      if (res.ok) toast.success("Basic settings updated!");
      else toast.error("Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const saveAssets = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData(e.currentTarget);
      const res = await fetch("/api/admin/image-assets", { method: "POST", body: fd });
      if (res.ok) toast.success("Branding image assets uploaded to R2!");
      else toast.error("Failed to upload assets.");
    } finally {
      setSaving(false);
    }
  };

  const saveSeo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/web-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "seo",
          title: seo.title,
          desc: seo.desc,
          tags: seo.tags.split(",").map((s) => s.trim()).filter(Boolean),
        }),
      });
      if (res.ok) toast.success("SEO settings saved!");
    } finally {
      setSaving(false);
    }
  };

  const activationKeys = [
    ["user_registration", "User Registration"],
    ["secure_password", "User Secure Password"],
    ["agree_policy", "User Agree Policy"],
    ["force_ssl", "Force SSL"],
    ["email_verification", "User Email Verification"],
    ["email_notification", "User Email Notification"],
    ["push_notification", "User Push Notification"],
    ["hospital_registration", "Hospital Registration"],
    ["hospital_secure_password", "Hospital Secure Password"],
    ["hospital_agree_policy", "Hospital Agree Policy"],
    ["hospital_email_verification", "Hospital Email Verification"],
    ["hospital_email_notification", "Hospital Email Notification"],
    ["hospital_push_notification", "Hospital Push Notification"],
    ["hospital_kyc_verification", "Hospital KYC Verification"],
  ];

  return (
    <div className="custom-card p-4 bg-white rounded">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h5 className="title mb-0">Web Settings</h5>
        <div className="btn-group">
          {(["basic", "assets", "seo"] as const).map((t) => (
            <button key={t} type="button" className={`btn btn-sm ${tab === t ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab(t)}>
              {t === "basic" ? "Basic Settings" : t === "assets" ? "Image Assets" : "Setup SEO"}
            </button>
          ))}
        </div>
      </div>

      {tab === "basic" && (
        <form onSubmit={saveBasic}>
          <h6 className="mb-3">User & Frontend Branding</h6>
          <div className="row g-3 mb-4">
            <div className="col-md-3">
              <label className="small fw-bold">Site Name</label>
              <input className="form--control" value={String(basic.site_name || "")} onChange={(e) => setBasic({ ...basic, site_name: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">Site Title</label>
              <input className="form--control" value={String(basic.site_title || "")} onChange={(e) => setBasic({ ...basic, site_title: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">Base Color</label>
              <div className="d-flex gap-2">
                <input type="color" value={String(basic.base_color || "#637DFE")} onChange={(e) => setBasic({ ...basic, base_color: e.target.value })} style={{ width: "44px", height: "40px" }} />
                <input className="form--control" value={String(basic.base_color || "#637DFE")} onChange={(e) => setBasic({ ...basic, base_color: e.target.value })} />
              </div>
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">Secondary Color</label>
              <div className="d-flex gap-2">
                <input type="color" value={String(basic.secondary_color || "#203499")} onChange={(e) => setBasic({ ...basic, secondary_color: e.target.value })} style={{ width: "44px", height: "40px" }} />
                <input className="form--control" value={String(basic.secondary_color || "#203499")} onChange={(e) => setBasic({ ...basic, secondary_color: e.target.value })} />
              </div>
            </div>
          </div>

          <h6 className="mb-3">Hospital Portal Branding</h6>
          <div className="row g-3 mb-4">
            <div className="col-md-3">
              <label className="small fw-bold">Hospital Site Name</label>
              <input className="form--control" value={String(basic.hospital_site_name || "")} onChange={(e) => setBasic({ ...basic, hospital_site_name: e.target.value })} />
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">Hospital Base Color</label>
              <div className="d-flex gap-2">
                <input type="color" value={String(basic.hospital_base_color || "#7A5FFF")} onChange={(e) => setBasic({ ...basic, hospital_base_color: e.target.value })} style={{ width: "44px", height: "40px" }} />
                <input className="form--control" value={String(basic.hospital_base_color || "#7A5FFF")} onChange={(e) => setBasic({ ...basic, hospital_base_color: e.target.value })} />
              </div>
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">Hospital Secondary Color</label>
              <div className="d-flex gap-2">
                <input type="color" value={String(basic.hospital_secondary_color || "#552DD3")} onChange={(e) => setBasic({ ...basic, hospital_secondary_color: e.target.value })} style={{ width: "44px", height: "40px" }} />
                <input className="form--control" value={String(basic.hospital_secondary_color || "#552DD3")} onChange={(e) => setBasic({ ...basic, hospital_secondary_color: e.target.value })} />
              </div>
            </div>
            <div className="col-md-3">
              <label className="small fw-bold">OTP Expiry (sec)</label>
              <input type="number" className="form--control" value={Number(basic.otp_exp_seconds || 3600)} onChange={(e) => setBasic({ ...basic, otp_exp_seconds: Number(e.target.value) })} />
            </div>
          </div>

          <h6 className="mb-3">Activation Controls</h6>
          <div className="row g-2 mb-4">
            {activationKeys.map(([key, label]) => (
              <div key={key} className="col-md-3">
                <label className="d-flex justify-content-between align-items-center border rounded p-2 small" style={{ cursor: "pointer" }}>
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(basic[key])}
                    onChange={(e) => setBasic({ ...basic, [key]: e.target.checked })}
                  />
                </label>
              </div>
            ))}
          </div>

          <button type="submit" className="btn--base w-100" disabled={saving}>
            {saving ? "Saving..." : "Update Basic Settings"}
          </button>
        </form>
      )}

      {tab === "assets" && (
        <form onSubmit={saveAssets}>
          <div className="row g-3">
            {[
              ["site_logo", "Site Logo (Light)"],
              ["site_logo_dark", "Site Logo (Dark)"],
              ["site_fav", "Site Favicon (Light)"],
              ["site_fav_dark", "Site Favicon (Dark)"],
              ["hospital_site_logo", "Hospital Logo (Light)"],
              ["hospital_site_logo_dark", "Hospital Logo (Dark)"],
              ["hospital_site_fav", "Hospital Favicon (Light)"],
              ["hospital_site_fav_dark", "Hospital Favicon (Dark)"],
            ].map(([name, label]) => (
              <div key={name} className="col-md-6">
                <label className="small fw-bold">{label}</label>
                <input type="file" name={name} accept="image/*" className="form--control" />
              </div>
            ))}
            <div className="col-12 mt-3">
              <button type="submit" className="btn--base w-100" disabled={saving}>
                Upload & Update Image Assets
              </button>
            </div>
          </div>
        </form>
      )}

      {tab === "seo" && (
        <form onSubmit={saveSeo}>
          <div className="mb-3">
            <label className="small fw-bold">Meta Title</label>
            <input className="form--control" value={seo.title} onChange={(e) => setSeo({ ...seo, title: e.target.value })} />
          </div>
          <div className="mb-3">
            <label className="small fw-bold">Meta Description</label>
            <textarea className="form--control" value={seo.desc} onChange={(e) => setSeo({ ...seo, desc: e.target.value })} />
          </div>
          <div className="mb-3">
            <label className="small fw-bold">Meta Tags (comma separated)</label>
            <input className="form--control" value={seo.tags} onChange={(e) => setSeo({ ...seo, tags: e.target.value })} />
          </div>
          <button type="submit" className="btn--base w-100" disabled={saving}>
            Update SEO
          </button>
        </form>
      )}
    </div>
  );
}

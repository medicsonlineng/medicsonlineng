"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";

function AdminWebSettingsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab = tabParam === "assets" || tabParam === "seo" ? tabParam : "basic";
  const [tab, setTab] = useState<"basic" | "assets" | "seo">(initialTab);
  const [basic, setBasic] = useState<Record<string, unknown>>({});
  const [timezones, setTimezones] = useState<string[]>(["Africa/Lagos"]);
  const [seo, setSeo] = useState<{ title: string; desc: string; tags: string }>({
    title: "",
    desc: "",
    tags: "",
  });
  const [saving, setSaving] = useState(false);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadSettings = () => {
    fetch("/api/admin/web-settings", { cache: "no-store" })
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
  };

  useEffect(() => {
    loadSettings();
    fetch("/api/global?type=timezones")
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j?.data?.timezones) && j.data.timezones.length > 0) {
          setTimezones(j.data.timezones);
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
      if (res.ok) {
        toast.success("Basic settings updated!");
        router.refresh();
      } else toast.error("Failed to save settings.");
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
      if (res.ok) {
        toast.success("Branding image assets uploaded to R2!");
        loadSettings();
        router.refresh();
      } else {
        toast.error("Failed to upload assets.");
      }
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
      if (res.ok) {
        toast.success("SEO settings saved!");
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleActivation = async (key: string, label: string) => {
    const nextVal = !Boolean(basic[key]);
    setBasic((prev) => ({ ...prev, [key]: nextVal }));
    setTogglingKey(key);
    try {
      const res = await fetch("/api/admin/web-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "activation", key, value: nextVal }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBasic((prev) => ({ ...prev, [key]: !nextVal }));
        toast.error(json?.message?.error?.[0] || `Failed to update ${label}.`);
        return;
      }
      toast.success(`${label} ${nextVal ? "Activated" : "Deactivated"}!`);
      router.refresh();
    } catch {
      setBasic((prev) => ({ ...prev, [key]: !nextVal }));
      toast.error(`Failed to update ${label}.`);
    } finally {
      setTogglingKey(null);
    }
  };

  const userActivationKeys: Array<[string, string]> = [
    ["user_registration", "User Registration"],
    ["secure_password", "Secure Password"],
    ["agree_policy", "Agree Policy"],
    ["force_ssl", "Force SSL"],
    ["email_verification", "Email Verification"],
    ["email_notification", "Email Notification"],
    ["push_notification", "Push Notification"],
  ];

  const hospitalActivationKeys: Array<[string, string]> = [
    ["hospital_registration", "Hospital Registration"],
    ["hospital_secure_password", "Secure Password"],
    ["hospital_agree_policy", "Agree Policy"],
    ["hospital_email_verification", "Email Verification"],
    ["hospital_email_notification", "Email Notification"],
    ["hospital_push_notification", "Push Notification"],
    ["hospital_kyc_verification", "KYC Verification"],
  ];

  const resolvePreview = (keyName: string) => {
    const val = String(basic[keyName] || "").trim();
    if (!val) return "/backend/images/default/default.webp";
    if (val.startsWith("http") || val.startsWith("/")) return val;
    const clean = val.replace(/^\/?image-assets\//, "");
    const r2 = process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.replace(/\/$/, "");
    if (val.includes("/") && r2) return `${r2}/image-assets/${clean}`;
    if (val.includes("/")) return `/api/files/local?key=${encodeURIComponent(val)}`;
    return `/backend/images/web-settings/image-assets/${clean}`;
  };

  return (
    <div className="custom-card p-4 bg-white rounded">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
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
          <h6 className="mb-3">User &amp; Frontend Branding</h6>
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
            <div className="col-md-4">
              <label className="small fw-bold">Timezone</label>
              <select className="form--control" value={String(basic.timezone || "Africa/Lagos")} onChange={(e) => setBasic({ ...basic, timezone: e.target.value })}>
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">Web Version</label>
              <input className="form--control" value={String(basic.web_version || "1.0.0")} onChange={(e) => setBasic({ ...basic, web_version: e.target.value })} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">Hospital Site Title</label>
              <input className="form--control" value={String(basic.hospital_site_title || "")} onChange={(e) => setBasic({ ...basic, hospital_site_title: e.target.value })} />
            </div>
          </div>

          <div className="mb-4">
            <h6 className="mb-2">Activation Settings (User &amp; Site)</h6>
            <div className="row g-3 mb-4">
              {userActivationKeys.map(([key, label]) => (
                <div key={key} className="col-md-4 col-lg-3">
                  <div className="border rounded p-2">
                    <label className="small fw-bold d-block mb-1">{label}</label>
                    <SlidingSwitch
                      checked={Boolean(basic[key])}
                      activeLabel="Activated"
                      inactiveLabel="Deactivated"
                      fullWidth
                      disabled={togglingKey === key}
                      onChange={() => toggleActivation(key, `User ${label}`)}
                    />
                  </div>
                </div>
              ))}
            </div>

            <h6 className="mb-2">Activation Settings (Hospital)</h6>
            <div className="row g-3">
              {hospitalActivationKeys.map(([key, label]) => (
                <div key={key} className="col-md-4 col-lg-3">
                  <div className="border rounded p-2">
                    <label className="small fw-bold d-block mb-1">{label}</label>
                    <SlidingSwitch
                      checked={Boolean(basic[key])}
                      activeLabel="Activated"
                      inactiveLabel="Deactivated"
                      fullWidth
                      disabled={togglingKey === key}
                      onChange={() => toggleActivation(key, `Hospital ${label}`)}
                    />
                  </div>
                </div>
              ))}
            </div>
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
                <div className="p-3 border rounded h-100">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <label className="small fw-bold mb-0">{label}</label>
                    <img
                      src={resolvePreview(name)}
                      alt={label}
                      style={{ height: "32px", maxWidth: "120px", objectFit: "contain", background: name.includes("dark") ? "#222" : "#f4f6f9", padding: "3px 6px", borderRadius: "4px" }}
                    />
                  </div>
                  <input type="file" name={name} accept="image/*" className="form--control" style={{ height: "auto" }} />
                </div>
              </div>
            ))}
            <div className="col-12 mt-3">
              <button type="submit" className="btn--base w-100" disabled={saving}>
                {saving ? "Uploading..." : "Upload & Update Image Assets"}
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
            <textarea className="form--control" rows={4} value={seo.desc} onChange={(e) => setSeo({ ...seo, desc: e.target.value })} />
          </div>
          <div className="mb-3">
            <label className="small fw-bold">Meta Tags (comma separated)</label>
            <input className="form--control" value={seo.tags} onChange={(e) => setSeo({ ...seo, tags: e.target.value })} />
          </div>
          <button type="submit" className="btn--base w-100" disabled={saving}>
            {saving ? "Saving..." : "Update SEO"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function AdminWebSettingsPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading web settings...</div>}>
      <AdminWebSettingsInner />
    </Suspense>
  );
}

"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import { DEFAULT_LOGOS } from "@/lib/settings-shared";
import { AVAILABLE_LOCALES, type LocaleCode } from "@/lib/i18n-shared";
import {
  PHP_DATE_FORMATS,
  PHP_TIME_FORMATS,
  PHP_TIMEZONES,
  formatWithPhpDate,
  formatWithPhpTime,
} from "@/lib/date-format";
import { useApp } from "@/components/providers/AppProvider";

interface TabProps {
  values: Record<string, string>;
  setVal: (k: string, v: string) => void;
  setMultiple: (patch: Record<string, string>) => void;
  onSavePairs: (pairs: Record<string, string>, message?: string) => Promise<void>;
  saving: boolean;
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="form-control d-flex align-items-center justify-content-between py-2 px-3">
      <div>
        <label htmlFor={id} className="fw-semibold mb-0 d-block small">
          {label}
        </label>
        {description && <small className="text-muted">{description}</small>}
      </div>
      <div className="form-check form-switch m-0">
        <input
          id={id}
          type="checkbox"
          className="form-check-input"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
      </div>
    </div>
  );
}

export function GeneralTab({ values, setVal, setMultiple, onSavePairs, saving }: TabProps) {
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  const handleUploadBranding = async (key: string, file: File | null) => {
    if (!file) return;
    setUploadingKey(key);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "branding");
      const res = await fetch("/api/backend/upload", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const d = await res.json();
      if (d.status && d.url) {
        setVal(key, d.url);
        toast.success("Branding asset uploaded. Click Save Changes to persist.");
      } else {
        toast.error(d.message || "Upload failed.");
      }
    } catch {
      toast.error("Failed to upload image.");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleClearCache = async () => {
    setClearingCache(true);
    try {
      const res = await fetch("/api/backend/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_cache" }),
      });
      const d = await res.json();
      if (d.status) toast.success(d.message || "Cache cleared.");
      else toast.error(d.message || "Failed to clear cache.");
    } finally {
      setClearingCache(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSavePairs(
      {
        app_name: values.app_name || "",
        doctor_app_name: values.doctor_app_name || "",
        user_app_name: values.user_app_name || "",
        short_description: values.short_description || "",
        helpline_number: values.helpline_number || "",
        inquriy_email: values.inquriy_email || "",
        copyright: values.copyright || "",
        bussiness_address_line_1: values.bussiness_address_line_1 || "",
        bussiness_address_line_2: values.bussiness_address_line_2 || "",
        bussiness_country: values.bussiness_country || "",
        bussiness_state: values.bussiness_state || "",
        bussiness_city: values.bussiness_city || "",
        bussiness_postal_code: values.bussiness_postal_code || "",
        bussiness_latitude: values.bussiness_latitude || "",
        bussiness_longitude: values.bussiness_longitude || "",
        logo: values.logo || DEFAULT_LOGOS.logo,
        mini_logo: values.mini_logo || DEFAULT_LOGOS.mini_logo,
        dark_logo: values.dark_logo || DEFAULT_LOGOS.dark_logo,
        dark_mini_logo: values.dark_mini_logo || DEFAULT_LOGOS.dark_mini_logo,
        favicon: values.favicon || DEFAULT_LOGOS.favicon,
      },
      "General & branding settings saved!"
    );
  };

  const brandingSlots: Array<{ key: keyof typeof DEFAULT_LOGOS; label: string; darkBg?: boolean }> = [
    { key: "logo", label: "Primary Logo" },
    { key: "mini_logo", label: "Mini Logo" },
    { key: "dark_logo", label: "Dark Logo", darkBg: true },
    { key: "dark_mini_logo", label: "Dark Mini Logo", darkBg: true },
    { key: "favicon", label: "Favicon" },
  ];

  return (
    <form onSubmit={handleSubmit} className="d-flex flex-column gap-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-2 border-bottom">
        <div>
          <h6 className="fw-bold mb-1">Business Settings</h6>
          <small className="text-muted">Manage portal names, contact details, business address &amp; logos.</small>
        </div>
        <button
          type="button"
          onClick={handleClearCache}
          disabled={clearingCache}
          className="btn btn-sm btn-primary-subtle"
        >
          <i className="ph ph-broom me-1" />
          {clearingCache ? "Clearing..." : "Clear Cache"}
        </button>
      </div>

      {/* App Identity */}
      <div className="row g-3">
        <div className="col-md-4">
          <label className="form-label small fw-semibold">
            Application Name <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            className="form-control"
            required
            value={values.app_name || ""}
            onChange={(e) => setVal("app_name", e.target.value)}
          />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Doctor App Name</label>
          <input
            type="text"
            className="form-control"
            placeholder="MedicsOnline Doctor"
            value={values.doctor_app_name || ""}
            onChange={(e) => setVal("doctor_app_name", e.target.value)}
          />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">User / Patient App Name</label>
          <input
            type="text"
            className="form-control"
            placeholder="MedicsOnline Patient"
            value={values.user_app_name || ""}
            onChange={(e) => setVal("user_app_name", e.target.value)}
          />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">
            Helpline Number <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            className="form-control"
            required
            value={values.helpline_number || ""}
            onChange={(e) => setVal("helpline_number", e.target.value)}
          />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">
            Inquiry Email <span className="text-danger">*</span>
          </label>
          <input
            type="email"
            className="form-control"
            required
            value={values.inquriy_email || ""}
            onChange={(e) => setVal("inquriy_email", e.target.value)}
          />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Copyright Text</label>
          <input
            type="text"
            className="form-control"
            value={values.copyright || ""}
            onChange={(e) => setVal("copyright", e.target.value)}
          />
        </div>
        <div className="col-12">
          <label className="form-label small fw-semibold">
            Site / Short Description <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            className="form-control"
            required
            value={values.short_description || ""}
            onChange={(e) => setVal("short_description", e.target.value)}
          />
        </div>
      </div>

      {/* Business Address Section (PHP GeneralPage.vue parity) */}
      <div className="border-top pt-3">
        <h6 className="fw-semibold mb-3">
          <i className="ph ph-buildings me-1 text-primary" /> Business Address
        </h6>
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Address Line 1</label>
            <input
              type="text"
              className="form-control"
              placeholder="Victoria Island / Ikeja Medical Hub"
              value={values.bussiness_address_line_1 || ""}
              onChange={(e) => setVal("bussiness_address_line_1", e.target.value)}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Address Line 2</label>
            <input
              type="text"
              className="form-control"
              placeholder="Suite / Floor / Wing"
              value={values.bussiness_address_line_2 || ""}
              onChange={(e) => setVal("bussiness_address_line_2", e.target.value)}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Country</label>
            <input
              type="text"
              className="form-control"
              placeholder="Nigeria"
              value={values.bussiness_country || ""}
              onChange={(e) => setVal("bussiness_country", e.target.value)}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">State</label>
            <input
              type="text"
              className="form-control"
              placeholder="Lagos"
              value={values.bussiness_state || ""}
              onChange={(e) => setVal("bussiness_state", e.target.value)}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">City</label>
            <input
              type="text"
              className="form-control"
              placeholder="Ikeja"
              value={values.bussiness_city || ""}
              onChange={(e) => setVal("bussiness_city", e.target.value)}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label small fw-semibold">Postal Code</label>
            <input
              type="text"
              className="form-control"
              placeholder="100271"
              value={values.bussiness_postal_code || ""}
              onChange={(e) => setVal("bussiness_postal_code", e.target.value)}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Latitude</label>
            <input
              type="text"
              className="form-control"
              placeholder="6.5244"
              value={values.bussiness_latitude || ""}
              onChange={(e) => setVal("bussiness_latitude", e.target.value)}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Longitude</label>
            <input
              type="text"
              className="form-control"
              placeholder="3.3792"
              value={values.bussiness_longitude || ""}
              onChange={(e) => setVal("bussiness_longitude", e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* 5 Branding Logo & Favicon Upload Cards (PHP GeneralPage.vue parity) */}
      <div className="border-top pt-3">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h6 className="fw-semibold mb-0">
            <i className="ph ph-image me-1 text-primary" /> Branding &amp; Logos
          </h6>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => setMultiple({ ...DEFAULT_LOGOS })}
          >
            Reset All Logos to Default
          </button>
        </div>
        <div className="row g-3">
          {brandingSlots.map((slot) => {
            const imgSrc = values[slot.key] || DEFAULT_LOGOS[slot.key];
            return (
              <div className="col-sm-6 col-md-4" key={slot.key}>
                <div className="border rounded-3 p-3 h-100 d-flex flex-column justify-content-between gap-2 bg-body-tertiary">
                  <div className="small fw-semibold">{slot.label}</div>
                  <div
                    className={`rounded-2 border d-flex align-items-center justify-content-center p-2 ${
                      slot.darkBg ? "bg-dark" : "bg-white"
                    }`}
                    style={{ height: 84 }}
                  >
                    <img
                      src={imgSrc}
                      alt={slot.label}
                      style={{ maxHeight: 58, maxWidth: "100%", objectFit: "contain" }}
                    />
                  </div>
                  <div className="d-flex gap-2">
                    <label className="btn btn-sm btn-primary flex-fill mb-0 cursor-pointer text-center">
                      <i className="ph ph-upload-simple me-1" />
                      {uploadingKey === slot.key ? "Uploading..." : "Upload"}
                      <input
                        type="file"
                        accept="image/*"
                        className="d-none"
                        disabled={uploadingKey === slot.key}
                        onChange={(e) => handleUploadBranding(slot.key, e.target.files?.[0] || null)}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => setVal(slot.key, DEFAULT_LOGOS[slot.key])}
                      title="Remove / Reset"
                    >
                      <i className="ph ph-trash" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </form>
  );
}

export function ModuleSettingTab({ values, setVal, onSavePairs, saving }: TabProps) {
  const switches = [
    { key: "is_multi_vendor", label: "Clinic Admin (Multi-Vendor)", desc: "Enable multi-vendor hospital admin accounts and dashboards." },
    { key: "is_blog", label: "Enable Health Blogs", desc: "Show blog articles module in backend & public website." },
    { key: "is_encounter_problem", label: "Encounter Problem", desc: "Allow recording medical problems during patient encounters." },
    { key: "is_encounter_observation", label: "Encounter Observation", desc: "Allow recording clinical observations during encounters." },
    { key: "is_encounter_note", label: "Encounter Note", desc: "Allow doctor clinical notes inside patient encounters." },
    { key: "is_encounter_prescription", label: "Encounter Prescription", desc: "Allow issuing e-prescriptions and pharmacy billing." },
    { key: "view_patient_soap", label: "Patient SOAP Notes", desc: "Enable Subjective, Objective, Assessment, Plan workspace." },
    { key: "is_body_chart", label: "Anatomical Body Chart", desc: "Enable body chart annotations inside patient encounters." },
    { key: "is_telemed_setting", label: "Telemedicine Setting", desc: "Enable Zoom & Google Meet video consultations globally." },
  ];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const pairs: Record<string, string> = {};
        for (const s of switches) pairs[s.key] = (values[s.key] ?? "1") === "1" ? "1" : "0";
        onSavePairs(pairs, "Module settings saved!");
      }}
      className="d-flex flex-column gap-3"
    >
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">Module Settings</h6>
        <small className="text-muted">Enable or disable core system modules and clinical encounter tabs.</small>
      </div>
      <div className="d-flex flex-column gap-2">
        {switches.map((sw) => (
          <SwitchRow
            key={sw.key}
            id={`mod_${sw.key}`}
            label={sw.label}
            description={sw.desc}
            checked={(values[sw.key] ?? "1") === "1"}
            onChange={(chk) => setVal(sw.key, chk ? "1" : "0")}
          />
        ))}
      </div>
      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Module Settings"}
        </button>
      </div>
    </form>
  );
}

export function MiscSettingTab({ values, setVal, onSavePairs, saving }: TabProps) {
  const { locale } = useApp();
  const nowPreview = new Date();
  const activeTz = values.default_time_zone || "Africa/Lagos";

  const handleMiscSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextLang = values.default_language || "en";
    await onSavePairs(
      {
        google_analytics: values.google_analytics || "",
        default_language: nextLang,
        default_time_zone: values.default_time_zone || "Africa/Lagos",
        date_formate: values.date_formate || "Y-m-d",
        time_formate: values.time_formate || "g:i A",
        data_table_limit: values.data_table_limit || "10",
        is_dummy_credentials: (values.is_dummy_credentials ?? "0") === "1" ? "1" : "0",
      },
      "Misc settings saved!"
    );
    if (nextLang !== locale && typeof window !== "undefined") {
      window.location.reload();
    }
  };

  return (
    <form
      onSubmit={handleMiscSubmit}
      className="d-flex flex-column gap-4"
    >
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">Misc Settings</h6>
        <small className="text-muted">Configure Google Analytics ID, default locale/timezone, date/time formats &amp; DataTable page size.</small>
      </div>
      <div className="row g-3">
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Google Analytics ID</label>
          <input
            type="text"
            className="form-control"
            placeholder="G-XXXXXXXXXX"
            value={values.google_analytics || ""}
            onChange={(e) => setVal("google_analytics", e.target.value)}
          />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Default Language</label>
          <select
            className="form-select"
            value={values.default_language || "en"}
            onChange={(e) => setVal("default_language", e.target.value)}
          >
            {(Object.keys(AVAILABLE_LOCALES) as LocaleCode[]).map((code) => (
              <option key={code} value={code}>
                {AVAILABLE_LOCALES[code].title}
              </option>
            ))}
          </select>
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Time Zone</label>
          <select
            className="form-select"
            value={activeTz}
            onChange={(e) => setVal("default_time_zone", e.target.value)}
          >
            {PHP_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>{tz}</option>
            ))}
          </select>
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">DataTable Limit (Rows / Page)</label>
          <select
            className="form-select"
            value={values.data_table_limit || "10"}
            onChange={(e) => setVal("data_table_limit", e.target.value)}
          >
            <option value="5">5</option>
            <option value="10">10</option>
            <option value="15">15</option>
            <option value="20">20</option>
            <option value="25">25</option>
            <option value="50">50</option>
            <option value="100">100</option>
            <option value="-1">All</option>
          </select>
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Date Format</label>
          <select
            className="form-select"
            value={values.date_formate || "Y-m-d"}
            onChange={(e) => setVal("date_formate", e.target.value)}
          >
            {PHP_DATE_FORMATS.map((fmt) => (
              <option key={fmt.value} value={fmt.value}>
                {fmt.value} ({formatWithPhpDate(nowPreview, fmt.value, activeTz)})
              </option>
            ))}
          </select>
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Time Format</label>
          <select
            className="form-select"
            value={values.time_formate || "g:i A"}
            onChange={(e) => setVal("time_formate", e.target.value)}
          >
            {PHP_TIME_FORMATS.map((fmt) => (
              <option key={fmt.value} value={fmt.value}>
                {fmt.description} ({formatWithPhpTime(nowPreview, fmt.value, activeTz)})
              </option>
            ))}
          </select>
        </div>
      </div>

      <SwitchRow
        id="misc_dummy_creds"
        label="Show Demo Login Quick Fill Buttons"
        description="Display quick-fill role login buttons on login screen for demo testing."
        checked={(values.is_dummy_credentials ?? "0") === "1"}
        onChange={(c) => setVal("is_dummy_credentials", c ? "1" : "0")}
      />

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Misc Settings"}
        </button>
      </div>
    </form>
  );
}

export function QuickBookingTab({ values, setVal, onSavePairs, saving }: TabProps) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";
  const quickUrl = `${origin}/quick-booking`;
  const iframeSnippet = `<iframe src="${quickUrl}" width="100%" height="720" frameborder="0" style="border-radius:12px;"></iframe>`;
  const enabled = (values.is_quick_booking ?? "1") === "1";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSavePairs(
          { is_quick_booking: enabled ? "1" : "0" },
          "Quick booking settings saved!"
        );
      }}
      className="d-flex flex-column gap-4"
    >
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">Quick Booking</h6>
        <small className="text-muted">Configure public standalone booking wizard &amp; embeddable iframe URL.</small>
      </div>

      <SwitchRow
        id="quick_booking_toggle"
        label="Enable Quick Booking"
        description="Allow visitors to book clinic appointments directly via the Quick Booking widget."
        checked={enabled}
        onChange={(c) => setVal("is_quick_booking", c ? "1" : "0")}
      />

      {enabled && (
        <div className="border rounded-3 p-3 bg-body-tertiary d-flex flex-column gap-3">
          <div>
            <label className="form-label small fw-semibold mb-1">Clinic Booking Public URL</label>
            <div className="input-group">
              <input type="text" className="form-control font-monospace small" readOnly value={quickUrl} />
              <button
                type="button"
                className="btn btn-outline-primary"
                onClick={() => {
                  navigator.clipboard?.writeText(quickUrl);
                  toast.success("Copied quick booking URL!");
                }}
              >
                <i className="ph ph-copy me-1" /> Copy
              </button>
              <a href="/quick-booking" target="_blank" rel="noreferrer" className="btn btn-primary">
                Preview
              </a>
            </div>
          </div>

          <div>
            <label className="form-label small fw-semibold mb-1">Iframe Embed Code</label>
            <div className="input-group">
              <input type="text" className="form-control font-monospace small" readOnly value={iframeSnippet} />
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => {
                  navigator.clipboard?.writeText(iframeSnippet);
                  toast.success("Copied embed iframe code!");
                }}
              >
                <i className="ph ph-code me-1" /> Copy Code
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Quick Booking"}
        </button>
      </div>
    </form>
  );
}

export function InvoiceTab({ values, setVal, onSavePairs, saving }: TabProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSavePairs(
          {
            inv_prefix: values.inv_prefix || "INV-",
            order_code_start: values.order_code_start || "1",
            spacial_note: values.spacial_note || "",
          },
          "Invoice settings saved!"
        );
      }}
      className="d-flex flex-column gap-3"
    >
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">Invoice Settings</h6>
        <small className="text-muted">Configure billing invoice prefixes, numbering start, and PDF footer notes.</small>
      </div>
      <div className="row g-3">
        <div className="col-md-6">
          <label className="form-label small fw-semibold">
            Invoice Prefix <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            className="form-control"
            required
            placeholder="#INV-"
            value={values.inv_prefix || ""}
            onChange={(e) => setVal("inv_prefix", e.target.value)}
          />
        </div>
        <div className="col-md-6">
          <label className="form-label small fw-semibold">
            Invoice / Order Starts From <span className="text-danger">*</span>
          </label>
          <input
            type="number"
            min={1}
            className="form-control"
            required
            value={values.order_code_start || "1"}
            onChange={(e) => setVal("order_code_start", e.target.value)}
          />
        </div>
        <div className="col-12">
          <label className="form-label small fw-semibold">Special Note</label>
          <textarea
            rows={3}
            className="form-control"
            placeholder="Thank you for choosing MedicsOnline. Please retain this receipt for medical reference."
            value={values.spacial_note || ""}
            onChange={(e) => setVal("spacial_note", e.target.value)}
          />
        </div>
      </div>
      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Invoice Settings"}
        </button>
      </div>
    </form>
  );
}

export function CustomCodeTab({ values, setVal, onSavePairs, saving }: TabProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSavePairs(
          {
            custom_css_block: values.custom_css_block || "",
            custom_js_block: values.custom_js_block || "",
          },
          "Custom CSS & JS saved!"
        );
      }}
      className="d-flex flex-column gap-3"
    >
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">Custom Code</h6>
        <small className="text-muted">Inject additional CSS styles or tracking scripts globally.</small>
      </div>
      <div>
        <label className="form-label small fw-semibold">Custom CSS Block</label>
        <textarea
          rows={6}
          className="form-control font-monospace small"
          placeholder="/* Custom CSS rules applied globally */"
          value={values.custom_css_block || ""}
          onChange={(e) => setVal("custom_css_block", e.target.value)}
        />
      </div>
      <div>
        <label className="form-label small fw-semibold">Custom JS Block</label>
        <textarea
          rows={5}
          className="form-control font-monospace small"
          placeholder="// Optional analytics / custom JS"
          value={values.custom_js_block || ""}
          onChange={(e) => setVal("custom_js_block", e.target.value)}
        />
      </div>
      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Custom Code"}
        </button>
      </div>
    </form>
  );
}

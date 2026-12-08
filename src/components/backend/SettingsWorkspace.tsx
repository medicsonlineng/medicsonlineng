"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { CommissionsWorkspace } from "@/components/backend/CommissionsWorkspace";

export const SETTINGS_TABS = [
  { key: "general", label: "General", icon: "ph-gear-six" },
  { key: "module-setting", label: "Module Settings", icon: "ph-squares-four" },
  { key: "misc-setting", label: "Misc Settings", icon: "ph-sliders" },
  { key: "quick-booking", label: "Quick Booking", icon: "ph-lightning" },
  { key: "invoice-setting", label: "Invoice Settings", icon: "ph-invoice" },
  { key: "custom-code", label: "Custom Code", icon: "ph-code" },
  { key: "app-configuration", label: "App Config", icon: "ph-device-mobile" },
  { key: "customization", label: "Customization", icon: "ph-palette" },
  { key: "mail-setting", label: "Mail (SMTP)", icon: "ph-envelope" },
  { key: "notification-setting", label: "Notifications", icon: "ph-bell" },
  { key: "integration", label: "Integrations", icon: "ph-plugs-connected" },
  { key: "custom-fields", label: "Custom Fields", icon: "ph-textbox" },
  { key: "currency-settings", label: "Currency", icon: "ph-currency-dollar" },
  { key: "commission", label: "Commissions", icon: "ph-percent" },
  { key: "payment-method", label: "Payment Methods", icon: "ph-credit-card" },
  { key: "language-settings", label: "Language", icon: "ph-translate" },
  { key: "telemed-service", label: "Telemed Service", icon: "ph-video-camera" },
  { key: "holiday", label: "Clinic Holidays", icon: "ph-calendar-x" },
  { key: "doctor-holiday", label: "Doctor Holidays", icon: "ph-user-minus" },
  { key: "bodychart-setting", label: "Body Chart", icon: "ph-person-arms-spread" },
  { key: "cancellation-charge", label: "Cancellation Fee", icon: "ph-prohibit" },
  { key: "customform", label: "Custom Forms", icon: "ph-table" },
] as const;

const PAYMENT_GATEWAYS = [
  { key: "cash", label: "Cash / Pay at Clinic", fields: [] },
  { key: "wallet", label: "Patient Wallet", fields: [] },
  { key: "str_payment_method", label: "Stripe", fields: ["stripe_publickey", "stripe_secretkey"] },
  { key: "razor_payment_method", label: "Razorpay", fields: ["razorpay_publickey", "razorpay_secretkey"] },
  { key: "paystack_payment_method", label: "Paystack", fields: ["paystack_publickey", "paystack_secretkey"] },
  { key: "paypal_payment_method", label: "PayPal", fields: ["paypal_clientid", "paypal_secretkey"] },
  { key: "flutterwave_payment_method", label: "Flutterwave", fields: ["flutterwave_publickey", "flutterwave_secretkey"] },
  { key: "airtel_payment_method", label: "Airtel Money", fields: ["airtel_clientid", "airtel_secretkey"] },
  { key: "phonepay_payment_method", label: "PhonePe", fields: ["phonepay_app_id", "phonepay_merchant_id", "phonepay_salt_key"] },
  { key: "midtrans_payment_method", label: "Midtrans", fields: ["midtrans_clientid", "midtrans_server_key"] },
  { key: "cinet_payment_method", label: "CinetPay", fields: ["cinet_siteid", "cinet_apikey", "cinet_secretkey"] },
  { key: "sadad_payment_method", label: "Sadad", fields: ["sadad_id", "sadad_key", "sadad_domain"] },
];

export function SettingsWorkspace({ section = "general" }: { section?: string }) {
  const { refreshAuth } = useApp();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [holidays, setHolidays] = useState<Array<Record<string, unknown>>>([]);
  const [doctorHolidays, setDoctorHolidays] = useState<Array<Record<string, unknown>>>([]);
  const [clinics, setClinics] = useState<Array<{ id: number; name: string }>>([]);
  const [doctors, setDoctors] = useState<Array<{ id: number; name: string }>>([]);
  const [languages, setLanguages] = useState<Array<Record<string, unknown>>>([]);
  const [bodychart, setBodychart] = useState({ full_name: 1, image_handling: "auto", default_width: 760, default_height: 480 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Sub-forms
  const [testEmail, setTestEmail] = useState("");
  const [newHoliday, setNewHoliday] = useState({ clinic_id: "1", date: "", start_time: "00:00", end_time: "23:59" });
  const [newDocHoliday, setNewDocHoliday] = useState({ doctor_id: "", date: "", start_time: "00:00", end_time: "23:59" });
  const [newLang, setNewLang] = useState({ language: "en", file: "messages", key: "", value: "" });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/settings");
      const d = await res.json();
      if (d.status) {
        setSettings(d.settings || {});
        setHolidays(d.holidays || []);
        setDoctorHolidays(d.doctorHolidays || []);
        setClinics(d.clinics || []);
        setDoctors(d.doctors || []);
        setLanguages(d.languages || []);
        if (d.bodychart) {
          setBodychart({
            full_name: Number(d.bodychart.full_name ?? 1),
            image_handling: String(d.bodychart.image_handling || "auto"),
            default_width: Number(d.bodychart.default_width || 760),
            default_height: Number(d.bodychart.default_height || 480),
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const setVal = (k: string, v: string) => setSettings((prev) => ({ ...prev, [k]: v }));

  const saveKeys = async (keys: string[]) => {
    setSaving(true);
    try {
      const subset: Record<string, string> = {};
      for (const k of keys) subset[k] = settings[k] ?? "";
      const res = await fetch("/api/backend/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_settings", settings: subset }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message);
        await refreshAuth();
      } else {
        toast.error(d.message || "Failed to save.");
      }
    } finally {
      setSaving(false);
    }
  };

  const callAction = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/backend/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      if (payload.action !== "verify_email") {
        await loadAll();
      }
    } else {
      toast.error(d.message || "Failed");
    }
  };

  const toggleField = (key: string, label: string, desc?: string) => (
    <div className="col-md-6" key={key}>
      <div className="border rounded p-3 d-flex justify-content-between align-items-center h-100">
        <div>
          <div className="fw-semibold small">{label}</div>
          {desc && <div className="text-muted" style={{ fontSize: 11 }}>{desc}</div>}
        </div>
        <div className="form-check form-switch m-0">
          <input
            type="checkbox"
            className="form-check-input"
            checked={settings[key] === "1"}
            onChange={(e) => setVal(key, e.target.checked ? "1" : "0")}
          />
        </div>
      </div>
    </div>
  );

  const textField = (key: string, label: string, col = "col-md-6", type = "text", placeholder = "") => (
    <div className={col} key={key}>
      <label className="form-label small fw-semibold">{label}</label>
      <input
        type={type}
        className="form-control form-control-sm"
        placeholder={placeholder}
        value={settings[key] || ""}
        onChange={(e) => setVal(key, e.target.value)}
      />
    </div>
  );

  const appOrigin = typeof window !== "undefined" ? window.location.origin : "https://medicsonline.ng";
  const quickBookingIframe = `<iframe src="${appOrigin}/quick-booking" width="100%" height="760" frameborder="0" style="border-radius:12px;"></iframe>`;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">System Settings</h4>
          <p className="text-muted small mb-0">Complete MedicsOnline configuration across all 22 modules</p>
        </div>
        <button
          type="button"
          onClick={() => callAction({ action: "clear_cache" })}
          className="btn btn-sm btn-primary-subtle"
        >
          <i className="ph ph-broom me-1" /> Clear Cache
        </button>
      </div>

      <div className="row g-4">
        {/* Left 22-Tab Sidebar */}
        <div className="col-lg-3">
          <div className="card border-0 shadow-sm">
            <div className="list-group list-group-flush">
              {SETTINGS_TABS.map((t) => (
                <Link
                  key={t.key}
                  href={t.key === "general" ? "/app/settings" : `/app/settings/${t.key}`}
                  className={`list-group-item list-group-item-action d-flex align-items-center gap-2 small ${
                    section === t.key ? "active" : ""
                  }`}
                >
                  <i className={`ph ${t.icon} fs-6`} />
                  <span>{t.label}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Right Settings Content */}
        <div className="col-lg-9">
          {loading ? (
            <div className="card border-0 shadow-sm p-5 text-center">
              <div className="spinner-border text-primary mx-auto" />
            </div>
          ) : section === "currency-settings" ? (
            <KiviCrudModule
              resource="currencies"
              title="Currencies"
              subtitle="Manage multi-currency formatting & primary billing currency (NGN prioritized, USD, EUR, GBP)"
              columns={[
                { key: "id", label: "ID" },
                { key: "currency_name", label: "Currency" },
                { key: "currency_symbol", label: "Symbol" },
                { key: "currency_code", label: "Code", type: "badge" },
                { key: "is_primary", label: "Primary", render: (r) => (Number(r.is_primary) === 1 ? <span className="badge bg-success">Primary</span> : "-") },
              ]}
              fields={[
                { name: "currency_name", label: "Currency Name", required: true, col: "col-md-6" },
                { name: "currency_code", label: "ISO Code (e.g. NGN, USD)", required: true, col: "col-md-3" },
                { name: "currency_symbol", label: "Symbol (e.g. ₦, $)", required: true, col: "col-md-3" },
                {
                  name: "currency_position",
                  label: "Position",
                  type: "select",
                  defaultValue: "left",
                  col: "col-md-6",
                  options: [
                    { value: "left", label: "Left (₦100)" },
                    { value: "right", label: "Right (100₦)" },
                    { value: "left_with_space", label: "Left with Space (₦ 100)" },
                  ],
                },
                { name: "no_of_decimal", label: "Decimals", type: "number", defaultValue: 2, col: "col-md-6" },
                { name: "is_primary", label: "Set as Primary Currency", type: "checkbox", defaultValue: 0 },
              ]}
            />
          ) : section === "commission" ? (
            <CommissionsWorkspace />
          ) : section === "custom-fields" ? (
            <KiviCrudModule
              resource="customfields"
              title="Custom Fields"
              subtitle="Attach custom attributes to patients, clinics, doctors or appointments"
              columns={[
                { key: "id", label: "ID" },
                { key: "label", label: "Label" },
                { key: "name", label: "Field Key" },
                { key: "type", label: "Input Type", type: "badge" },
                { key: "required", label: "Required", render: (r) => (Number(r.required) === 1 ? "Yes" : "No") },
              ]}
              fields={[
                { name: "label", label: "Label", required: true, col: "col-md-6" },
                { name: "name", label: "Key Name", required: true, col: "col-md-6" },
                {
                  name: "type",
                  label: "Input Type",
                  type: "select",
                  defaultValue: "text",
                  col: "col-md-6",
                  options: [
                    { value: "text", label: "Text" },
                    { value: "number", label: "Number" },
                    { value: "date", label: "Date" },
                    { value: "textarea", label: "Textarea" },
                    { value: "select", label: "Select" },
                  ],
                },
                { name: "required", label: "Required", type: "checkbox", defaultValue: 0, col: "col-md-6" },
              ]}
            />
          ) : section === "customform" ? (
            <KiviCrudModule
              resource="customforms"
              title="Custom Forms Builder"
              subtitle="Build dynamic clinical intake & encounter forms rendered inside Encounter Dashboard"
              columns={[
                { key: "id", label: "ID" },
                { key: "title", label: "Form Title" },
                { key: "module_type", label: "Module", type: "badge" },
                { key: "status", label: "Active", type: "status" },
              ]}
              fields={[
                { name: "title", label: "Form Title", required: true, col: "col-md-6" },
                {
                  name: "module_type",
                  label: "Module",
                  type: "select",
                  defaultValue: "encounter_module",
                  col: "col-md-6",
                  options: [
                    { value: "encounter_module", label: "Encounter Module" },
                    { value: "appointment_module", label: "Appointment Module" },
                  ],
                },
                {
                  name: "fields",
                  label: "Fields JSON Array",
                  type: "textarea",
                  defaultValue: '[{"label":"Blood Pressure","name":"bp","type":"text"},{"label":"Allergies","name":"allergies","type":"text"}]',
                },
                { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
              ]}
            />
          ) : (
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-transparent fw-bold py-3">
                {SETTINGS_TABS.find((t) => t.key === section)?.label || "General Settings"}
              </div>
              <div className="card-body">
                {/* 1. GENERAL */}
                {section === "general" && (
                  <div className="row g-3">
                    {textField("app_name", "Application Name")}
                    {textField("footer_text", "Footer Text")}
                    {textField("helpline_number", "Helpline Number")}
                    {textField("inquriy_email", "Inquiry Email", "col-md-6", "email")}
                    {textField("copyright_text", "Copyright Text")}
                    {textField("site_description", "Site Short Description")}
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          saveKeys([
                            "app_name",
                            "footer_text",
                            "helpline_number",
                            "inquriy_email",
                            "copyright_text",
                            "site_description",
                          ])
                        }
                        className="btn btn-primary px-4"
                      >
                        {saving ? "Saving..." : "Save General Settings"}
                      </button>
                    </div>
                  </div>
                )}

                {/* 2. MODULE SETTINGS */}
                {section === "module-setting" && (
                  <div className="row g-3">
                    {toggleField("is_multi_vendor", "Multi-Vendor Clinic Mode", "Allow independent Clinic Admins / Vendors")}
                    {toggleField("encounter", "Clinical Encounters Module", "SOAP, prescriptions, body charts & billing")}
                    {toggleField("blog", "Health Blogs Module", "Show blogs in public frontend & admin")}
                    {toggleField("view_patient_soap", "SOAP Clinical Documentation", "Enable Subjective/Objective/Assessment/Plan")}
                    {toggleField("is_body_chart", "Body Chart Studio", "Enable interactive HTML5 anatomical canvas")}
                    {toggleField("is_telemed_setting", "Telemed Video Consultations", "Zoom & Google Meet consultation links")}
                    {toggleField("is_quick_booking", "Quick Booking Widget", "Enable embeddable /quick-booking flow")}
                    {toggleField("is_custom_form", "Custom Forms Engine", "Enable custom clinical forms")}
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          saveKeys([
                            "is_multi_vendor",
                            "encounter",
                            "blog",
                            "view_patient_soap",
                            "is_body_chart",
                            "is_telemed_setting",
                            "is_quick_booking",
                            "is_custom_form",
                          ])
                        }
                        className="btn btn-primary px-4"
                      >
                        Save Module Settings
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. MISC SETTINGS */}
                {section === "misc-setting" && (
                  <div className="row g-3">
                    {textField("google_analytics", "Google Analytics Measurement ID")}
                    {textField("default_language", "Default Language (en/ar/de/el/es/fr)")}
                    {textField("default_time_zone", "Default Timezone", "col-md-6", "text", "Africa/Lagos")}
                    {textField("date_formate", "Date Format", "col-md-4", "text", "Y-m-d")}
                    {textField("time_formate", "Time Format", "col-md-4", "text", "g:i A")}
                    {textField("default_time_slot", "Default Slot Duration (min)", "col-md-4", "number")}
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          saveKeys([
                            "google_analytics",
                            "default_language",
                            "default_time_zone",
                            "date_formate",
                            "time_formate",
                            "default_time_slot",
                          ])
                        }
                        className="btn btn-primary px-4"
                      >
                        Save Misc Settings
                      </button>
                    </div>
                  </div>
                )}

                {/* 4. QUICK BOOKING */}
                {section === "quick-booking" && (
                  <div className="row g-3">
                    {toggleField("is_quick_booking", "Enable Quick Booking Widget", "Public 6-step embeddable widget at /quick-booking")}
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Embeddable Iframe Code</label>
                      <textarea className="form-control font-monospace small" rows={3} readOnly value={quickBookingIframe} />
                      <div className="d-flex gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(quickBookingIframe);
                            toast.success("Iframe snippet copied!");
                          }}
                          className="btn btn-sm btn-outline-primary"
                        >
                          <i className="ph ph-copy me-1" /> Copy Embed Code
                        </button>
                        <Link href="/quick-booking" target="_blank" className="btn btn-sm btn-outline-secondary">
                          <i className="ph ph-arrow-square-out me-1" /> Preview Quick Booking
                        </Link>
                      </div>
                    </div>
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button type="button" onClick={() => saveKeys(["is_quick_booking"])} className="btn btn-primary px-4">
                        Save Quick Booking
                      </button>
                    </div>
                  </div>
                )}

                {/* 5. INVOICE SETTINGS */}
                {section === "invoice-setting" && (
                  <div className="row g-3">
                    {textField("inv_prefix", "Invoice Prefix", "col-md-6", "text", "#MO-")}
                    {textField("order_code_start", "Starting Sequence Number", "col-md-6", "number")}
                    {textField("spacial_note", "Invoice Special Note", "col-12")}
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        onClick={() => saveKeys(["inv_prefix", "order_code_start", "spacial_note"])}
                        className="btn btn-primary px-4"
                      >
                        Save Invoice Settings
                      </button>
                    </div>
                  </div>
                )}

                {/* 6. CUSTOM CODE */}
                {section === "custom-code" && (
                  <div className="row g-3">
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Custom CSS Block</label>
                      <textarea
                        rows={6}
                        className="form-control font-monospace small"
                        value={settings.custom_css_block || ""}
                        onChange={(e) => setVal("custom_css_block", e.target.value)}
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Custom JS Block</label>
                      <textarea
                        rows={6}
                        className="form-control font-monospace small"
                        value={settings.custom_js_block || ""}
                        onChange={(e) => setVal("custom_js_block", e.target.value)}
                      />
                    </div>
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        onClick={() => saveKeys(["custom_css_block", "custom_js_block"])}
                        className="btn btn-primary px-4"
                      >
                        Save Custom Code
                      </button>
                    </div>
                  </div>
                )}

                {/* 7. APP CONFIGURATION */}
                {section === "app-configuration" && (
                  <div className="row g-3">
                    {textField(
                      "customer_app_play_store",
                      "Patient App Play Store URL",
                      "col-md-6",
                      "text",
                      "# (generic link — update with Play Store URL later)"
                    )}
                    {textField(
                      "customer_app_app_store",
                      "Patient App App Store URL",
                      "col-md-6",
                      "text",
                      "# (generic link — update with App Store URL later)"
                    )}
                    {textField(
                      "doctor_app_play_store",
                      "Doctor App Play Store URL",
                      "col-md-6",
                      "text",
                      "# (generic link — update with Play Store URL later)"
                    )}
                    {textField(
                      "doctor_app_app_store",
                      "Doctor App App Store URL",
                      "col-md-6",
                      "text",
                      "# (generic link — update with App Store URL later)"
                    )}
                    {toggleField("isForceUpdateforAndroid", "Force Update (Android)")}
                    {toggleField("isForceUpdateforIos", "Force Update (iOS)")}
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={async () => {
                          const syncedPairs: Record<string, string> = {
                            customer_app_play_store: String(settings.customer_app_play_store || "#").trim() || "#",
                            patient_app_play_store: String(settings.customer_app_play_store || "#").trim() || "#",
                            customer_app_app_store: String(settings.customer_app_app_store || "#").trim() || "#",
                            patient_app_app_store: String(settings.customer_app_app_store || "#").trim() || "#",
                            doctor_app_play_store: String(settings.doctor_app_play_store || "#").trim() || "#",
                            clinicadmin_app_play_store: String(settings.doctor_app_play_store || "#").trim() || "#",
                            doctor_app_app_store: String(settings.doctor_app_app_store || "#").trim() || "#",
                            clinicadmin_app_app_store: String(settings.doctor_app_app_store || "#").trim() || "#",
                            isForceUpdateforAndroid: String(settings.isForceUpdateforAndroid ?? "0"),
                            isForceUpdateforIos: String(settings.isForceUpdateforIos ?? "0"),
                          };
                          setSaving(true);
                          try {
                            const res = await fetch("/api/backend/settings", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "save_settings", settings: syncedPairs }),
                            });
                            const d = await res.json();
                            if (!d.status) throw new Error(d.message || "Failed to save settings");
                            toast.success(d.message || "App configuration updated!");
                            await refreshAuth();
                          } catch (e) {
                            toast.error((e as Error).message);
                          } finally {
                            setSaving(false);
                          }
                        }}
                        className="btn btn-primary px-4"
                      >
                        Save App Config
                      </button>
                    </div>
                  </div>
                )}

                {/* 8. CUSTOMIZATION */}
                {section === "customization" && (
                  <div className="row g-3">
                    <div className="col-12">
                      <label className="form-label small fw-semibold d-block">Primary Brand Color Preset</label>
                      <div className="d-flex flex-wrap gap-2">
                        {["#5670CC", "#00C2B2", "#6C5CE7", "#E17055", "#00B894", "#2D3436"].map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setVal("theme_color_primary", hex)}
                            className={`btn btn-sm border ${settings.theme_color_primary === hex ? "border-3 border-dark" : ""}`}
                            style={{ backgroundColor: hex, color: "#fff", width: 88 }}
                          >
                            {hex}
                          </button>
                        ))}
                      </div>
                    </div>
                    {textField("card_style", "Card Style (card-default / card-bordered)", "col-md-6")}
                    {textField("theme_scheme_direction", "Direction (ltr / rtl)", "col-md-6")}
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        onClick={() => saveKeys(["theme_color_primary", "card_style", "theme_scheme_direction"])}
                        className="btn btn-primary px-4"
                      >
                        Save Theme Customization
                      </button>
                    </div>
                  </div>
                )}

                {/* 9. MAIL SETTINGS */}
                {section === "mail-setting" && (
                  <div className="row g-3">
                    <div className="col-12">
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-3 rounded border bg-body-tertiary">
                        <div className="small">
                          <span className="fw-semibold d-block">SMTP Presets &amp; Configuration</span>
                          <span className="text-muted">
                            Brevo uses Port <code>587</code> + <code>tls</code> (STARTTLS); Gmail uses Port <code>465</code> + <code>ssl</code>.
                          </span>
                        </div>
                        <div className="d-flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                mail_driver: "smtp",
                                mail_host: "smtp-relay.brevo.com",
                                mail_port: "587",
                                mail_encryption: "tls",
                                mail_username: prev.mail_username?.includes("@smtp-brevo.com")
                                  ? prev.mail_username
                                  : "c6afe2001@smtp-brevo.com",
                                mail_from_address: prev.mail_from_address?.endsWith("@medicsonline.ng")
                                  ? prev.mail_from_address
                                  : "noreply@medicsonline.ng",
                                mail_from_name: prev.mail_from_name || "MedicsOnline",
                              }))
                            }
                            className="btn btn-sm btn-outline-primary"
                          >
                            Fill Brevo SMTP
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSettings((prev) => ({
                                ...prev,
                                mail_driver: "smtp",
                                mail_host: "smtp.gmail.com",
                                mail_port: "465",
                                mail_encryption: "ssl",
                                mail_username: "medicsonlineng@gmail.com",
                                mail_from_address: "medicsonlineng@gmail.com",
                                mail_from_name: prev.mail_from_name || "MedicsOnline",
                              }))
                            }
                            className="btn btn-sm btn-primary-subtle"
                          >
                            Fill Gmail Fallback
                          </button>
                        </div>
                      </div>
                    </div>
                    {textField("mail_driver", "Mail Driver", "col-md-4", "text", "smtp")}
                    {textField("mail_host", "SMTP Host", "col-md-6", "text", "smtp-relay.brevo.com")}
                    {textField("mail_port", "SMTP Port", "col-md-2", "number", "587")}
                    {textField("mail_encryption", "Encryption (tls / ssl)", "col-md-4", "text", "tls")}
                    {textField("mail_username", "SMTP Username", "col-md-4", "text", "c6afe2001@smtp-brevo.com")}
                    {textField("mail_password", "SMTP Password / Key", "col-md-4", "password")}
                    {textField("mail_from_address", "From Email", "col-md-6", "email", "noreply@medicsonline.ng")}
                    {textField("mail_from_name", "From Name", "col-md-6", "text", "MedicsOnline")}
                    <div className="col-12 border-top pt-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div className="input-group input-group-sm" style={{ maxWidth: 360 }}>
                        <input
                          type="email"
                          className="form-control"
                          placeholder="Send test email to..."
                          value={testEmail}
                          onChange={(e) => setTestEmail(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            callAction({
                              action: "verify_email",
                              email: testEmail,
                              smtp: {
                                mail_driver: settings.mail_driver,
                                mail_host: settings.mail_host,
                                mail_port: settings.mail_port,
                                mail_encryption: settings.mail_encryption,
                                mail_username: settings.mail_username,
                                mail_password: settings.mail_password,
                                mail_from_address: settings.mail_from_address,
                                mail_from_name: settings.mail_from_name,
                              },
                            })
                          }
                          className="btn btn-outline-primary"
                        >
                          Verify SMTP
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          saveKeys([
                            "mail_driver",
                            "mail_host",
                            "mail_port",
                            "mail_encryption",
                            "mail_username",
                            "mail_password",
                            "mail_from_address",
                            "mail_from_name",
                          ])
                        }
                        className="btn btn-primary px-4"
                      >
                        Save Mail Settings
                      </button>
                    </div>
                  </div>
                )}

                {/* 10. NOTIFICATION CHANNELS */}
                {section === "notification-setting" && (
                  <div className="row g-3">
                    {toggleField("is_mail_notification", "Email Notifications")}
                    {toggleField("is_one_signal_notification", "OneSignal Web/Mobile Push")}
                    {toggleField("is_firebase_notification", "Firebase Cloud Messaging")}
                    {toggleField("is_sms_notification", "Twilio SMS Alerts")}
                    {toggleField("is_whatsapp_notification", "WhatsApp Notifications")}
                    {toggleField("is_custom_webhook_notification", "Custom Webhook Dispatch")}
                    {textField("custom_webhook_url", "Custom Webhook Endpoint URL", "col-12")}
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        onClick={() =>
                          saveKeys([
                            "is_mail_notification",
                            "is_one_signal_notification",
                            "is_firebase_notification",
                            "is_sms_notification",
                            "is_whatsapp_notification",
                            "is_custom_webhook_notification",
                            "custom_webhook_url",
                          ])
                        }
                        className="btn btn-primary px-4"
                      >
                        Save Notification Channels
                      </button>
                    </div>
                  </div>
                )}

                {/* 11. INTEGRATIONS */}
                {section === "integration" && (
                  <div className="row g-3">
                    {toggleField("is_google_login", "Google OAuth Login")}
                    {toggleField("is_demo_login", "Show Demo Quick-Login Buttons")}
                    {textField("google_client_id", "Google OAuth Client ID")}
                    {textField("google_client_secret", "Google OAuth Client Secret", "col-md-6", "password")}
                    {textField("google_redirect_base_url", "Canonical OAuth Domain Override (Optional)", "col-md-6")}
                    {textField("google_maps_api_key", "Google Maps Geocoding & Places API Key (Optional)", "col-md-6", "password")}
                    <div className="col-12">
                      <div className="p-3 rounded border bg-body-tertiary small">
                        <div className="fw-semibold mb-1">Google Cloud Console Authorized Redirect URIs (Login)</div>
                        <div className="text-muted">
                          Ensure <code>https://medicsonline.ng/api/auth/google/callback</code>, <code>https://www.medicsonline.ng/api/auth/google/callback</code>, and <code>http://localhost:3000/api/auth/google/callback</code> are listed under Authorized redirect URIs in Google Cloud Console. Leave override blank to auto-route <code>www.medicsonline.ng</code> through <code>https://medicsonline.ng</code>.
                        </div>
                      </div>
                    </div>
                    {textField("onesignal_app_id", "OneSignal App ID")}
                    {textField("onesignal_rest_api_key", "OneSignal REST API Key", "col-md-6", "password")}
                    {textField("twilio_sid", "Twilio Account SID")}
                    {textField("twilio_auth_token", "Twilio Auth Token", "col-md-6", "password")}
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        onClick={() =>
                          saveKeys([
                            "is_google_login",
                            "is_demo_login",
                            "google_client_id",
                            "google_client_secret",
                            "google_redirect_base_url",
                            "google_maps_api_key",
                            "onesignal_app_id",
                            "onesignal_rest_api_key",
                            "twilio_sid",
                            "twilio_auth_token",
                          ])
                        }
                        className="btn btn-primary px-4"
                      >
                        Save Integrations
                      </button>
                    </div>
                  </div>
                )}

                {/* 15. ALL 12 PAYMENT METHODS */}
                {section === "payment-method" && (
                  <div className="d-flex flex-column gap-3">
                    {PAYMENT_GATEWAYS.map((gw) => (
                      <div key={gw.key} className="border rounded p-3">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                          <strong className="small">{gw.label}</strong>
                          <div className="form-check form-switch m-0">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={settings[gw.key] === "1" || (gw.key === "cash" && settings[gw.key] !== "0")}
                              onChange={(e) => setVal(gw.key, e.target.checked ? "1" : "0")}
                            />
                          </div>
                        </div>
                        {gw.fields.length > 0 && (
                          <div className="row g-2 mt-1">
                            {gw.fields.map((fk) => (
                              <div className="col-md-6" key={fk}>
                                <input
                                  className="form-control form-control-sm"
                                  placeholder={fk}
                                  value={settings[fk] || ""}
                                  onChange={(e) => setVal(fk, e.target.value)}
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                    <div className="d-flex justify-content-end pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          saveKeys(PAYMENT_GATEWAYS.flatMap((g) => [g.key, ...g.fields]))
                        }
                        className="btn btn-primary px-4"
                      >
                        Save Payment Gateways
                      </button>
                    </div>
                  </div>
                )}

                {/* 16. LANGUAGE EDITOR */}
                {section === "language-settings" && (
                  <div>
                    <div className="row g-2 align-items-end mb-4">
                      <div className="col-md-2">
                        <label className="form-label small">Locale</label>
                        <select
                          className="form-select form-select-sm"
                          value={newLang.language}
                          onChange={(e) => setNewLang({ ...newLang, language: e.target.value })}
                        >
                          {["en", "ar", "de", "el", "es", "fr"].map((l) => (
                            <option key={l} value={l}>{l.toUpperCase()}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small">Translation Key</label>
                        <input
                          className="form-control form-control-sm"
                          placeholder="e.g. messages.welcome"
                          value={newLang.key}
                          onChange={(e) => setNewLang({ ...newLang, key: e.target.value })}
                        />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label small">Translated Value</label>
                        <input
                          className="form-control form-control-sm"
                          placeholder="Welcome to MedicsOnline"
                          value={newLang.value}
                          onChange={(e) => setNewLang({ ...newLang, value: e.target.value })}
                        />
                      </div>
                      <div className="col-md-2">
                        <button
                          type="button"
                          onClick={() => callAction({ action: "save_language", ...newLang })}
                          className="btn btn-sm btn-primary w-100"
                        >
                          Save Key
                        </button>
                      </div>
                    </div>
                    <table className="table table-sm">
                      <thead className="table-light">
                        <tr><th>Locale</th><th>Key</th><th>Value</th></tr>
                      </thead>
                      <tbody>
                        {languages.map((l) => (
                          <tr key={Number(l.id)}>
                            <td><span className="badge bg-primary-subtle text-primary">{String(l.language)}</span></td>
                            <td className="font-monospace small">{String(l.key)}</td>
                            <td className="small">{String(l.value)}</td>
                          </tr>
                        ))}
                        {!languages.length && (
                          <tr><td colSpan={3} className="text-center text-muted py-3">All 6 base locale JSON bundles loaded. Add custom overrides above.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* 17. TELEMED SERVICE */}
                {section === "telemed-service" && (
                  <div className="row g-3">
                    {toggleField("is_telemed_setting", "Enable Telemed Consultations")}
                    {toggleField("is_zoom", "Enable Zoom Video Meetings")}
                    {toggleField("google_meet_method", "Enable Google Meet (Calendar API)")}
                    {textField("account_id", "Zoom Account ID")}
                    {textField("client_id", "Zoom Client ID")}
                    {textField("client_secret", "Zoom Client Secret", "col-md-6", "password")}
                    {textField("google_clientid", "Google OAuth Client ID", "col-md-6")}
                    {textField("google_secret_key", "Google OAuth Client Secret", "col-md-6", "password")}
                    <div className="col-12">
                      <div className="p-3 rounded border bg-body-tertiary small">
                        <div className="fw-semibold mb-1">Google Meet Calendar OAuth Callback URI</div>
                        <div className="text-muted">
                          Add <code>https://medicsonline.ng/api/backend/telemed/google</code> and <code>https://www.medicsonline.ng/api/backend/telemed/google</code> (or <code>{appOrigin}/api/backend/telemed/google</code>) under Authorized redirect URIs in Google Cloud Console and enable the <strong>Google Calendar API</strong>. Leave blank to reuse your Integrations Google OAuth credentials.
                        </div>
                      </div>
                    </div>
                    {textField(
                      "google_event",
                      "Google Meet / Zoom Event Title Template",
                      "col-md-12"
                    )}
                    <div className="col-12">
                      <label className="form-label small fw-semibold">
                        Meeting Description / Invite Template
                      </label>
                      <textarea
                        className="form-control"
                        rows={3}
                        placeholder="Consultation with Dr. {{doctor_name}} at {{clinic_name}} on {{appointment_date}} {{appointment_time}}"
                        value={settings.content ?? ""}
                        onChange={(e) => setVal("content", e.target.value)}
                      />
                      <small className="text-muted">
                        Placeholders: {"{{appointment_date}}"}, {"{{appointment_time}}"}, {"{{patient_name}}"}, {"{{doctor_name}}"}, {"{{clinic_name}}"}, {"{{service_name}}"}
                      </small>
                    </div>
                    <div className="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2 pt-3 border-top">
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch("/api/backend/telemed/google", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "test_zoom",
                              account_id: settings.account_id,
                              client_id: settings.client_id,
                              client_secret: settings.client_secret,
                            }),
                          });
                          const j = await r.json();
                          if (j.status) toast.success(j.message);
                          else toast.error(j.message);
                        }}
                        className="btn btn-outline-primary"
                      >
                        <i className="ph ph-plug me-1" /> Test Zoom Connection
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          saveKeys([
                            "is_telemed_setting",
                            "is_zoom",
                            "google_meet_method",
                            "account_id",
                            "client_id",
                            "client_secret",
                            "google_clientid",
                            "google_secret_key",
                            "google_event",
                            "content",
                          ])
                        }
                        className="btn btn-primary px-4"
                      >
                        Save Telemed Settings
                      </button>
                    </div>
                  </div>
                )}

                {/* 18. CLINIC HOLIDAYS */}
                {section === "holiday" && (
                  <div>
                    <div className="row g-2 align-items-end mb-4">
                      <div className="col-md-3">
                        <label className="form-label small">Clinic</label>
                        <select
                          className="form-select form-select-sm"
                          value={newHoliday.clinic_id}
                          onChange={(e) => setNewHoliday({ ...newHoliday, clinic_id: e.target.value })}
                        >
                          {clinics.map((c) => (
                            <option key={c.id} value={String(c.id)}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-md-3">
                        <label className="form-label small">Holiday Date</label>
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          value={newHoliday.date}
                          onChange={(e) => setNewHoliday({ ...newHoliday, date: e.target.value })}
                        />
                      </div>
                      <div className="col-md-2">
                        <label className="form-label small">Start</label>
                        <input
                          type="time"
                          className="form-control form-control-sm"
                          value={newHoliday.start_time}
                          onChange={(e) => setNewHoliday({ ...newHoliday, start_time: e.target.value })}
                        />
                      </div>
                      <div className="col-md-2">
                        <label className="form-label small">End</label>
                        <input
                          type="time"
                          className="form-control form-control-sm"
                          value={newHoliday.end_time}
                          onChange={(e) => setNewHoliday({ ...newHoliday, end_time: e.target.value })}
                        />
                      </div>
                      <div className="col-md-2">
                        <button
                          type="button"
                          onClick={() => callAction({ action: "add_holiday", ...newHoliday })}
                          className="btn btn-sm btn-primary w-100"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                    <table className="table table-sm align-middle">
                      <thead className="table-light">
                        <tr><th>Clinic ID</th><th>Date</th><th>Blocked Hours</th><th className="text-end">Action</th></tr>
                      </thead>
                      <tbody>
                        {holidays.map((h) => (
                          <tr key={Number(h.id)}>
                            <td>Clinic #{String(h.clinic_id)}</td>
                            <td className="fw-semibold">{String(h.date)}</td>
                            <td>{String(h.start_time || "00:00")} – {String(h.end_time || "23:59")}</td>
                            <td className="text-end">
                              <button
                                type="button"
                                onClick={() => callAction({ action: "delete_holiday", id: h.id })}
                                className="btn btn-sm btn-outline-danger"
                              >
                                <i className="ph ph-trash" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* 19. DOCTOR HOLIDAYS */}
                {section === "doctor-holiday" && (
                  <div>
                    <div className="row g-2 align-items-end mb-4">
                      <div className="col-md-3">
                        <label className="form-label small">Doctor</label>
                        <select
                          className="form-select form-select-sm"
                          value={newDocHoliday.doctor_id}
                          onChange={(e) => setNewDocHoliday({ ...newDocHoliday, doctor_id: e.target.value })}
                        >
                          <option value="">Select Doctor</option>
                          {doctors.map((d) => (
                            <option key={d.id} value={String(d.id)}>Dr. {d.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-md-3">
                        <label className="form-label small">Holiday Date</label>
                        <input
                          type="date"
                          className="form-control form-control-sm"
                          value={newDocHoliday.date}
                          onChange={(e) => setNewDocHoliday({ ...newDocHoliday, date: e.target.value })}
                        />
                      </div>
                      <div className="col-md-2">
                        <label className="form-label small">Start</label>
                        <input
                          type="time"
                          className="form-control form-control-sm"
                          value={newDocHoliday.start_time}
                          onChange={(e) => setNewDocHoliday({ ...newDocHoliday, start_time: e.target.value })}
                        />
                      </div>
                      <div className="col-md-2">
                        <label className="form-label small">End</label>
                        <input
                          type="time"
                          className="form-control form-control-sm"
                          value={newDocHoliday.end_time}
                          onChange={(e) => setNewDocHoliday({ ...newDocHoliday, end_time: e.target.value })}
                        />
                      </div>
                      <div className="col-md-2">
                        <button
                          type="button"
                          onClick={() => callAction({ action: "add_doctor_holiday", ...newDocHoliday })}
                          className="btn btn-sm btn-primary w-100"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                    <table className="table table-sm align-middle">
                      <thead className="table-light">
                        <tr><th>Doctor ID</th><th>Date</th><th>Blocked Hours</th><th className="text-end">Action</th></tr>
                      </thead>
                      <tbody>
                        {doctorHolidays.map((h) => (
                          <tr key={Number(h.id)}>
                            <td>Doctor #{String(h.doctor_id)}</td>
                            <td className="fw-semibold">{String(h.date)}</td>
                            <td>{String(h.start_time || "00:00")} – {String(h.end_time || "23:59")}</td>
                            <td className="text-end">
                              <button
                                type="button"
                                onClick={() => callAction({ action: "delete_doctor_holiday", id: h.id })}
                                className="btn btn-sm btn-outline-danger"
                              >
                                <i className="ph ph-trash" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* 20. BODY CHART SETTINGS */}
                {section === "bodychart-setting" && (
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Default Canvas Width (px)</label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={bodychart.default_width}
                        onChange={(e) => setBodychart({ ...bodychart, default_width: Number(e.target.value) })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Default Canvas Height (px)</label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={bodychart.default_height}
                        onChange={(e) => setBodychart({ ...bodychart, default_height: Number(e.target.value) })}
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Image Handling Mode</label>
                      <select
                        className="form-select form-select-sm"
                        value={bodychart.image_handling}
                        onChange={(e) => setBodychart({ ...bodychart, image_handling: e.target.value })}
                      >
                        <option value="auto">Auto Fit</option>
                        <option value="fixed">Fixed Dimensions</option>
                      </select>
                    </div>
                    <div className="col-md-6 d-flex align-items-end">
                      <div className="form-check form-switch">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          id="bcFull"
                          checked={bodychart.full_name === 1}
                          onChange={(e) => setBodychart({ ...bodychart, full_name: e.target.checked ? 1 : 0 })}
                        />
                        <label className="form-check-label small" htmlFor="bcFull">Include Patient Full Name Header</label>
                      </div>
                    </div>
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        onClick={() => callAction({ action: "save_bodychart", ...bodychart })}
                        className="btn btn-primary px-4"
                      >
                        Save Body Chart Settings
                      </button>
                    </div>
                  </div>
                )}

                {/* 21. CANCELLATION CHARGE */}
                {section === "cancellation-charge" && (
                  <div className="row g-3">
                    {toggleField("is_cancellation_charge", "Enable Cancellation Fee", "Automatically deduct fee from patient wallet refunds")}
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Fee Type</label>
                      <select
                        className="form-select form-select-sm"
                        value={settings.cancellation_type || "percentage"}
                        onChange={(e) => setVal("cancellation_type", e.target.value)}
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Fixed Amount</option>
                      </select>
                    </div>
                    {textField("cancellation_charge", "Cancellation Charge Value", "col-md-6", "number")}
                    {textField("cancellation_charge_hours", "Grace Window (Hours before appointment)", "col-md-6", "number")}
                    <div className="col-12 d-flex justify-content-end pt-3 border-top">
                      <button
                        type="button"
                        onClick={() =>
                          saveKeys([
                            "is_cancellation_charge",
                            "cancellation_type",
                            "cancellation_charge",
                            "cancellation_charge_hours",
                          ])
                        }
                        className="btn btn-primary px-4"
                      >
                        Save Cancellation Policy
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

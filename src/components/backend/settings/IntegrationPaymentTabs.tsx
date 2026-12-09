"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { PAYMENT_GATEWAY_SPECS } from "@/lib/payment-gateways";

interface TabProps {
  values: Record<string, string>;
  setVal: (k: string, v: string) => void;
  setMultiple: (patch: Record<string, string>) => void;
  onSavePairs: (pairs: Record<string, string>, message?: string) => Promise<void>;
  saving: boolean;
}

const GATEWAY_EXTRA_FIELDS: Record<string, Array<{ key: string; label: string; placeholder?: string }>> = {
  razor_payment_method: [
    { key: "razorpay_publickey", label: "Razorpay Secret / Key ID" },
    { key: "razorpay_secretkey", label: "Razorpay Secret Key" },
  ],
  str_payment_method: [
    { key: "stripe_publickey", label: "Stripe Publishable Key" },
    { key: "stripe_secretkey", label: "Stripe Secret Key" },
  ],
  paystack_payment_method: [
    { key: "paystack_publickey", label: "Paystack Public Key" },
    { key: "paystack_secretkey", label: "Paystack Secret Key" },
  ],
  paypal_payment_method: [
    { key: "paypal_clientid", label: "PayPal Client ID" },
    { key: "paypal_secretkey", label: "PayPal Secret Key" },
  ],
  flutterwave_payment_method: [
    { key: "flutterwave_publickey", label: "Flutterwave Public Key" },
    { key: "flutterwave_secretkey", label: "Flutterwave Secret Key" },
  ],
  airtel_payment_method: [
    { key: "airtel_clientid", label: "Airtel Client ID" },
    { key: "airtel_secretkey", label: "Airtel Secret Key" },
  ],
  phonepay_payment_method: [
    { key: "phonepay_app_id", label: "PhonePe App ID" },
    { key: "phonepay_merchant_id", label: "PhonePe Merchant ID" },
    { key: "phonepay_salt_key", label: "PhonePe Salt Key" },
    { key: "phonepay_salt_index", label: "PhonePe Salt Index", placeholder: "1" },
  ],
  midtrans_payment_method: [
    { key: "midtrans_client_id", label: "Midtrans Client Key" },
    { key: "midtrans_server_key", label: "Midtrans Server Key" },
  ],
  cinet_payment_method: [
    { key: "cinet_siteid", label: "CinetPay Site ID" },
    { key: "cinet_apikey", label: "CinetPay API Key" },
    { key: "cinet_secretkey", label: "CinetPay Secret Key" },
  ],
  sadad_payment_method: [
    { key: "sadad_id", label: "Sadad ID" },
    { key: "sadad_key", label: "Sadad Key" },
    { key: "sadad_domain", label: "Sadad Domain" },
  ],
};

function ToggleSectionCard({
  id,
  label,
  subtitle,
  checked,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  subtitle?: string;
  checked: boolean;
  onToggle: (c: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="border rounded-3 overflow-hidden">
      <div className="d-flex justify-content-between align-items-center px-3 py-3 bg-body-tertiary">
        <div>
          <label htmlFor={id} className="fw-semibold mb-0 d-block small">
            {label}
          </label>
          {subtitle && <small className="text-muted">{subtitle}</small>}
        </div>
        <div className="form-check form-switch m-0">
          <input
            id={id}
            type="checkbox"
            className="form-check-input"
            checked={checked}
            onChange={(e) => onToggle(e.target.checked)}
          />
        </div>
      </div>
      {checked && children && <div className="p-3 border-top bg-body">{children}</div>}
    </div>
  );
}

export function AppConfigTab({ values, setVal, onSavePairs, saving }: TabProps) {
  const [uploadingJson, setUploadingJson] = useState(false);

  const handleJsonUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingJson(true);
    try {
      const text = await file.text();
      const res = await fetch("/api/backend/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upload_firebase_json",
          file_name: file.name,
          json_content: text,
        }),
      });
      const d = await res.json();
      if (d.status) {
        setVal("firebase_json_file_name", file.name);
        toast.success(d.message);
      } else {
        toast.error(d.message || "Invalid service account JSON.");
      }
    } finally {
      setUploadingJson(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSavePairs(
          {
            is_user_push_notification: (values.is_user_push_notification ?? "0") === "1" ? "1" : "0",
            firebase_notification: (values.firebase_notification ?? "0") === "1" ? "1" : "0",
            firebase_project_id: values.firebase_project_id || "",
            enable_chat_gpt: (values.enable_chat_gpt ?? "0") === "1" ? "1" : "0",
            chatgpt_key: values.chatgpt_key || "",
          },
          "App Configuration settings saved!"
        );
      }}
      className="d-flex flex-column gap-3"
    >
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">App Configuration (Other Settings)</h6>
        <small className="text-muted">Manage Firebase Push Notifications, Service Account JSON, and OpenAI / ChatGPT key.</small>
      </div>

      <ToggleSectionCard
        id="cfg_push_user"
        label="User Push Notifications"
        subtitle="Dispatch mobile push alerts to patient and doctor devices"
        checked={(values.is_user_push_notification ?? "0") === "1"}
        onToggle={(c) => setVal("is_user_push_notification", c ? "1" : "0")}
      />

      <ToggleSectionCard
        id="cfg_chatgpt"
        label="Enable ChatGPT Integration"
        subtitle="AI clinical assistance and summary generation"
        checked={(values.enable_chat_gpt ?? "0") === "1"}
        onToggle={(c) => setVal("enable_chat_gpt", c ? "1" : "0")}
      >
        <label className="form-label small fw-semibold">
          ChatGPT API Key <span className="text-danger">*</span>
        </label>
        <input
          type="text"
          className="form-control"
          required
          placeholder="sk-..."
          value={values.chatgpt_key || ""}
          onChange={(e) => setVal("chatgpt_key", e.target.value)}
        />
      </ToggleSectionCard>

      <ToggleSectionCard
        id="cfg_firebase"
        label="Firebase Notification"
        subtitle="Firebase Cloud Messaging v1 credentials"
        checked={(values.firebase_notification ?? "0") === "1"}
        onToggle={(c) => setVal("firebase_notification", c ? "1" : "0")}
      >
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">
              Firebase Project ID <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              className="form-control"
              required
              placeholder="my-firebase-project"
              value={values.firebase_project_id || ""}
              onChange={(e) => setVal("firebase_project_id", e.target.value)}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Firebase Service Account (.json)</label>
            <input
              type="file"
              accept=".json,application/json"
              className="form-control"
              disabled={uploadingJson}
              onChange={(e) => handleJsonUpload(e.target.files?.[0] || null)}
            />
            {values.firebase_json_file_name && (
              <small className="text-success d-block mt-1">
                <i className="ph ph-check-circle me-1" /> Uploaded: {values.firebase_json_file_name}
              </small>
            )}
          </div>
        </div>
      </ToggleSectionCard>

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Configuration"}
        </button>
      </div>
    </form>
  );
}

export function IntegrationTab({ values, setVal, onSavePairs, saving }: TabProps) {
  const keysToPersist = [
    "is_google_login",
    "google_login_client_id",
    "google_login_client_secret",
    "is_custom_webhook_notification",
    "custom_webhook_content_key",
    "custom_webhook_url",
    "is_map_key",
    "google_maps_key",
    "is_application_link",
    "patient_app_play_store",
    "patient_app_app_store",
    "clinicadmin_app_play_store",
    "clinicadmin_app_app_store",
    "isForceUpdateforAndroid",
    "patient_android_min_force_update_code",
    "patient_android_latest_version_update_code",
    "clinicadmin_android_min_force_update_code",
    "clinicadmin_android_latest_version_update_code",
    "isForceUpdateforIos",
    "patient_ios_min_force_update_code",
    "patient_ios_latest_version_update_code",
    "clinicadmin_ios_min_force_update_code",
    "clinicadmin_ios_latest_version_update_code",
    "is_sms_integration",
    "sms_account_sid",
    "sms_auth_token",
    "mobile_number",
    "is_whatsapp_integration",
    "whatsapp_account_sid",
    "whatsapp_auth_token",
    "whatsapp_number",
    "is_dummy_credentials",
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pairs: Record<string, string> = {};
    for (const k of keysToPersist) pairs[k] = values[k] ?? "";
    onSavePairs(pairs, "Integration settings saved!");
  };

  return (
    <form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">Third-Party Integrations (IntegrationPage Parity)</h6>
        <small className="text-muted">Manage Google Login, Maps Key, Mobile Store Links, Force Updates, Webhook, SMS &amp; WhatsApp.</small>
      </div>

      <ToggleSectionCard
        id="int_google_login"
        label="Google Social Login"
        checked={(values.is_google_login ?? "0") === "1"}
        onToggle={(c) => setVal("is_google_login", c ? "1" : "0")}
      >
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Google OAuth Client ID</label>
            <input className="form-control" value={values.google_login_client_id || ""} onChange={(e) => setVal("google_login_client_id", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Google OAuth Client Secret</label>
            <input className="form-control" value={values.google_login_client_secret || ""} onChange={(e) => setVal("google_login_client_secret", e.target.value)} />
          </div>
        </div>
      </ToggleSectionCard>

      <ToggleSectionCard
        id="int_map_key"
        label="Google Maps Key"
        checked={(values.is_map_key ?? "0") === "1"}
        onToggle={(c) => setVal("is_map_key", c ? "1" : "0")}
      >
        <label className="form-label small fw-semibold">
          Google Maps API Key <span className="text-danger">*</span>
        </label>
        <input className="form-control" required value={values.google_maps_key || ""} onChange={(e) => setVal("google_maps_key", e.target.value)} />
      </ToggleSectionCard>

      <ToggleSectionCard
        id="int_app_links"
        label="Mobile Application Store Links"
        checked={(values.is_application_link ?? "0") === "1"}
        onToggle={(c) => setVal("is_application_link", c ? "1" : "0")}
      >
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Patient App Play Store URL</label>
            <input className="form-control" value={values.patient_app_play_store || ""} onChange={(e) => setVal("patient_app_play_store", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Patient App App Store URL</label>
            <input className="form-control" value={values.patient_app_app_store || ""} onChange={(e) => setVal("patient_app_app_store", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Clinic Admin / Doctor Play Store URL</label>
            <input className="form-control" value={values.clinicadmin_app_play_store || ""} onChange={(e) => setVal("clinicadmin_app_play_store", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Clinic Admin / Doctor App Store URL</label>
            <input className="form-control" value={values.clinicadmin_app_app_store || ""} onChange={(e) => setVal("clinicadmin_app_app_store", e.target.value)} />
          </div>
        </div>
      </ToggleSectionCard>

      <ToggleSectionCard
        id="int_force_android"
        label="Force Update for Android"
        checked={(values.isForceUpdateforAndroid ?? "0") === "1"}
        onToggle={(c) => setVal("isForceUpdateforAndroid", c ? "1" : "0")}
      >
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Patient Android Min Version Code</label>
            <input className="form-control" value={values.patient_android_min_force_update_code || ""} onChange={(e) => setVal("patient_android_min_force_update_code", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Patient Android Latest Version Code</label>
            <input className="form-control" value={values.patient_android_latest_version_update_code || ""} onChange={(e) => setVal("patient_android_latest_version_update_code", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Clinic Admin Android Min Version Code</label>
            <input className="form-control" value={values.clinicadmin_android_min_force_update_code || ""} onChange={(e) => setVal("clinicadmin_android_min_force_update_code", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Clinic Admin Android Latest Version Code</label>
            <input className="form-control" value={values.clinicadmin_android_latest_version_update_code || ""} onChange={(e) => setVal("clinicadmin_android_latest_version_update_code", e.target.value)} />
          </div>
        </div>
      </ToggleSectionCard>

      <ToggleSectionCard
        id="int_force_ios"
        label="Force Update for iOS"
        checked={(values.isForceUpdateforIos ?? "0") === "1"}
        onToggle={(c) => setVal("isForceUpdateforIos", c ? "1" : "0")}
      >
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Patient iOS Min Version Code</label>
            <input className="form-control" value={values.patient_ios_min_force_update_code || ""} onChange={(e) => setVal("patient_ios_min_force_update_code", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Patient iOS Latest Version Code</label>
            <input className="form-control" value={values.patient_ios_latest_version_update_code || ""} onChange={(e) => setVal("patient_ios_latest_version_update_code", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Clinic Admin iOS Min Version Code</label>
            <input className="form-control" value={values.clinicadmin_ios_min_force_update_code || ""} onChange={(e) => setVal("clinicadmin_ios_min_force_update_code", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Clinic Admin iOS Latest Version Code</label>
            <input className="form-control" value={values.clinicadmin_ios_latest_version_update_code || ""} onChange={(e) => setVal("clinicadmin_ios_latest_version_update_code", e.target.value)} />
          </div>
        </div>
      </ToggleSectionCard>

      <ToggleSectionCard
        id="int_webhook"
        label="Custom Webhook Notification"
        checked={(values.is_custom_webhook_notification ?? "0") === "1"}
        onToggle={(c) => setVal("is_custom_webhook_notification", c ? "1" : "0")}
      >
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Content Key</label>
            <input className="form-control" value={values.custom_webhook_content_key || ""} onChange={(e) => setVal("custom_webhook_content_key", e.target.value)} />
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Webhook URL</label>
            <input className="form-control" value={values.custom_webhook_url || ""} onChange={(e) => setVal("custom_webhook_url", e.target.value)} />
          </div>
        </div>
      </ToggleSectionCard>

      <ToggleSectionCard
        id="int_sms"
        label="SMS Integration (Twilio)"
        checked={(values.is_sms_integration ?? "0") === "1"}
        onToggle={(c) => setVal("is_sms_integration", c ? "1" : "0")}
      >
        <div className="row g-3">
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Account SID</label>
            <input className="form-control" value={values.sms_account_sid || ""} onChange={(e) => setVal("sms_account_sid", e.target.value)} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Auth Token</label>
            <input className="form-control" value={values.sms_auth_token || ""} onChange={(e) => setVal("sms_auth_token", e.target.value)} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">From Mobile Number</label>
            <input className="form-control" value={values.mobile_number || ""} onChange={(e) => setVal("mobile_number", e.target.value)} />
          </div>
        </div>
      </ToggleSectionCard>

      <ToggleSectionCard
        id="int_whatsapp"
        label="WhatsApp Integration"
        checked={(values.is_whatsapp_integration ?? "0") === "1"}
        onToggle={(c) => setVal("is_whatsapp_integration", c ? "1" : "0")}
      >
        <div className="row g-3">
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Account SID</label>
            <input className="form-control" value={values.whatsapp_account_sid || ""} onChange={(e) => setVal("whatsapp_account_sid", e.target.value)} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">Auth Token</label>
            <input className="form-control" value={values.whatsapp_auth_token || ""} onChange={(e) => setVal("whatsapp_auth_token", e.target.value)} />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">WhatsApp Number</label>
            <input className="form-control" value={values.whatsapp_number || ""} onChange={(e) => setVal("whatsapp_number", e.target.value)} />
          </div>
        </div>
      </ToggleSectionCard>

      <ToggleSectionCard
        id="int_dummy"
        label="Enable Demo Dummy Credentials"
        checked={(values.is_dummy_credentials ?? "0") === "1"}
        onToggle={(c) => setVal("is_dummy_credentials", c ? "1" : "0")}
      />

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Integrations"}
        </button>
      </div>
    </form>
  );
}

export function PaymentMethodTab({ values, setVal, onSavePairs, saving }: TabProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pairs: Record<string, string> = {};
    for (const gw of PAYMENT_GATEWAY_SPECS) {
      pairs[gw.toggleKey] = (values[gw.toggleKey] ?? (gw.isDigital ? "0" : "1")) === "1" ? "1" : "0";
      for (const f of GATEWAY_EXTRA_FIELDS[gw.toggleKey] || []) {
        pairs[f.key] = values[f.key] || "";
      }
    }
    onSavePairs(pairs, "Payment gateways saved!");
  };

  return (
    <form onSubmit={handleSubmit} className="d-flex flex-column gap-3">
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">Payment Methods (All 12 Gateways)</h6>
        <small className="text-muted">Enable checkout payment providers and enter merchant credentials.</small>
      </div>

      {PAYMENT_GATEWAY_SPECS.map((gw) => {
        const enabled = (values[gw.toggleKey] ?? (gw.isDigital ? "0" : "1")) === "1";
        const extra = GATEWAY_EXTRA_FIELDS[gw.toggleKey] || [];
        return (
          <div className="border rounded-3 overflow-hidden" key={gw.toggleKey}>
            <div className="d-flex justify-content-between align-items-center px-3 py-3 bg-body-tertiary">
              <div className="d-flex align-items-center gap-3">
                <img
                  src={gw.icon}
                  alt={gw.label}
                  width={34}
                  height={24}
                  style={{ objectFit: "contain" }}
                />
                <div>
                  <label htmlFor={`gw_${gw.toggleKey}`} className="fw-semibold mb-0 d-block small">
                    {gw.label}
                  </label>
                  <small className="text-muted">{gw.description}</small>
                </div>
              </div>
              <div className="form-check form-switch m-0">
                <input
                  id={`gw_${gw.toggleKey}`}
                  type="checkbox"
                  className="form-check-input"
                  checked={enabled}
                  onChange={(e) => setVal(gw.toggleKey, e.target.checked ? "1" : "0")}
                />
              </div>
            </div>
            {enabled && extra.length > 0 && (
              <div className="p-3 border-top bg-body">
                <div className="row g-3">
                  {extra.map((f) => (
                    <div className="col-md-6" key={f.key}>
                      <label className="form-label small fw-semibold">{f.label}</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder={f.placeholder || f.label}
                        value={values[f.key] || ""}
                        onChange={(e) => setVal(f.key, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Payment Methods"}
        </button>
      </div>
    </form>
  );
}

export function MailSettingTab({ values, setVal, onSavePairs, saving }: TabProps) {
  const [testEmail, setTestEmail] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  const handleTestSmtp = async () => {
    setSendingTest(true);
    try {
      const res = await fetch("/api/backend/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_email",
          email: testEmail,
          smtp: {
            mail_driver: values.mail_driver,
            mail_host: values.mail_host,
            mail_port: values.mail_port,
            mail_encryption: values.mail_encryption,
            mail_username: values.mail_username,
            mail_password: values.mail_password,
            mail_from_address: values.mail_from_address,
            mail_from_name: values.mail_from_name,
          },
        }),
      });
      const d = await res.json();
      if (d.status) toast.success(d.message);
      else toast.error(d.message);
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSavePairs(
          {
            mail_driver: values.mail_driver || "smtp",
            mail_host: values.mail_host || "",
            mail_port: values.mail_port || "587",
            mail_encryption: values.mail_encryption || "tls",
            mail_username: values.mail_username || "",
            mail_password: values.mail_password || "",
            mail_from_address: values.mail_from_address || "",
            mail_from_name: values.mail_from_name || "",
          },
          "SMTP mail settings saved!"
        );
      }}
      className="d-flex flex-column gap-4"
    >
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">Mail / SMTP Settings</h6>
        <small className="text-muted">Configure transactional email server for booking confirmations and invoices.</small>
      </div>
      <div className="row g-3">
        {[
          { key: "mail_driver", label: "Mail Driver", placeholder: "smtp" },
          { key: "mail_host", label: "SMTP Host", placeholder: "smtp.gmail.com" },
          { key: "mail_port", label: "SMTP Port", placeholder: "587" },
          { key: "mail_encryption", label: "Encryption", placeholder: "tls / ssl" },
          { key: "mail_username", label: "SMTP Username", placeholder: "user@domain.com" },
          { key: "mail_password", label: "SMTP Password", placeholder: "********", type: "password" },
          { key: "mail_from_address", label: "Mail From Address", placeholder: "noreply@medicsonline.ng" },
          { key: "mail_from_name", label: "Mail From Name", placeholder: "MedicsOnline" },
        ].map((f) => (
          <div className="col-md-6" key={f.key}>
            <label className="form-label small fw-semibold">{f.label}</label>
            <input
              type={f.type || "text"}
              className="form-control"
              placeholder={f.placeholder}
              value={values[f.key] || ""}
              onChange={(e) => setVal(f.key, e.target.value)}
            />
          </div>
        ))}
      </div>

      <div className="border rounded-3 p-3 bg-body-tertiary d-flex flex-wrap align-items-end gap-2">
        <div className="flex-grow-1">
          <label className="form-label small fw-semibold mb-1">Send Test Verification Email</label>
          <input
            type="email"
            className="form-control form-control-sm"
            placeholder="recipient@example.com"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={handleTestSmtp}
          disabled={sendingTest}
          className="btn btn-sm btn-outline-primary"
        >
          <i className="ph ph-paper-plane-tilt me-1" />
          {sendingTest ? "Sending..." : "Test SMTP"}
        </button>
      </div>

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Mail Settings"}
        </button>
      </div>
    </form>
  );
}

export function CancellationChargeTab({ values, setVal, onSavePairs, saving }: TabProps) {
  const enabled = (values.is_cancellation_charge ?? "0") === "1";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSavePairs(
          {
            is_cancellation_charge: enabled ? "1" : "0",
            cancellation_type: values.cancellation_type || "percentage",
            cancellation_charge: values.cancellation_charge || "0",
            cancellation_charge_hours: values.cancellation_charge_hours || "24",
          },
          "Cancellation charge policy saved!"
        );
      }}
      className="d-flex flex-column gap-4"
    >
      <div className="pb-2 border-bottom">
        <h6 className="fw-bold mb-1">Cancellation Charge Policy (CancellationCharge.vue)</h6>
        <small className="text-muted">Control fee deductions when patients cancel confirmed appointments within cutoff window.</small>
      </div>

      <ToggleSectionCard
        id="cancel_charge_switch"
        label="Enable Appointment Cancellation Charge"
        subtitle="When enabled, late cancellations deduct the configured percentage or flat charge before refunding."
        checked={enabled}
        onToggle={(c) => setVal("is_cancellation_charge", c ? "1" : "0")}
      >
        <div className="row g-3">
          <div className="col-md-4">
            <label className="form-label small fw-semibold">
              Cancellation Type <span className="text-danger">*</span>
            </label>
            <select
              className="form-select"
              value={values.cancellation_type || "percentage"}
              onChange={(e) => setVal("cancellation_type", e.target.value)}
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed Amount</option>
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">
              Cancellation Charge <span className="text-danger">*</span>
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              className="form-control"
              value={values.cancellation_charge || "0"}
              onChange={(e) => setVal("cancellation_charge", e.target.value)}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label small fw-semibold">
              Cancellation Cutoff (Hours Before Appointment) <span className="text-danger">*</span>
            </label>
            <input
              type="number"
              min={0}
              required
              className="form-control"
              value={values.cancellation_charge_hours || "24"}
              onChange={(e) => setVal("cancellation_charge_hours", e.target.value)}
            />
          </div>
        </div>
      </ToggleSectionCard>

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Policy"}
        </button>
      </div>
    </form>
  );
}

export function NotificationSettingTab({ values, setVal, onSavePairs, saving }: TabProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSavePairs(
          {
            expiry_plan: values.expiry_plan || "7",
            upcoming: values.upcoming || "1",
            continue_watch: values.continue_watch || "1",
          },
          "Notification preferences saved!"
        );
      }}
      className="d-flex flex-column gap-4"
    >
      <div className="d-flex justify-content-between align-items-center pb-2 border-bottom">
        <div>
          <h6 className="fw-bold mb-1">Notification Settings</h6>
          <small className="text-muted">Manage system notification timings and alert templates.</small>
        </div>
        <Link href="/app/notification-templates" className="btn btn-sm btn-outline-primary">
          <i className="ph ph-envelope-simple me-1" /> Manage Notification Templates
        </Link>
      </div>
      <div className="row g-3">
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Expiry Notice Window (Days)</label>
          <input
            type="number"
            className="form-control"
            value={values.expiry_plan || "7"}
            onChange={(e) => setVal("expiry_plan", e.target.value)}
          />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Upcoming Reminder Window (Hours)</label>
          <input
            type="number"
            className="form-control"
            value={values.upcoming || "1"}
            onChange={(e) => setVal("upcoming", e.target.value)}
          />
        </div>
        <div className="col-md-4">
          <label className="form-label small fw-semibold">Reminder Frequency</label>
          <select
            className="form-select"
            value={values.continue_watch || "1"}
            onChange={(e) => setVal("continue_watch", e.target.value)}
          >
            <option value="1">Enabled (Auto Remind)</option>
            <option value="0">Disabled</option>
          </select>
        </div>
      </div>
      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Notification Settings"}
        </button>
      </div>
    </form>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

interface TabProps {
  values: Record<string, string>;
  setVal: (k: string, v: string) => void;
  setMultiple: (patch: Record<string, string>) => void;
  onSavePairs: (pairs: Record<string, string>, message?: string) => Promise<void>;
  saving: boolean;
}

export function MobileAppTab({ values, setVal, setMultiple, onSavePairs, saving }: TabProps) {
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const handleUploadAsset = async (settingKey: string, file: File | null, folder = "mobile") => {
    if (!file) return;
    setUploadingKey(settingKey);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", folder);
      const res = await fetch("/api/backend/upload", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const d = await res.json();
      if (d.status && d.url) {
        setVal(settingKey, d.url);
        toast.success("Asset uploaded. Click Save Mobile Settings to publish to apps.");
      } else {
        toast.error(d.message || "Upload failed.");
      }
    } catch {
      toast.error("Failed to upload image.");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePairs(
      {
        user_app_version: values.user_app_version || "1.0.0",
        hospital_app_version: values.hospital_app_version || "1.0.0",
        user_app_splash_image: values.user_app_splash_image || "/img/frontend/banner.jpg",
        hospital_app_splash_image: values.hospital_app_splash_image || "/img/frontend/banner.jpg",
        mobile_base_color: values.mobile_base_color || "#5670CC",
        mobile_secondary_color: values.mobile_secondary_color || "#F67E7D",
        mobile_app_logo: values.mobile_app_logo || "",
        mobile_app_logo_dark: values.mobile_app_logo_dark || "",
        mobile_user_registration: (values.mobile_user_registration ?? "1") === "1" ? "1" : "0",
        mobile_agree_policy: (values.mobile_agree_policy ?? "1") === "1" ? "1" : "0",
        mobile_email_verification: (values.mobile_email_verification ?? "0") === "1" ? "1" : "0",
        mobile_about_us_url: values.mobile_about_us_url || "",
        mobile_contact_url: values.mobile_contact_url || "",
        mobile_privacy_policy_url: values.mobile_privacy_policy_url || "",
        mobile_blog_url: values.mobile_blog_url || "",
        mobile_join_doctor_url: values.mobile_join_doctor_url || "",
        maintenance_mode: (values.maintenance_mode ?? "0") === "1" ? "1" : "0",
        maintenance_title: values.maintenance_title || "MedicsOnline is Under Maintenance",
        maintenance_details:
          values.maintenance_details ||
          "We are performing scheduled upgrades to improve your experience. Please check back shortly.",
        maintenance_image: values.maintenance_image || "/img/frontend/search-not-found.png",
      },
      "Mobile App & Splash settings saved and synced live to Android, iOS & Web!"
    );
  };

  const syncWithWebTheme = () => {
    const primary = values.custom_color_primary || "#5670CC";
    const secondary = values.custom_color_secondary || "#F67E7D";
    setMultiple({
      mobile_base_color: primary,
      mobile_secondary_color: secondary,
      mobile_app_logo: values.logo || "",
      mobile_app_logo_dark: values.dark_logo || "",
    });
    toast.info("Loaded colors & logos from web theme. Click Save Mobile Settings to apply.");
  };

  const baseColor = values.mobile_base_color || "#5670CC";
  const secondaryColor = values.mobile_secondary_color || "#F67E7D";
  const maintEnabled = (values.maintenance_mode ?? "0") === "1";

  return (
    <div className="d-flex flex-column gap-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-2 border-bottom">
        <div>
          <h6 className="fw-bold mb-1">Mobile App Management (Android, iOS &amp; Flutter Web)</h6>
          <small className="text-muted">
            Control splash screen, app colors, logos, onboarding slides, policy toggles, web links &amp; maintenance mode.
          </small>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <Link href="/app/app-banners" className="btn btn-sm btn-outline-primary">
            <i className="ph ph-images me-1" /> App Banners
          </Link>
          <Link href="/app/settings/integration" className="btn btn-sm btn-outline-secondary">
            <i className="ph ph-storefront me-1" /> Store Links &amp; Force Update
          </Link>
          <Link href="/app/settings/payment-method" className="btn btn-sm btn-outline-secondary">
            <i className="ph ph-credit-card me-1" /> Payment Gateways
          </Link>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="d-flex flex-column gap-4">
        {/* 1. Splash Screen & Version */}
        <div className="border rounded-3 p-3 bg-body-tertiary">
          <h6 className="fw-semibold mb-3">
            <i className="ph ph-sparkle me-1 text-primary" /> Splash Screen &amp; App Versioning
          </h6>
          <div className="row g-3 align-items-center">
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Patient App Version</label>
              <input
                type="text"
                className="form-control"
                value={values.user_app_version || "1.0.0"}
                onChange={(e) => setVal("user_app_version", e.target.value)}
                placeholder="1.0.0"
              />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Hospital / Doctor App Version</label>
              <input
                type="text"
                className="form-control"
                value={values.hospital_app_version || "1.0.0"}
                onChange={(e) => setVal("hospital_app_version", e.target.value)}
                placeholder="1.0.0"
              />
            </div>

            <div className="col-md-6">
              <label className="form-label small fw-semibold">Patient App Splash Image</label>
              <div className="d-flex align-items-center gap-3">
                <img
                  src={values.user_app_splash_image || "/img/frontend/banner.jpg"}
                  alt="User splash preview"
                  width={68}
                  height={68}
                  className="rounded border object-fit-cover bg-white"
                />
                <div className="flex-grow-1">
                  <input
                    type="file"
                    accept="image/*"
                    className="form-control form-control-sm mb-1"
                    disabled={uploadingKey === "user_app_splash_image"}
                    onChange={(e) => handleUploadAsset("user_app_splash_image", e.target.files?.[0] || null)}
                  />
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={values.user_app_splash_image || "/img/frontend/banner.jpg"}
                    onChange={(e) => setVal("user_app_splash_image", e.target.value)}
                    placeholder="/img/frontend/banner.jpg"
                  />
                </div>
              </div>
            </div>

            <div className="col-md-6">
              <label className="form-label small fw-semibold">Hospital App Splash Image</label>
              <div className="d-flex align-items-center gap-3">
                <img
                  src={values.hospital_app_splash_image || "/img/frontend/banner.jpg"}
                  alt="Hospital splash preview"
                  width={68}
                  height={68}
                  className="rounded border object-fit-cover bg-white"
                />
                <div className="flex-grow-1">
                  <input
                    type="file"
                    accept="image/*"
                    className="form-control form-control-sm mb-1"
                    disabled={uploadingKey === "hospital_app_splash_image"}
                    onChange={(e) => handleUploadAsset("hospital_app_splash_image", e.target.files?.[0] || null)}
                  />
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={values.hospital_app_splash_image || "/img/frontend/banner.jpg"}
                    onChange={(e) => setVal("hospital_app_splash_image", e.target.value)}
                    placeholder="/img/frontend/banner.jpg"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Mobile Colors & Logos */}
        <div className="border rounded-3 p-3 bg-body-tertiary">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h6 className="fw-semibold mb-0">
              <i className="ph ph-palette me-1 text-primary" /> App Branding, Colors &amp; Logos
            </h6>
            <button type="button" onClick={syncWithWebTheme} className="btn btn-sm btn-outline-primary">
              <i className="ph ph-arrows-clockwise me-1" /> Sync With Web Branding
            </button>
          </div>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Primary Color (Buttons &amp; Active Tab)</label>
              <div className="input-group">
                <input
                  type="color"
                  className="form-control form-control-color"
                  value={baseColor}
                  onChange={(e) => setVal("mobile_base_color", e.target.value)}
                />
                <input
                  type="text"
                  className="form-control"
                  value={baseColor}
                  onChange={(e) => setVal("mobile_base_color", e.target.value)}
                />
              </div>
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Secondary Accent Color</label>
              <div className="input-group">
                <input
                  type="color"
                  className="form-control form-control-color"
                  value={secondaryColor}
                  onChange={(e) => setVal("mobile_secondary_color", e.target.value)}
                />
                <input
                  type="text"
                  className="form-control"
                  value={secondaryColor}
                  onChange={(e) => setVal("mobile_secondary_color", e.target.value)}
                />
              </div>
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Mobile App Light Logo (Optional Override)</label>
              <input
                type="file"
                accept="image/*"
                className="form-control form-control-sm mb-1"
                disabled={uploadingKey === "mobile_app_logo"}
                onChange={(e) => handleUploadAsset("mobile_app_logo", e.target.files?.[0] || null)}
              />
              <small className="text-muted d-block">
                Current: {values.mobile_app_logo || values.logo || "/img/logo/logo.png"}
              </small>
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Mobile App Dark Logo (Optional Override)</label>
              <input
                type="file"
                accept="image/*"
                className="form-control form-control-sm mb-1"
                disabled={uploadingKey === "mobile_app_logo_dark"}
                onChange={(e) => handleUploadAsset("mobile_app_logo_dark", e.target.files?.[0] || null)}
              />
              <small className="text-muted d-block">
                Current: {values.mobile_app_logo_dark || values.dark_logo || "/img/logo/dark_logo.png"}
              </small>
            </div>
          </div>
        </div>

        {/* 3. Auth Policy & Web Links */}
        <div className="border rounded-3 p-3 bg-body-tertiary">
          <h6 className="fw-semibold mb-3">
            <i className="ph ph-shield-check me-1 text-primary" /> Registration, Policy &amp; In-App Web Links
          </h6>
          <div className="row g-3 mb-3">
            <div className="col-md-4">
              <div className="form-control d-flex align-items-center justify-content-between py-2 px-3">
                <label htmlFor="mob_reg" className="small fw-semibold mb-0">
                  Allow User Registration
                </label>
                <div className="form-check form-switch m-0">
                  <input
                    id="mob_reg"
                    type="checkbox"
                    className="form-check-input"
                    checked={(values.mobile_user_registration ?? "1") === "1"}
                    onChange={(e) => setVal("mobile_user_registration", e.target.checked ? "1" : "0")}
                  />
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="form-control d-flex align-items-center justify-content-between py-2 px-3">
                <label htmlFor="mob_agree" className="small fw-semibold mb-0">
                  Require Policy Consent
                </label>
                <div className="form-check form-switch m-0">
                  <input
                    id="mob_agree"
                    type="checkbox"
                    className="form-check-input"
                    checked={(values.mobile_agree_policy ?? "1") === "1"}
                    onChange={(e) => setVal("mobile_agree_policy", e.target.checked ? "1" : "0")}
                  />
                </div>
              </div>
            </div>
            <div className="col-md-4">
              <div className="form-control d-flex align-items-center justify-content-between py-2 px-3">
                <label htmlFor="mob_email_ver" className="small fw-semibold mb-0">
                  Email OTP Verification
                </label>
                <div className="form-check form-switch m-0">
                  <input
                    id="mob_email_ver"
                    type="checkbox"
                    className="form-check-input"
                    checked={(values.mobile_email_verification ?? "0") === "1"}
                    onChange={(e) => setVal("mobile_email_verification", e.target.checked ? "1" : "0")}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="row g-2">
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Privacy Policy URL (leave blank for default)</label>
              <input
                type="text"
                className="form-control form-control-sm"
                value={values.mobile_privacy_policy_url || ""}
                onChange={(e) => setVal("mobile_privacy_policy_url", e.target.value)}
                placeholder="/page/privacy-policy"
              />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold">About Us URL</label>
              <input
                type="text"
                className="form-control form-control-sm"
                value={values.mobile_about_us_url || ""}
                onChange={(e) => setVal("mobile_about_us_url", e.target.value)}
                placeholder="/about-us"
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Help Center / Contact URL</label>
              <input
                type="text"
                className="form-control form-control-sm"
                value={values.mobile_contact_url || ""}
                onChange={(e) => setVal("mobile_contact_url", e.target.value)}
                placeholder="/contact-us"
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Blogs URL</label>
              <input
                type="text"
                className="form-control form-control-sm"
                value={values.mobile_blog_url || ""}
                onChange={(e) => setVal("mobile_blog_url", e.target.value)}
                placeholder="/blogs"
              />
            </div>
            <div className="col-md-4">
              <label className="form-label small fw-semibold">Join as Doctor / Clinic Portal URL</label>
              <input
                type="text"
                className="form-control form-control-sm"
                value={values.mobile_join_doctor_url || ""}
                onChange={(e) => setVal("mobile_join_doctor_url", e.target.value)}
                placeholder="/login"
              />
            </div>
          </div>
        </div>

        {/* 4. Mobile App Maintenance Mode */}
        <div className={`border rounded-3 p-3 ${maintEnabled ? "border-warning bg-warning-subtle" : "bg-body-tertiary"}`}>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <div>
              <h6 className="fw-semibold mb-0">
                <i className="ph ph-wrench me-1 text-warning" /> System Maintenance Mode (Mobile App)
              </h6>
              <small className="text-muted">
                When enabled, the Flutter app immediately displays the maintenance blocker dialog (HTTP 503).
              </small>
            </div>
            <div className="form-check form-switch m-0">
              <input
                id="mob_maint_mode"
                type="checkbox"
                className="form-check-input"
                checked={maintEnabled}
                onChange={(e) => setVal("maintenance_mode", e.target.checked ? "1" : "0")}
              />
            </div>
          </div>

          <div className="row g-3 mt-1">
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Maintenance Title</label>
              <input
                type="text"
                className="form-control form-control-sm"
                value={values.maintenance_title || "MedicsOnline is Under Maintenance"}
                onChange={(e) => setVal("maintenance_title", e.target.value)}
              />
            </div>
            <div className="col-md-6">
              <label className="form-label small fw-semibold">Maintenance Illustration</label>
              <input
                type="file"
                accept="image/*"
                className="form-control form-control-sm"
                disabled={uploadingKey === "maintenance_image"}
                onChange={(e) => handleUploadAsset("maintenance_image", e.target.files?.[0] || null)}
              />
            </div>
            <div className="col-12">
              <label className="form-label small fw-semibold">Maintenance Message Details</label>
              <textarea
                rows={2}
                className="form-control form-control-sm"
                value={
                  values.maintenance_details ||
                  "We are performing scheduled upgrades to improve your experience. Please check back shortly."
                }
                onChange={(e) => setVal("maintenance_details", e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="d-flex justify-content-end">
          <button type="submit" disabled={saving} className="btn btn-primary px-4">
            <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Mobile Settings"}
          </button>
        </div>
      </form>

      {/* 5. Onboarding Screens CRUD */}
      <div className="border-top pt-4">
        <KiviCrudModule
          resource="onboard-screens"
          title="Mobile Onboarding Screens"
          subtitle="Manage welcome walkthrough slides displayed in the Flutter User App before sign-in."
          columns={[
            { key: "id", label: "ID" },
            {
              key: "file_url",
              label: "Image",
              sortable: false,
              render: (r) => (
                <img
                  src={String(r.file_url || r.image || "/img/frontend/banner.jpg")}
                  alt={String(r.title || "Onboard")}
                  width={48}
                  height={48}
                  className="rounded object-fit-cover border"
                />
              ),
            },
            {
              key: "title",
              label: "Title",
              render: (r) => (
                <div>
                  <div className="fw-semibold">{String(r.title || "-")}</div>
                  <small className="text-muted text-truncate d-inline-block" style={{ maxWidth: 260 }}>
                    {String(r.sub_title || "")}
                  </small>
                </div>
              ),
            },
            { key: "sort_order", label: "Order" },
            { key: "type", label: "Target", type: "badge" },
            { key: "status", label: "Status", type: "status" },
          ]}
          fields={[
            {
              name: "file_url",
              label: "Slide Illustration / Photo",
              type: "file",
              col: "col-12",
              helpText: "Upload PNG, JPG, or WEBP artwork shown fullscreen on the mobile onboarding carousel.",
            },
            { name: "title", label: "Headline Title", required: true, col: "col-md-6" },
            {
              name: "type",
              label: "Target App",
              type: "select",
              defaultValue: "USER",
              col: "col-md-3",
              options: [
                { value: "USER", label: "Patient / User App" },
                { value: "HOSPITAL", label: "Hospital App" },
              ],
            },
            { name: "sort_order", label: "Sort Order", type: "number", defaultValue: 1, col: "col-md-3" },
            { name: "sub_title", label: "Subtitle Description", type: "textarea", required: true, col: "col-12" },
            { name: "status", label: "Active", type: "checkbox", defaultValue: 1, col: "col-md-6" },
          ]}
        />
      </div>
    </div>
  );
}

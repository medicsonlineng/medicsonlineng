"use client";

import React, { useState } from "react";
import {
  THEME_COLOR_PRESETS,
  DEFAULT_CUSTOMIZATION_CONFIG,
  parseCustomizationFromSettings,
  buildRootColorsPayload,
  serializePhpCustomizationJson,
  type ThemeCustomizationConfig,
} from "@/lib/theme-customization";
import { useApp } from "@/components/providers/AppProvider";

const FONT_OPTIONS = [
  "Inter Tight",
  "Inter",
  "Jaldi",
  "Kalam",
  "Poppins",
  "Roboto",
  "Plus Jakarta Sans",
  "Nunito",
  "Open Sans",
];

export function CustomizationTab({
  settings,
  onSavePairs,
  saving,
}: {
  settings: Record<string, string>;
  onSavePairs: (pairs: Record<string, string>, message?: string) => Promise<void>;
  saving: boolean;
}) {
  const { applyCustomization } = useApp();
  const [cfg, setCfg] = useState<ThemeCustomizationConfig>(() =>
    parseCustomizationFromSettings(settings)
  );
  const [customColorsOpen, setCustomColorsOpen] = useState(
    cfg.theme_color === "custom"
  );

  const commitConfig = (next: ThemeCustomizationConfig) => {
    setCfg(next);
    applyCustomization(next);
  };

  const selectPreset = (presetId: string) => {
    const preset =
      THEME_COLOR_PRESETS.find((p) => p.id === presetId) ||
      THEME_COLOR_PRESETS[0];
    const next: ThemeCustomizationConfig = {
      ...cfg,
      theme_color: preset.id,
      primary: preset.primary,
      secondary: preset.secondary,
      success: preset.success,
      warning: preset.warning,
      danger: preset.danger,
      info: preset.info,
    };
    commitConfig(next);
  };

  const handleCustomHexChange = (
    key: "primary" | "secondary" | "success" | "warning" | "danger" | "info",
    value: string
  ) => {
    commitConfig({
      ...cfg,
      theme_color: "custom",
      [key]: value,
    });
  };

  const handleResetAll = async () => {
    const resetCfg: ThemeCustomizationConfig = {
      ...DEFAULT_CUSTOMIZATION_CONFIG,
      sidebar_type: [],
    };
    commitConfig(resetCfg);
    await handlePersist(resetCfg);
  };

  const handlePersist = async (targetCfg = cfg) => {
    await onSavePairs(
      {
        theme_color_primary: targetCfg.primary,
        theme_color_secondary: targetCfg.secondary,
        root_colors: JSON.stringify(buildRootColorsPayload(targetCfg)),
        customization_json: serializePhpCustomizationJson(targetCfg),
      },
      "Theme customization & color palette saved!"
    );
  };

  const toggleSidebarType = (val: string) => {
    const exists = cfg.sidebar_type.includes(val);
    const nextArr = exists
      ? cfg.sidebar_type.filter((x) => x !== val)
      : [...cfg.sidebar_type, val];
    commitConfig({ ...cfg, sidebar_type: nextArr });
  };

  const activePalette =
    THEME_COLOR_PRESETS.find((p) => p.id === cfg.theme_color) || null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handlePersist(cfg);
      }}
      className="d-flex flex-column gap-4"
    >
      {/* Top Action Bar */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-2 border-bottom">
        <div>
          <h6 className="fw-bold mb-1">Appearance &amp; Theme Customizer</h6>
          <small className="text-muted">
            Customize primary, secondary &amp; semantic colors across frontend &amp; backend, plus layout styles.
          </small>
        </div>
        <button
          type="button"
          onClick={handleResetAll}
          disabled={saving}
          className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
        >
          <i className="ph ph-arrow-counter-clockwise" /> Reset All
        </button>
      </div>

      {/* Color Customizer Section (PHP ColorCustomizer.vue parity) */}
      <div className="border rounded-3 p-3 bg-body-tertiary">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h6 className="fw-semibold mb-0">Color Customizer</h6>
          <button
            type="button"
            className="btn btn-sm btn-link text-decoration-none p-0 d-inline-flex align-items-center gap-1"
            onClick={() => selectPreset("default")}
            title="Reset Colors to Default"
          >
            <i className="ph ph-arrows-clockwise" /> Reset Colors
          </button>
        </div>

        {/* Preset Swatches */}
        <div className="row g-2 mb-3">
          {THEME_COLOR_PRESETS.map((preset) => {
            const selected = cfg.theme_color === preset.id;
            return (
              <div className="col-6 col-sm-4 col-md-2" key={preset.id}>
                <button
                  type="button"
                  onClick={() => selectPreset(preset.id)}
                  className={`btn w-100 p-2 rounded-3 border d-flex flex-column align-items-center gap-2 bg-body ${
                    selected ? "border-primary border-2 shadow-sm" : ""
                  }`}
                >
                  <div
                    className="rounded-2 shadow-sm overflow-hidden d-flex"
                    style={{ width: 42, height: 28, transform: "rotate(-10deg)" }}
                  >
                    <span style={{ width: "50%", backgroundColor: preset.primary }} />
                    <span style={{ width: "50%", backgroundColor: preset.secondary }} />
                  </div>
                  <span
                    className={`small fw-semibold ${selected ? "text-primary" : "text-body"}`}
                    style={{ fontSize: 11 }}
                  >
                    {preset.id === "default" ? "Default" : preset.label}
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Collapsible Custom Color Picker Accordion (PHP ColorCustomizer.vue) */}
        <div className="border rounded-3 bg-body">
          <button
            type="button"
            onClick={() => setCustomColorsOpen((v) => !v)}
            className="btn btn-light text-body w-100 d-flex justify-content-between align-items-center px-3 py-2 text-start border-0 rounded-3"
          >
            <span className="small fw-semibold">
              <i className="ph ph-palette me-2 text-primary" />
              Custom Color Palette {cfg.theme_color === "custom" ? "(Active Custom)" : activePalette ? `(${activePalette.label})` : ""}
            </span>
            <i className={`ph ${customColorsOpen ? "ph-caret-up" : "ph-caret-down"}`} />
          </button>

          {customColorsOpen && (
            <div className="p-3 border-top">
              <div className="row g-3">
                {(
                  [
                    { key: "primary", label: "Primary" },
                    { key: "secondary", label: "Secondary" },
                    { key: "success", label: "Success" },
                    { key: "warning", label: "Warning" },
                    { key: "danger", label: "Danger" },
                    { key: "info", label: "Info" },
                  ] as const
                ).map((item) => (
                  <div className="col-sm-6 col-md-4" key={item.key}>
                    <label className="form-label small fw-semibold mb-1">{item.label}</label>
                    <div className="input-group input-group-sm">
                      <input
                        type="color"
                        aria-label={`${item.label} color picker`}
                        className="form-control form-control-color"
                        value={cfg[item.key]}
                        onChange={(e) => handleCustomHexChange(item.key, e.target.value)}
                      />
                      <input
                        type="text"
                        className="form-control font-monospace"
                        value={cfg[item.key]}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCfg((p) => ({ ...p, theme_color: "custom", [item.key]: val }));
                          if (/^#[0-9a-fA-F]{6}$/.test(val)) {
                            handleCustomHexChange(item.key, val);
                          }
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Font Family (FontFamily.vue) */}
      <div className="border-top pt-3">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h6 className="fw-semibold mb-0">Font Family</h6>
          <button
            type="button"
            className="btn btn-sm btn-link text-decoration-none p-0"
            onClick={() =>
              commitConfig({
                ...cfg,
                body_font_family: "Inter Tight",
                heading_font_family: "Inter Tight",
              })
            }
          >
            <i className="ph ph-arrows-clockwise me-1" /> Reset Font
          </button>
        </div>
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Body Font</label>
            <select
              className="form-select"
              value={cfg.body_font_family}
              onChange={(e) => commitConfig({ ...cfg, body_font_family: e.target.value })}
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
          <div className="col-md-6">
            <label className="form-label small fw-semibold">Heading Font</label>
            <select
              className="form-select"
              value={cfg.heading_font_family}
              onChange={(e) => commitConfig({ ...cfg, heading_font_family: e.target.value })}
            >
              {FONT_OPTIONS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Card Style (CardStyle.vue) */}
      <div className="border-top pt-3">
        <h6 className="fw-semibold mb-3">Card Style</h6>
        <div className="row g-2">
          {[
            { value: "card-default", label: "Default" },
            { value: "card-glass", label: "Glass" },
            { value: "card-transparent", label: "Transparent" },
          ].map((opt) => {
            const active = cfg.card_style === opt.value;
            return (
              <div className="col-4" key={opt.value}>
                <button
                  type="button"
                  onClick={() => commitConfig({ ...cfg, card_style: opt.value })}
                  className={`btn btn-sm w-100 py-2 ${
                    active ? "btn-primary text-white" : "btn-outline-secondary"
                  }`}
                >
                  {opt.label}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Navbar Style & Navbar Hide (NavbarStyle.vue & NavbarHide.vue) */}
      <div className="border-top pt-3">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h6 className="fw-semibold mb-0">Navbar Style</h6>
          <div className="form-check form-switch m-0">
            <input
              type="checkbox"
              id="navbar_hide_switch"
              className="form-check-input"
              checked={cfg.navbar_show.includes("iq-navbar-none")}
              onChange={(e) =>
                commitConfig({
                  ...cfg,
                  navbar_show: e.target.checked ? "iq-navbar iq-navbar-none" : "iq-navbar",
                })
              }
            />
            <label className="form-check-label small" htmlFor="navbar_hide_switch">
              Navbar Hide
            </label>
          </div>
        </div>
        <div className="row g-2">
          {[
            { value: "nav-glass", label: "Glass" },
            { value: "navs-sticky", label: "Sticky" },
            { value: "navs-transparent", label: "Transparent" },
            { value: "navs-default", label: "Default" },
          ].map((opt) => {
            const active = cfg.header_navbar === opt.value;
            return (
              <div className="col-6 col-md-3" key={opt.value}>
                <button
                  type="button"
                  onClick={() => commitConfig({ ...cfg, header_navbar: opt.value })}
                  className={`btn btn-sm w-100 py-2 ${
                    active ? "btn-primary text-white" : "btn-outline-secondary"
                  }`}
                >
                  {opt.label}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Menu Color (MenuColor.vue) & Menu Hide (MenuHide.vue) */}
      <div className="border-top pt-3">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h6 className="fw-semibold mb-0">Menu Color</h6>
          <div className="form-check form-switch m-0">
            <input
              type="checkbox"
              id="sidebar_hide_switch"
              className="form-check-input"
              checked={cfg.sidebar_show === "sidebar-none"}
              onChange={(e) =>
                commitConfig({
                  ...cfg,
                  sidebar_show: e.target.checked ? "sidebar-none" : "sidebar",
                })
              }
            />
            <label className="form-check-label small" htmlFor="sidebar_hide_switch">
              Menu Hide
            </label>
          </div>
        </div>
        <div className="row g-2">
          {[
            { value: "sidebar-white", label: "Default", dot: "#ffffff", border: true },
            { value: "sidebar-dark", label: "Dark", dot: "#1E1E24" },
            { value: "sidebar-color", label: "Color", dot: cfg.primary },
            { value: "sidebar-transparent", label: "Transparent", dot: "#F5F6FA", border: true },
            { value: "sidebar-glass", label: "Glass", dot: "#eef1f7", border: true },
          ].map((opt) => {
            const active = cfg.sidebar_color === opt.value;
            return (
              <div className="col-6 col-md-4" key={opt.value}>
                <button
                  type="button"
                  onClick={() => commitConfig({ ...cfg, sidebar_color: opt.value })}
                  className={`btn btn-sm w-100 py-2 d-flex align-items-center justify-content-center gap-2 ${
                    active ? "btn-primary text-white" : "btn-outline-secondary"
                  }`}
                >
                  <span
                    className="rounded-circle d-inline-block"
                    style={{
                      width: 14,
                      height: 14,
                      backgroundColor: opt.dot,
                      border: opt.border ? "1px solid #3F414D" : "1px solid rgba(255,255,255,0.4)",
                    }}
                  />
                  {opt.label}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Menu Style (MenuStyle.vue) */}
      <div className="border-top pt-3">
        <h6 className="fw-semibold mb-3">Menu Style</h6>
        <div className="row g-2">
          {[
            { value: "sidebar-mini", label: "Mini" },
            { value: "sidebar-hover", label: "Hover" },
            { value: "sidebar-boxed", label: "Boxed" },
            { value: "sidebar-soft", label: "Soft" },
          ].map((opt) => {
            const checked = cfg.sidebar_type.includes(opt.value);
            return (
              <div className="col-6 col-md-3" key={opt.value}>
                <button
                  type="button"
                  onClick={() => toggleSidebarType(opt.value)}
                  className={`btn btn-sm w-100 py-2 ${
                    checked ? "btn-primary text-white" : "btn-outline-secondary"
                  }`}
                >
                  {opt.label}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Menu Style (MenuActiveStyle.vue) */}
      <div className="border-top pt-3">
        <h6 className="fw-semibold mb-3">Active Menu Style</h6>
        <div className="row g-2">
          {[
            { value: "sidebar-default navs-rounded", label: "Rounded One Side" },
            { value: "sidebar-default navs-rounded-all", label: "Rounded All" },
            { value: "sidebar-default navs-pill", label: "Pill One Side" },
            { value: "sidebar-default navs-pill-all", label: "Pill All" },
            { value: "left-bordered", label: "Left Bordered" },
            { value: "sidebar-default navs-full-width", label: "Full Width" },
          ].map((opt) => {
            const active = cfg.sidebar_menu_style === opt.value;
            return (
              <div className="col-6 col-md-4" key={opt.value}>
                <button
                  type="button"
                  onClick={() => commitConfig({ ...cfg, sidebar_menu_style: opt.value })}
                  className={`btn btn-sm w-100 py-2 ${
                    active ? "btn-primary text-white" : "btn-outline-secondary"
                  }`}
                >
                  {opt.label}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Style (FooterStyle.vue) */}
      <div className="border-top pt-3">
        <h6 className="fw-semibold mb-3">Footer Style</h6>
        <div className="row g-2">
          {[
            { value: "sticky", label: "Sticky" },
            { value: "default", label: "Default" },
            { value: "glass", label: "Glass" },
          ].map((opt) => {
            const active = cfg.footer_style === opt.value;
            return (
              <div className="col-4" key={opt.value}>
                <button
                  type="button"
                  onClick={() => commitConfig({ ...cfg, footer_style: opt.value })}
                  className={`btn btn-sm w-100 py-2 ${
                    active ? "btn-primary text-white" : "btn-outline-secondary"
                  }`}
                >
                  {opt.label}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" />
          {saving ? "Saving..." : "Save Customization"}
        </button>
      </div>
    </form>
  );
}

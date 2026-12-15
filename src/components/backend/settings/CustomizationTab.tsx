"use client";

import React, { useEffect, useState } from "react";
import {
  THEME_COLOR_PRESETS,
  DEFAULT_CUSTOMIZATION_CONFIG,
  parseCustomizationFromSettings,
  buildRootColorsPayload,
  serializePhpCustomizationJson,
  type ThemeCustomizationConfig,
} from "@/lib/theme-customization";
import { useApp } from "@/components/providers/AppProvider";

const PHP_SWATCH_PRESETS = THEME_COLOR_PRESETS.filter((p) => p.id !== "default");

const CUSTOM_COLOR_FIELDS: Array<{
  key: "primary" | "secondary" | "success" | "warning" | "danger" | "info";
  label: string;
}> = [
  { key: "primary", label: "Primary" },
  { key: "secondary", label: "Secondary" },
  { key: "success", label: "Success" },
  { key: "warning", label: "Warning" },
  { key: "danger", label: "Danger" },
  { key: "info", label: "Info" },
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
    () => parseCustomizationFromSettings(settings).theme_color === "custom"
  );

  // Sync local state if settings finished loading/reloading from DB
  const serializedSettingsKey = `${settings.customization_json || ""}|${settings.root_colors || ""}`;
  useEffect(() => {
    const parsed = parseCustomizationFromSettings(settings);
    setCfg(parsed);
    if (parsed.theme_color === "custom") setCustomColorsOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serializedSettingsKey]);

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

  const resetColorsToDefault = () => {
    selectPreset("default");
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

  const handlePersist = async (targetCfg = cfg) => {
    await onSavePairs(
      {
        theme_color_primary: targetCfg.primary,
        theme_color_secondary: targetCfg.secondary,
        root_colors: JSON.stringify(buildRootColorsPayload(targetCfg)),
        customization_json: serializePhpCustomizationJson(targetCfg),
      },
      "Customization settings saved successfully."
    );
  };

  const handleResetAll = async () => {
    const resetCfg: ThemeCustomizationConfig = {
      ...DEFAULT_CUSTOMIZATION_CONFIG,
      sidebar_type: [],
    };
    setCustomColorsOpen(false);
    commitConfig(resetCfg);
    await handlePersist(resetCfg);
  };

  const toggleSidebarType = (val: string) => {
    const exists = cfg.sidebar_type.includes(val);
    const nextArr = exists
      ? cfg.sidebar_type.filter((x) => x !== val)
      : [...cfg.sidebar_type, val];
    commitConfig({ ...cfg, sidebar_type: nextArr });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handlePersist(cfg);
      }}
      className="kivi-customization-form"
    >
      {/* PHP CardTitle.vue parity */}
      <div className="d-flex justify-content-between align-items-center mb-2">
        <h4 className="mb-3 d-flex align-items-center gap-2">
          <i className="ph ph-swatchbook text-primary" />
          <span>Customization</span>
        </h4>
      </div>

      {/* Color Customizer — exact ColorCustomizer.vue parity */}
      <div>
        <div className="d-flex align-items-center justify-content-between">
          <h6 className="mt-4 mb-3">Color Customizer</h6>
          <div className="d-flex align-items-center gap-2">
            <a
              href="#custom-color"
              role="button"
              aria-expanded={customColorsOpen}
              aria-controls="custom-color"
              className="text-decoration-none fw-medium"
              onClick={(e) => {
                e.preventDefault();
                setCustomColorsOpen((v) => !v);
              }}
            >
              Custom
            </a>
            <div data-setting="radio">
              <button
                type="button"
                className="btn bg-transparent border-0 p-1"
                onClick={resetColorsToDefault}
                title="Reset Color"
                aria-label="Reset Color"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path
                    d="M21.4799 12.2424C21.7557 12.2326 21.9886 12.4482 21.9852 12.7241C21.9595 14.8075 21.2975 16.8392 20.0799 18.5506C18.7652 20.3986 16.8748 21.7718 14.6964 22.4612C12.518 23.1505 10.1711 23.1183 8.01299 22.3694C5.85488 21.6205 4.00382 20.196 2.74167 18.3126C1.47952 16.4293 0.875433 14.1905 1.02139 11.937C1.16734 9.68346 2.05534 7.53876 3.55018 5.82945C5.04501 4.12014 7.06478 2.93987 9.30193 2.46835C11.5391 1.99683 13.8711 2.2599 15.9428 3.2175L16.7558 1.91838C16.9822 1.55679 17.5282 1.62643 17.6565 2.03324L18.8635 5.85986C18.945 6.11851 18.8055 6.39505 18.549 6.48314L14.6564 7.82007C14.2314 7.96603 13.8445 7.52091 14.0483 7.12042L14.6828 5.87345C13.1977 5.18699 11.526 4.9984 9.92231 5.33642C8.31859 5.67443 6.8707 6.52052 5.79911 7.74586C4.72753 8.97119 4.09095 10.5086 3.98633 12.1241C3.8817 13.7395 4.31474 15.3445 5.21953 16.6945C6.12431 18.0446 7.45126 19.0658 8.99832 19.6027C10.5454 20.1395 12.2278 20.1626 13.7894 19.6684C15.351 19.1743 16.7062 18.1899 17.6486 16.8652C18.4937 15.6773 18.9654 14.2742 19.0113 12.8307C19.0201 12.5545 19.2341 12.3223 19.5103 12.3125L21.4799 12.2424Z"
                    fill="#31BAF1"
                  />
                  <path
                    d="M20.0941 18.5594C21.3117 16.848 21.9736 14.8163 21.9993 12.7329C22.0027 12.4569 21.7699 12.2413 21.4941 12.2512L19.5244 12.3213C19.2482 12.3311 19.0342 12.5633 19.0254 12.8395C18.9796 14.283 18.5078 15.6861 17.6628 16.8739C16.7203 18.1986 15.3651 19.183 13.8035 19.6772C12.2419 20.1714 10.5595 20.1483 9.01246 19.6114C7.4654 19.0746 6.13845 18.0534 5.23367 16.7033C4.66562 15.8557 4.28352 14.9076 4.10367 13.9196C4.00935 18.0934 6.49194 21.37 10.008 22.6416C10.697 22.8908 11.4336 22.9852 12.1652 22.9465C13.075 22.8983 13.8508 22.742 14.7105 22.4699C16.8889 21.7805 18.7794 20.4073 20.0941 18.5594Z"
                    fill="#0169CA"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible Custom Color Picker Panel (PHP ColorCustomizer.vue) */}
        {customColorsOpen && (
          <div className="mb-3 p-3 rounded border bg-body-tertiary" id="custom-color">
            {CUSTOM_COLOR_FIELDS.map((item) => (
              <div className="form-group d-flex justify-content-between align-items-center mb-2" key={item.key}>
                <label htmlFor={`custom-${item.key}-color`} className="form-label mb-0">
                  {item.label}
                </label>
                <div className="d-flex align-items-center gap-2">
                  <input
                    type="text"
                    aria-label={`${item.label} hex`}
                    className="form-control form-control-sm font-monospace text-uppercase"
                    style={{ width: 92 }}
                    value={cfg[item.key]}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCfg((p) => ({ ...p, theme_color: "custom", [item.key]: val }));
                      if (/^#[0-9a-fA-F]{6}$/.test(val)) {
                        handleCustomHexChange(item.key, val);
                      }
                    }}
                  />
                  <input
                    name={item.key}
                    type="color"
                    id={`custom-${item.key}-color`}
                    aria-label={`${item.label} color picker`}
                    className="form-control form-control-color p-1"
                    value={/^#[0-9a-fA-F]{6}$/.test(cfg[item.key]) ? cfg[item.key] : "#5670CC"}
                    onChange={(e) => handleCustomHexChange(item.key, e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 5 Preset Swatch Buttons (PHP ColorCustomizer.vue: grid-cols-5) */}
        <div className="grid-cols-5 mb-4 d-grid gap-3 kivi-customizer-grid-5">
          {PHP_SWATCH_PRESETS.map((preset) => {
            const checked = cfg.theme_color === preset.id;
            return (
              <div key={preset.id}>
                <input
                  type="radio"
                  value={preset.id}
                  className="btn-check"
                  name="theme_color"
                  id={preset.id}
                  autoComplete="off"
                  checked={checked}
                  onChange={() => selectPreset(preset.id)}
                />
                <label
                  className={`btn btn-border bg-transparent d-block text-center ${
                    checked ? "border-primary border-2 shadow-sm" : ""
                  }`}
                  htmlFor={preset.id}
                  title={preset.label}
                >
                  <svg className="customizer-btn" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="26" height="26">
                    <circle cx="12" cy="12" r="10" fill={preset.primary} />
                    <path d="M2,12 a1,1 1 1,0 20,0" fill={preset.secondary} />
                  </svg>
                </label>
              </div>
            );
          })}
        </div>
      </div>

      {/* Navbar Style (NavbarStyle.vue) */}
      <div>
        <h6 className="mt-4 mb-3">Navbar Style</h6>
        <div className="d-grid gap-3 grid-cols-4 mb-4 kivi-customizer-grid-4">
          {[
            { id: "nav-glass", value: "nav-glass", label: "Glass" },
            { id: "navs-sticky", value: "navs-sticky", label: "Sticky" },
            { id: "navs-transparent", value: "navs-transparent", label: "Transparent" },
            { id: "navs-default", value: "navs-default", label: "Default" },
          ].map((opt) => {
            const checked = cfg.header_navbar === opt.value;
            return (
              <div className="text-center" key={opt.id}>
                <input
                  type="radio"
                  className="btn-check"
                  name="header_navbar"
                  id={opt.id}
                  value={opt.value}
                  checked={checked}
                  onChange={() => commitConfig({ ...cfg, header_navbar: opt.value })}
                />
                <label
                  className={`btn btn-border fw-normal d-block ${checked ? "active" : ""}`}
                  htmlFor={opt.id}
                >
                  {opt.label}
                </label>
              </div>
            );
          })}
        </div>
      </div>

      {/* Navbar Hide (NavbarHide.vue) */}
      <div className="d-flex justify-content-between align-items-center">
        <h5 className="mt-4 mb-3 fw-normal">Navbar Hide</h5>
        <div className="form-check fw-normal form-switch">
          <input
            type="checkbox"
            id="navbar-hide"
            className="form-check-input"
            checked={cfg.navbar_show.includes("iq-navbar-none")}
            onChange={(e) =>
              commitConfig({
                ...cfg,
                navbar_show: e.target.checked ? "iq-navbar iq-navbar-none" : "iq-navbar",
              })
            }
          />
        </div>
      </div>

      {/* Card Style (CardStyle.vue) */}
      <div className="mt-4 mb-3">
        <h6 className="d-inline-block mb-0 me-2">Card Style</h6>
      </div>
      <div className="d-grid gap-3 grid-cols-3 mb-3 kivi-customizer-grid-3">
        {[
          { id: "card-default", value: "card-default", label: "Default" },
          { id: "card-glass", value: "card-glass", label: "Glass" },
          { id: "card-transparent", value: "card-transparent", label: "Transparent" },
        ].map((opt) => {
          const checked = cfg.card_style === opt.value;
          return (
            <div key={opt.id}>
              <input
                type="radio"
                className="btn-check"
                name="card_style"
                id={opt.id}
                value={opt.value}
                checked={checked}
                onChange={() => commitConfig({ ...cfg, card_style: opt.value })}
              />
              <label
                className={`btn btn-border fw-normal d-block text-center ${checked ? "active" : ""}`}
                htmlFor={opt.id}
              >
                {opt.label}
              </label>
            </div>
          );
        })}
      </div>

      {/* Menu Color (MenuColor.vue) */}
      <h6 className="mt-4 mb-3">Menu Color</h6>
      <div className="d-grid gap-3 grid-cols-3 mb-3 kivi-customizer-grid-3">
        {[
          { id: "sidebar-white", value: "sidebar-white", label: "Default", fill: "#ffffff", stroke: "#000000" },
          { id: "sidebar-dark", value: "sidebar-dark", label: "Dark", fill: "#3F414D" },
          { id: "sidebar-color", value: "sidebar-color", label: "Color", fill: cfg.primary },
        ].map((opt) => {
          const checked = cfg.sidebar_color === opt.value;
          return (
            <div key={opt.id}>
              <input
                type="radio"
                className="btn-check"
                name="sidebar_color"
                id={opt.id}
                value={opt.value}
                checked={checked}
                onChange={() => commitConfig({ ...cfg, sidebar_color: opt.value })}
              />
              <label
                className={`btn btn-border d-flex align-items-center bg-transparent gap-1 fw-normal ${
                  checked ? "border-primary border-2 text-primary" : ""
                }`}
                htmlFor={opt.id}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" className="flex-shrink-0">
                  <circle
                    cx="12"
                    cy="12"
                    r="8"
                    fill={opt.fill}
                    stroke={opt.stroke}
                    strokeWidth={opt.stroke ? "3" : undefined}
                  />
                </svg>
                <span>{opt.label}</span>
              </label>
            </div>
          );
        })}
      </div>
      <div className="d-grid gap-3 grid-cols-2 mb-4 kivi-customizer-grid-2">
        {[
          { id: "sidebar-transparent", value: "sidebar-transparent", label: "Transparent" },
          { id: "sidebar-glass", value: "sidebar-glass", label: "Glass" },
        ].map((opt) => {
          const checked = cfg.sidebar_color === opt.value;
          return (
            <div key={opt.id}>
              <input
                type="radio"
                className="btn-check"
                name="sidebar_color"
                id={opt.id}
                value={opt.value}
                checked={checked}
                onChange={() => commitConfig({ ...cfg, sidebar_color: opt.value })}
              />
              <label
                className={`btn btn-border d-flex align-items-center bg-transparent gap-1 fw-normal ${
                  checked ? "border-primary border-2 text-primary" : ""
                }`}
                htmlFor={opt.id}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" className="flex-shrink-0">
                  <circle cx="12" cy="12" r="8" fill="#F5F6FA" stroke="black" strokeWidth="3" />
                </svg>
                <span>{opt.label}</span>
              </label>
            </div>
          );
        })}
      </div>

      {/* Menu Style (MenuStyle.vue) */}
      <div>
        <h6 className="mb-3">Menu Style</h6>
        <div className="d-grid gap-3 grid-cols-4 mb-4 kivi-customizer-grid-4">
          {[
            { id: "sidebar-mini", value: "sidebar-mini", label: "Mini" },
            { id: "sidebar-hover", value: "sidebar-hover", label: "Hover" },
            { id: "sidebar-boxed", value: "sidebar-boxed", label: "Boxed" },
            { id: "sidebar-soft", value: "sidebar-soft", label: "Soft" },
          ].map((opt) => {
            const checked = cfg.sidebar_type.includes(opt.value);
            return (
              <div key={opt.id}>
                <input
                  type="checkbox"
                  className="btn-check"
                  name="sidebar_type"
                  id={opt.id}
                  value={opt.value}
                  checked={checked}
                  onChange={() => toggleSidebarType(opt.value)}
                />
                <label
                  className={`btn btn-border fw-normal d-block text-center ${checked ? "active" : ""}`}
                  htmlFor={opt.id}
                >
                  {opt.label}
                </label>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Menu Style (MenuActiveStyle.vue) */}
      <div>
        <h6 className="mt-4 mb-3">Active Menu Style</h6>
        <div className="d-grid gap-3 grid-cols-3 mb-4 kivi-customizer-grid-3">
          {[
            { id: "navs-rounded", value: "sidebar-default navs-rounded", label: "Rounded One Side" },
            { id: "navs-rounded-all", value: "sidebar-default navs-rounded-all", label: "Rounded All" },
            { id: "navs-pill", value: "sidebar-default navs-pill", label: "Pill One Side" },
            { id: "navs-pill-all", value: "sidebar-default navs-pill-all", label: "Pill All" },
            { id: "left-bordered", value: "left-bordered", label: "Left Bordered" },
            { id: "navs-full-width", value: "sidebar-default navs-full-width", label: "Full Width" },
          ].map((opt) => {
            const checked = cfg.sidebar_menu_style === opt.value;
            return (
              <div className="text-center" key={opt.id}>
                <input
                  type="radio"
                  className="btn-check"
                  name="sidebar_menu_style"
                  id={opt.id}
                  value={opt.value}
                  checked={checked}
                  onChange={() => commitConfig({ ...cfg, sidebar_menu_style: opt.value })}
                />
                <label
                  className={`btn btn-border fw-normal d-block ${checked ? "active" : ""}`}
                  htmlFor={opt.id}
                >
                  {opt.label}
                </label>
              </div>
            );
          })}
        </div>
      </div>

      {/* Menu Hide (MenuHide.vue) */}
      <div className="d-flex justify-content-between align-items-center">
        <h5 className="mt-4 mb-3 fw-normal">Menu Hide</h5>
        <div className="form-check fw-normal form-switch">
          <input
            type="checkbox"
            id="sidebar-hide"
            className="form-check-input"
            checked={cfg.sidebar_show === "sidebar-none"}
            onChange={(e) =>
              commitConfig({
                ...cfg,
                sidebar_show: e.target.checked ? "sidebar-none" : "sidebar",
              })
            }
          />
        </div>
      </div>

      {/* Footer Style (FooterStyle.vue) */}
      <div className="mt-4 mb-3">
        <h6 className="d-inline-block mb-0 me-2">Footer</h6>
      </div>
      <div className="d-grid gap-3 grid-cols-3 mb-4 kivi-customizer-grid-3">
        {[
          { id: "footer_Sticky", value: "sticky", label: "Sticky" },
          { id: "footer_default", value: "default", label: "Default" },
          { id: "footer_glass", value: "glass", label: "Glass" },
        ].map((opt) => {
          const checked = cfg.footer_style === opt.value;
          return (
            <div key={opt.id}>
              <input
                type="radio"
                className="btn-check"
                name="footer_style"
                id={opt.id}
                value={opt.value}
                checked={checked}
                onChange={() => commitConfig({ ...cfg, footer_style: opt.value })}
              />
              <label
                className={`btn btn-border fw-normal d-block text-center ${checked ? "active" : ""}`}
                htmlFor={opt.id}
              >
                {opt.label}
              </label>
            </div>
          );
        })}
      </div>

      {/* Submit Button (SubmitButton.vue) + Reset All */}
      <div className="d-flex flex-wrap align-items-center gap-2 pt-2">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          {saving ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
              Loading...
            </>
          ) : (
            "Submit"
          )}
        </button>
        <button
          type="button"
          onClick={handleResetAll}
          disabled={saving}
          className="btn btn-outline-secondary px-3"
        >
          Reset Default
        </button>
      </div>
    </form>
  );
}

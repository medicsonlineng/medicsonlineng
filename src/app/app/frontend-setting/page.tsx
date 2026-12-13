"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";

type SectionState = {
  id?: number;
  key: string;
  type: string;
  status: number;
  value: Record<string, unknown>;
};

interface CmsOptions {
  categories: Array<{ id: number; name: string; featured?: boolean }>;
  services: Array<{ id: number; name: string }>;
  clinics: Array<{ id: number; name: string }>;
  doctors: Array<{ id: number; doctor_id: number; name: string }>;
  blogs: Array<{ id: number; title: string }>;
}

const LANDING_TABS: Array<{ key: string; label: string }> = [
  { key: "section_1", label: "Home Slider" },
  { key: "section_2", label: "Popular Categories" },
  { key: "section_3", label: "Our Popular Services" },
  { key: "section_4", label: "App section" },
  { key: "section_5", label: "Clinic section" },
  { key: "section_6", label: "Doctor section" },
  { key: "section_7", label: "FAQ Section" },
  { key: "section_8", label: "Rating Section" },
  { key: "section_9", label: "Blog Section" },
];

const HEADER_NAV_META: Record<string, string> = {
  categories: "Categories",
  services: "Services",
  clinics: "Clinics",
  doctors: "Doctors",
  appointments: "Appointments",
  incidence: "Incidence Report",
};

const DEFAULT_HEADER_ORDER = ["categories", "services", "clinics", "doctors", "appointments", "incidence"];

function isOn(v: unknown, fallback = true): boolean {
  if (v === undefined || v === null) return fallback;
  if (Array.isArray(v)) return v.length > 0;
  return v === 1 || v === "1" || v === true || v === "on";
}

function SearchableMultiSelect({
  label,
  required,
  hint,
  maxItems,
  items,
  selectedValues,
  onChange,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  maxItems?: number;
  items: Array<{ value: string; label: string }>;
  selectedValues: string[];
  onChange: (next: string[]) => void;
}) {
  const [filterText, setFilterText] = useState("");
  const normalizedSelected = Array.from(new Set(selectedValues.map(String).filter(Boolean)));
  const filtered = filterText.trim()
    ? items.filter((it) => it.label.toLowerCase().includes(filterText.trim().toLowerCase()))
    : items;

  const toggleItem = (val: string) => {
    if (normalizedSelected.includes(val)) {
      onChange(normalizedSelected.filter((x) => x !== val));
      return;
    }
    if (maxItems && normalizedSelected.length >= maxItems) {
      toast.warning(`You can select at most ${maxItems} items for ${label}.`);
      return;
    }
    onChange([...normalizedSelected, val]);
  };

  return (
    <div className="mb-3">
      <div className="d-flex justify-content-between align-items-center mb-1">
        <label className="form-label fw-semibold small mb-0">
          {label} {required && <span className="text-danger">*</span>}
          {hint && (
            <span className="ms-1 text-muted fw-normal" title={hint}>
              <i className="ph ph-info align-middle me-1" />
              <small>({hint})</small>
            </span>
          )}
        </label>
        {maxItems && (
          <small className="text-muted">
            {normalizedSelected.length} / {maxItems} selected
          </small>
        )}
      </div>

      {/* Selected pills matching Select2 */}
      {normalizedSelected.length > 0 && (
        <div className="d-flex flex-wrap gap-1 mb-2 p-2 rounded border bg-body-tertiary">
          {normalizedSelected.map((val) => {
            const found = items.find((i) => i.value === val);
            return (
              <span key={val} className="badge bg-primary d-inline-flex align-items-center gap-1 py-1 px-2">
                <span>{found?.label || `#${val}`}</span>
                <button
                  type="button"
                  onClick={() => toggleItem(val)}
                  className="btn-close btn-close-white ms-1"
                  style={{ width: 8, height: 8, fontSize: 9 }}
                  aria-label={`Remove ${found?.label || val}`}
                />
              </span>
            );
          })}
        </div>
      )}

      <input
        type="text"
        className="form-control form-control-sm mb-2"
        placeholder={`Filter ${label.toLowerCase()}...`}
        value={filterText}
        onChange={(e) => setFilterText(e.target.value)}
      />

      <div className="border rounded p-2 bg-body" style={{ maxHeight: 190, overflowY: "auto" }}>
        {filtered.length === 0 ? (
          <div className="text-muted small py-2 px-1">No matching options.</div>
        ) : (
          <div className="row g-1">
            {filtered.map((it) => {
              const checked = normalizedSelected.includes(it.value);
              return (
                <div key={it.value} className="col-md-6">
                  <label className="d-flex align-items-center gap-2 small p-1 rounded cursor-pointer mb-0">
                    <input
                      type="checkbox"
                      className="form-check-input mt-0"
                      checked={checked}
                      onChange={() => toggleItem(it.value)}
                    />
                    <span className="text-truncate">{it.label}</span>
                  </label>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function FrontendSettingContent() {
  const { user } = useApp();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [mainTab, setMainTab] = useState<"landing-page-setting" | "heder-menu-setting" | "footer-setting">(
    "landing-page-setting"
  );
  const [landingTab, setLandingTab] = useState<string>("section_1");
  const [sections, setSections] = useState<Record<string, SectionState>>({});
  const [options, setOptions] = useState<CmsOptions>({
    categories: [],
    services: [],
    clinics: [],
    doctors: [],
    blogs: [],
  });
  const [headerOrder, setHeaderOrder] = useState<string[]>(DEFAULT_HEADER_ORDER);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // PHP index.blade.php + landing-page-setting.blade.php URL + localStorage sync
  useEffect(() => {
    const urlPage = searchParams.get("page");
    const urlTab = searchParams.get("tabpage");
    const savedPage = typeof window !== "undefined" ? window.localStorage.getItem("activeSettingPage") : null;
    const resolvedPage =
      urlPage === "heder-menu-setting" || urlPage === "footer-setting" || urlPage === "landing-page-setting"
        ? urlPage
        : savedPage === "heder-menu-setting" || savedPage === "footer-setting" || savedPage === "landing-page-setting"
        ? savedPage
        : "landing-page-setting";
    setMainTab(resolvedPage);
    if (urlTab && LANDING_TABS.some((t) => t.key === urlTab)) {
      setLandingTab(urlTab);
    }
  }, [searchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/frontend-settings", { cache: "no-store" });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const d = await res.json();
      if (d.status) {
        const secs = (d.sections || {}) as Record<string, SectionState>;
        setSections(secs);
        if (d.options) setOptions(d.options);
        const hVal = secs["heder-menu-setting"]?.value || {};
        const customKeys = Object.keys(hVal).filter((k) => k in HEADER_NAV_META);
        if (customKeys.length > 0) {
          setHeaderOrder([...customKeys, ...DEFAULT_HEADER_ORDER.filter((k) => !customKeys.includes(k))]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const switchMainTab = (tab: "landing-page-setting" | "heder-menu-setting" | "footer-setting") => {
    setMainTab(tab);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("activeSettingPage", tab);
    }
    const qs = tab === "landing-page-setting" ? `?page=${tab}&tabpage=${landingTab}` : `?page=${tab}`;
    router.replace(`/app/frontend-setting${qs}`);
  };

  const switchLandingTab = (tabKey: string) => {
    setLandingTab(tabKey);
    router.replace(`/app/frontend-setting?page=landing-page-setting&tabpage=${tabKey}`);
  };

  const getSection = (key: string, type = "landing-page-setting"): SectionState => {
    return (
      sections[key] || {
        key,
        type,
        status: 1,
        value: { [key === "heder-menu-setting" ? "header_setting" : key === "footer-setting" ? "footer_setting" : key]: 1 },
      }
    );
  };

  const patchSectionStatus = (key: string, type: string, nextStatus: number) => {
    const cur = getSection(key, type);
    const toggleProp = key === "heder-menu-setting" ? "header_setting" : key === "footer-setting" ? "footer_setting" : key;
    setSections((prev) => ({
      ...prev,
      [key]: {
        ...cur,
        type,
        status: nextStatus,
        value: { ...(cur.value || {}), [toggleProp]: nextStatus },
      },
    }));
  };

  const patchSectionValue = (key: string, type: string, field: string, val: unknown) => {
    const cur = getSection(key, type);
    setSections((prev) => ({
      ...prev,
      [key]: {
        ...cur,
        type,
        value: { ...(cur.value || {}), [field]: val },
      },
    }));
  };

  const handleImageUpload = async (field: "main_image" | "google_play" | "app_store", file: File | null) => {
    if (!file) return;
    setUploadingField(field);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "frontend_settings");
      const res = await fetch("/api/backend/upload", { method: "POST", body: fd });
      const d = await res.json();
      if (d.status && d.url) {
        patchSectionValue("section_4", "landing-page-setting", field, d.url);
        toast.success("Image uploaded!");
      } else {
        toast.error(d.message || "Image upload failed.");
      }
    } finally {
      setUploadingField(null);
    }
  };

  const saveSection = async (e: React.FormEvent, key: string, type: string) => {
    e.preventDefault();
    const cur = getSection(key, type);
    const val = { ...(cur.value || {}) };

    // Validate required fields matching PHP Blade forms when enabled
    if (cur.status === 1 && type === "landing-page-setting") {
      if (["section_1", "section_2", "section_3", "section_4", "section_5", "section_6", "section_7", "section_9"].includes(key)) {
        if (!String(val.title || "").trim()) {
          toast.error("Title is required when section is enabled.");
          return;
        }
      }
      if (["section_2", "section_3", "section_5", "section_6", "section_7", "section_9"].includes(key)) {
        if (!String(val.subtitle || "").trim()) {
          toast.error("Subtitle is required when section is enabled.");
          return;
        }
      }
      if (key === "section_2" && (!Array.isArray(val.category_id) || val.category_id.length === 0)) {
        toast.error("Select at least one category for Section 2.");
        return;
      }
      if (key === "section_3" && (!Array.isArray(val.service_id) || val.service_id.length === 0)) {
        toast.error("Select at least one service for Section 3.");
        return;
      }
      if (key === "section_5" && (!Array.isArray(val.clinic_id) || val.clinic_id.length === 0)) {
        toast.error("Select at least one clinic for Section 5.");
        return;
      }
      if (key === "section_6" && (!Array.isArray(val.doctor_id) || val.doctor_id.length === 0)) {
        toast.error("Select at least one doctor for Section 6.");
        return;
      }
      if (key === "section_7" && !String(val.description || "").trim()) {
        toast.error("Description is required for FAQ Section.");
        return;
      }
      if (key === "section_9" && (!Array.isArray(val.blog_id) || val.blog_id.length === 0)) {
        toast.error("Select at least one blog for Section 9.");
        return;
      }
    }

    if (cur.status === 1 && key === "footer-setting") {
      if (Number(val.enable_top_category ?? 0) === 1 && (!Array.isArray(val.category_id) || val.category_id.length === 0)) {
        toast.error("Select at least one category when Top Categories is enabled.");
        return;
      }
      if (Number(val.enable_top_service ?? 0) === 1 && (!Array.isArray(val.service_id) || val.service_id.length === 0)) {
        toast.error("Select at least one service when Top Services is enabled.");
        return;
      }
    }

    let finalPayloadValue: Record<string, unknown> = val;
    if (key === "section_1") {
      finalPayloadValue = {
        ...val,
        section_1: cur.status,
        enable_search: isOn(val.enable_search) ? "on" : "off",
        enable_quick_booking: isOn(val.enable_quick_booking) ? "on" : "off",
        instant_link: Array.isArray(val.instant_link) ? val.instant_link : [],
      };
    } else if (type === "landing-page-setting") {
      finalPayloadValue = { ...val, [key]: cur.status };
    } else if (key === "heder-menu-setting") {
      // Preserve dragged DOM order exactly like PHP headingpagesettings()
      const ordered: Record<string, unknown> = { header_setting: cur.status };
      for (const navKey of headerOrder) {
        ordered[navKey] = Number(val[navKey] ?? 1) === 1 ? 1 : 0;
      }
      ordered.enable_search = Number(val.enable_search ?? 1) === 1 ? 1 : 0;
      ordered.enable_language = Number(val.enable_language ?? 1) === 1 ? 1 : 0;
      ordered.enable_darknight_mode = Number(val.enable_darknight_mode ?? 1) === 1 ? 1 : 0;
      finalPayloadValue = ordered;
    } else if (key === "footer-setting") {
      finalPayloadValue = {
        ...val,
        footer_setting: cur.status,
        enable_quick_link: Number(val.enable_quick_link ?? 1) === 1 ? 1 : 0,
        enable_top_category: Number(val.enable_top_category ?? 1) === 1 ? 1 : 0,
        category_id: Array.isArray(val.category_id) ? val.category_id : [],
        enable_top_service: Number(val.enable_top_service ?? 1) === 1 ? 1 : 0,
        service_id: Array.isArray(val.service_id) ? val.service_id : [],
      };
    }

    setSaving(true);
    try {
      const res = await fetch("/api/backend/frontend-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key,
          type,
          status: cur.status,
          value: finalPayloadValue,
        }),
      });
      const d = await res.json();
      if (d.status) {
        setSections((prev) => ({
          ...prev,
          [key]: {
            ...(prev[key] || { key, type }),
            type,
            status: cur.status,
            value: finalPayloadValue,
          },
        }));
        toast.success(d.message || "Frontend CMS saved!");
        router.refresh();
      } else {
        toast.error(d.message || "Failed to save.");
      }
    } finally {
      setSaving(false);
    }
  };

  if (forbidden || user?.roles.includes("vendor")) {
    return (
      <div className="card border-0 shadow-sm p-5 text-center">
        <i className="ph ph-lock fs-1 text-danger mb-2" />
        <h5 className="fw-bold">403 — Access Denied</h5>
        <p className="text-muted small mb-0">
          Vendors / Clinic Admins are not allowed to modify global Frontend CMS Settings.
        </p>
      </div>
    );
  }

  const landingSec = getSection(landingTab, "landing-page-setting");
  const headerSec = getSection("heder-menu-setting", "heder-menu-setting");
  const footerSec = getSection("footer-setting", "footer-setting");

  const activeLandingLabel = LANDING_TABS.find((t) => t.key === landingTab)?.label || "Section";

  const onDropHeaderItem = (targetKey: string) => {
    if (!dragKey || dragKey === targetKey) return;
    setHeaderOrder((prev) => {
      const next = prev.filter((k) => k !== dragKey);
      const idx = next.indexOf(targetKey);
      next.splice(idx, 0, dragKey);
      return next;
    });
    setDragKey(null);
  };

  const moveHeaderItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= headerOrder.length) return;
    setHeaderOrder((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  return (
    <div>
      <div className="mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div>
          <h4 className="fw-bold mb-1">Frontend Settings</h4>
          <p className="text-muted small mb-0">
            Configure landing page sections, header navigation menu, and footer visibility
          </p>
        </div>
        <a href="/" target="_blank" rel="noreferrer" className="btn btn-outline-primary btn-sm">
          <i className="ph ph-arrow-square-out me-1" /> Preview Public Site
        </a>
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" />
        </div>
      ) : (
        <div className="row g-4">
          {/* Left Vertical Navigation Card — exact PHP views/index.blade.php */}
          <div className="col-lg-3">
            <div className="card border-0 shadow-sm">
              <div className="card-body setting-pills">
                <ul className="nav nav-pills flex-column list-group list-group-flush tabslink kivi-cms-tabs gap-2" role="tablist">
                  {[
                    { key: "landing-page-setting" as const, label: "Landing Page Settings" },
                    { key: "heder-menu-setting" as const, label: "Header Menu Settings" },
                    { key: "footer-setting" as const, label: "Footer Settings" },
                  ].map((item) => (
                    <li className="nav-item active-menu" key={item.key}>
                      <button
                        type="button"
                        onClick={() => switchMainTab(item.key)}
                        className={`nav-link btn btn-border w-100 text-start py-2 px-3 fw-normal ${
                          mainTab === item.key ? "active bg-primary text-white border-primary fw-semibold" : ""
                        }`}
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Right Panel */}
          <div className="col-lg-9">
            <div className="card border-0 shadow-sm">
              <div className="card-body">
                {/* 1. LANDING PAGE SETTINGS */}
                {mainTab === "landing-page-setting" && (
                  <>
                    <ul className="nav nav-tabs pay-tabs nav-fill tabslink row-gap-2 column-gap-1 mb-4 kivi-cms-tabs" role="tablist">
                      {LANDING_TABS.map((tab) => {
                        const isActive = landingTab === tab.key;
                        return (
                          <li className="nav-item payment-link" key={tab.key}>
                            <button
                              type="button"
                              onClick={() => switchLandingTab(tab.key)}
                              style={
                                isActive
                                  ? {
                                      backgroundColor: "var(--bs-primary)",
                                      color: "#ffffff",
                                      borderColor: "var(--bs-primary)",
                                    }
                                  : undefined
                              }
                              className={`nav-link small ${isActive ? "active bg-primary text-white border-primary fw-semibold" : ""}`}
                            >
                              {tab.label}
                            </button>
                          </li>
                        );
                      })}
                    </ul>

                    <form onSubmit={(e) => saveSection(e, landingTab, "landing-page-setting")}>
                      {/* Master Enable Switch matching PHP section_X.blade.php */}
                      <div className="form-control d-flex align-items-center justify-content-between py-2 px-3 mb-3">
                        <label htmlFor={`toggle-${landingTab}`} className="mb-0 fw-semibold">
                          Enable {activeLandingLabel}
                        </label>
                        <div className="form-check form-switch m-0">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            id={`toggle-${landingTab}`}
                            checked={landingSec.status === 1}
                            onChange={(e) => patchSectionStatus(landingTab, "landing-page-setting", e.target.checked ? 1 : 0)}
                          />
                        </div>
                      </div>

                      {landingSec.status === 1 && (
                        <div className="p-3 rounded border bg-body-tertiary mb-3">
                          {/* SECTION 1 — Home Slider */}
                          {landingTab === "section_1" && (
                            <div className="row g-3">
                              <div className="col-12">
                                <label className="form-label small fw-semibold">
                                  Title <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  placeholder="Title"
                                  value={String(landingSec.value.title || "")}
                                  onChange={(e) => patchSectionValue("section_1", "landing-page-setting", "title", e.target.value)}
                                />
                              </div>
                              <div className="col-12">
                                <div className="form-control d-flex align-items-center justify-content-between py-2 px-3">
                                  <label htmlFor="enable_search" className="mb-0 small fw-semibold">
                                    Enable Search
                                  </label>
                                  <div className="form-check form-switch m-0">
                                    <input
                                      type="checkbox"
                                      id="enable_search"
                                      className="form-check-input"
                                      checked={isOn(landingSec.value.enable_search)}
                                      onChange={(e) =>
                                        patchSectionValue("section_1", "landing-page-setting", "enable_search", e.target.checked ? "on" : "off")
                                      }
                                    />
                                  </div>
                                </div>
                              </div>
                              <div className="col-12">
                                <SearchableMultiSelect
                                  label="Instant Link"
                                  items={[
                                    { value: "doctors", label: "Doctor" },
                                    { value: "services", label: "Service" },
                                    { value: "clinics", label: "Clinic" },
                                  ]}
                                  selectedValues={
                                    Array.isArray(landingSec.value.instant_link)
                                      ? landingSec.value.instant_link.map(String)
                                      : []
                                  }
                                  onChange={(next) =>
                                    patchSectionValue("section_1", "landing-page-setting", "instant_link", next)
                                  }
                                />
                              </div>
                              <div className="col-12">
                                <div className="form-control d-flex align-items-center justify-content-between py-2 px-3">
                                  <label htmlFor="enable_quick_booking" className="mb-0 small fw-semibold">
                                    Enable Quick Booking
                                  </label>
                                  <div className="form-check form-switch m-0">
                                    <input
                                      type="checkbox"
                                      id="enable_quick_booking"
                                      className="form-check-input"
                                      checked={isOn(landingSec.value.enable_quick_booking)}
                                      onChange={(e) =>
                                        patchSectionValue("section_1", "landing-page-setting", "enable_quick_booking", e.target.checked ? "on" : "off")
                                      }
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* SECTION 2 — Popular Categories */}
                          {landingTab === "section_2" && (
                            <div className="row g-3">
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Title <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.title || "")}
                                  onChange={(e) => patchSectionValue("section_2", "landing-page-setting", "title", e.target.value)}
                                />
                              </div>
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Subtitle <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.subtitle || "")}
                                  onChange={(e) => patchSectionValue("section_2", "landing-page-setting", "subtitle", e.target.value)}
                                />
                              </div>
                              <div className="col-12">
                                <SearchableMultiSelect
                                  label="Select Category"
                                  required
                                  hint="Only featured categories are recommended; max 8"
                                  maxItems={8}
                                  items={options.categories.map((c) => ({
                                    value: String(c.id),
                                    label: c.featured ? `${c.name} ★` : c.name,
                                  }))}
                                  selectedValues={
                                    Array.isArray(landingSec.value.category_id)
                                      ? landingSec.value.category_id.map(String)
                                      : []
                                  }
                                  onChange={(next) =>
                                    patchSectionValue("section_2", "landing-page-setting", "category_id", next)
                                  }
                                />
                              </div>
                            </div>
                          )}

                          {/* SECTION 3 — Our Popular Services */}
                          {landingTab === "section_3" && (
                            <div className="row g-3">
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Title <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.title || "")}
                                  onChange={(e) => patchSectionValue("section_3", "landing-page-setting", "title", e.target.value)}
                                />
                              </div>
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Subtitle <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.subtitle || "")}
                                  onChange={(e) => patchSectionValue("section_3", "landing-page-setting", "subtitle", e.target.value)}
                                />
                              </div>
                              <div className="col-12">
                                <SearchableMultiSelect
                                  label="Select Service"
                                  required
                                  maxItems={8}
                                  items={options.services.map((s) => ({
                                    value: String(s.id),
                                    label: s.name,
                                  }))}
                                  selectedValues={
                                    Array.isArray(landingSec.value.service_id)
                                      ? landingSec.value.service_id.map(String)
                                      : []
                                  }
                                  onChange={(next) =>
                                    patchSectionValue("section_3", "landing-page-setting", "service_id", next)
                                  }
                                />
                              </div>
                            </div>
                          )}

                          {/* SECTION 4 — App section */}
                          {landingTab === "section_4" && (
                            <div className="row g-3">
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Title <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.title || "")}
                                  onChange={(e) => patchSectionValue("section_4", "landing-page-setting", "title", e.target.value)}
                                />
                              </div>
                              {(
                                [
                                  { field: "main_image" as const, label: "Main Image", fallback: "/img/frontend/app-images.png" },
                                  { field: "google_play" as const, label: "Google Image", fallback: "/img/frontend/android-btn.png" },
                                  { field: "app_store" as const, label: "App Store", fallback: "/img/frontend/ios-btn.png" },
                                ]
                              ).map((imgSpec) => {
                                const curUrl = String(landingSec.value[imgSpec.field] || "");
                                return (
                                  <div className="col-md-6" key={imgSpec.field}>
                                    <label className="form-label small fw-semibold">{imgSpec.label}</label>
                                    <div className="d-flex align-items-center gap-3 p-2 border rounded bg-body">
                                      <img
                                        src={curUrl || imgSpec.fallback}
                                        alt={imgSpec.label}
                                        width={76}
                                        height={56}
                                        className="rounded object-fit-contain bg-body-tertiary flex-shrink-0"
                                      />
                                      <div className="flex-grow-1 min-w-0">
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="form-control form-control-sm"
                                          disabled={uploadingField === imgSpec.field}
                                          onChange={(e) => handleImageUpload(imgSpec.field, e.target.files?.[0] || null)}
                                        />
                                        {curUrl && (
                                          <button
                                            type="button"
                                            className="btn btn-link btn-sm text-danger p-0 mt-1"
                                            onClick={() => patchSectionValue("section_4", "landing-page-setting", imgSpec.field, "")}
                                          >
                                            Remove custom image
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                              <div className="col-12">
                                <label className="form-label small fw-semibold">Description</label>
                                <textarea
                                  rows={2}
                                  className="form-control"
                                  value={String(landingSec.value.description || "")}
                                  onChange={(e) => patchSectionValue("section_4", "landing-page-setting", "description", e.target.value)}
                                />
                              </div>
                            </div>
                          )}

                          {/* SECTION 5 — Clinic section */}
                          {landingTab === "section_5" && (
                            <div className="row g-3">
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Title <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.title || "")}
                                  onChange={(e) => patchSectionValue("section_5", "landing-page-setting", "title", e.target.value)}
                                />
                              </div>
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Subtitle <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.subtitle || "")}
                                  onChange={(e) => patchSectionValue("section_5", "landing-page-setting", "subtitle", e.target.value)}
                                />
                              </div>
                              <div className="col-12">
                                <SearchableMultiSelect
                                  label="Select Clinic"
                                  required
                                  maxItems={16}
                                  items={options.clinics.map((c) => ({
                                    value: String(c.id),
                                    label: c.name,
                                  }))}
                                  selectedValues={
                                    Array.isArray(landingSec.value.clinic_id)
                                      ? landingSec.value.clinic_id.map(String)
                                      : []
                                  }
                                  onChange={(next) =>
                                    patchSectionValue("section_5", "landing-page-setting", "clinic_id", next)
                                  }
                                />
                              </div>
                            </div>
                          )}

                          {/* SECTION 6 — Doctor section */}
                          {landingTab === "section_6" && (
                            <div className="row g-3">
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Title <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.title || "")}
                                  onChange={(e) => patchSectionValue("section_6", "landing-page-setting", "title", e.target.value)}
                                />
                              </div>
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Subtitle <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.subtitle || "")}
                                  onChange={(e) => patchSectionValue("section_6", "landing-page-setting", "subtitle", e.target.value)}
                                />
                              </div>
                              <div className="col-12">
                                <SearchableMultiSelect
                                  label="Select Doctor"
                                  required
                                  maxItems={16}
                                  items={options.doctors.map((d) => ({
                                    value: String(d.id),
                                    label: d.name,
                                  }))}
                                  selectedValues={
                                    Array.isArray(landingSec.value.doctor_id)
                                      ? landingSec.value.doctor_id.map(String)
                                      : []
                                  }
                                  onChange={(next) =>
                                    patchSectionValue("section_6", "landing-page-setting", "doctor_id", next)
                                  }
                                />
                              </div>
                            </div>
                          )}

                          {/* SECTION 7 — FAQ Section */}
                          {landingTab === "section_7" && (
                            <div className="row g-3">
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Title <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.title || "")}
                                  onChange={(e) => patchSectionValue("section_7", "landing-page-setting", "title", e.target.value)}
                                />
                              </div>
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Subtitle <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.subtitle || "")}
                                  onChange={(e) => patchSectionValue("section_7", "landing-page-setting", "subtitle", e.target.value)}
                                />
                              </div>
                              <div className="col-12">
                                <label className="form-label small fw-semibold">
                                  Description <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.description || "")}
                                  onChange={(e) => patchSectionValue("section_7", "landing-page-setting", "description", e.target.value)}
                                />
                              </div>
                            </div>
                          )}

                          {/* SECTION 8 — Rating Section (PHP has master toggle only) */}
                          {landingTab === "section_8" && (
                            <p className="text-muted small mb-0">
                              Displays verified patient reviews carousel on the public homepage. Toggle visibility above and click Save.
                            </p>
                          )}

                          {/* SECTION 9 — Blog Section */}
                          {landingTab === "section_9" && (
                            <div className="row g-3">
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Title <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.title || "")}
                                  onChange={(e) => patchSectionValue("section_9", "landing-page-setting", "title", e.target.value)}
                                />
                              </div>
                              <div className="col-md-6">
                                <label className="form-label small fw-semibold">
                                  Subtitle <span className="text-danger">*</span>
                                </label>
                                <input
                                  type="text"
                                  className="form-control"
                                  required
                                  value={String(landingSec.value.subtitle || "")}
                                  onChange={(e) => patchSectionValue("section_9", "landing-page-setting", "subtitle", e.target.value)}
                                />
                              </div>
                              <div className="col-12">
                                <SearchableMultiSelect
                                  label="Select Blog"
                                  required
                                  items={options.blogs.map((b) => ({
                                    value: String(b.id),
                                    label: b.title,
                                  }))}
                                  selectedValues={
                                    Array.isArray(landingSec.value.blog_id)
                                      ? landingSec.value.blog_id.map(String)
                                      : []
                                  }
                                  onChange={(next) =>
                                    patchSectionValue("section_9", "landing-page-setting", "blog_id", next)
                                  }
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="d-flex justify-content-end pt-2">
                        <button type="submit" disabled={saving} className="btn btn-primary px-4">
                          <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save"}
                        </button>
                      </div>
                    </form>
                  </>
                )}

                {/* 2. HEADER MENU SETTINGS — exact PHP views/heder-menu-setting.blade.php */}
                {mainTab === "heder-menu-setting" && (
                  <form onSubmit={(e) => saveSection(e, "heder-menu-setting", "heder-menu-setting")}>
                    <div className="form-control d-flex align-items-center justify-content-between py-2 px-3 mb-3">
                      <label htmlFor="header_setting_master" className="mb-0 fw-semibold">
                        Enable Header Setting
                      </label>
                      <div className="form-check form-switch m-0">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          id="header_setting_master"
                          checked={headerSec.status === 1}
                          onChange={(e) => patchSectionStatus("heder-menu-setting", "heder-menu-setting", e.target.checked ? 1 : 0)}
                        />
                      </div>
                    </div>

                    {headerSec.status === 1 && (
                      <>
                        <div className="mb-3">
                          <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="small fw-semibold text-muted">
                              Navigation Links (Drag to Reorder)
                            </span>
                          </div>
                          <ul className="list-unstyled d-flex flex-column gap-2 mb-0">
                            {headerOrder.map((navKey, idx) => (
                              <li
                                key={navKey}
                                draggable
                                onDragStart={() => setDragKey(navKey)}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={() => onDropHeaderItem(navKey)}
                                className="form-control d-flex align-items-center justify-content-between py-2 px-3 cursor-move"
                              >
                                <div className="d-flex align-items-center gap-2">
                                  <i className="ph ph-dots-six-vertical text-muted" />
                                  <label htmlFor={`hdr-${navKey}`} className="mb-0 fw-medium">
                                    {HEADER_NAV_META[navKey]}
                                  </label>
                                </div>
                                <div className="d-flex align-items-center gap-2">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-link text-muted p-0"
                                    onClick={() => moveHeaderItem(idx, -1)}
                                    disabled={idx === 0}
                                    title="Move up"
                                  >
                                    <i className="ph ph-arrow-up" />
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-link text-muted p-0 me-2"
                                    onClick={() => moveHeaderItem(idx, 1)}
                                    disabled={idx === headerOrder.length - 1}
                                    title="Move down"
                                  >
                                    <i className="ph ph-arrow-down" />
                                  </button>
                                  <div className="form-check form-switch m-0">
                                      <input
                                        type="checkbox"
                                        id={`hdr-${navKey}`}
                                        className="form-check-input"
                                        checked={isOn(headerSec.value[navKey], true)}
                                        onChange={(e) =>
                                          patchSectionValue("heder-menu-setting", "heder-menu-setting", navKey, e.target.checked ? 1 : 0)
                                        }
                                      />
                                  </div>
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="p-3 rounded border bg-body-tertiary d-flex flex-column gap-2 mb-3">
                          <span className="small fw-semibold text-muted">Header Utilities</span>
                          {[
                            { key: "enable_search", label: "Enable Search" },
                            { key: "enable_language", label: "Enable Languages Setting" },
                            { key: "enable_darknight_mode", label: "Enable Dark/Night Mode" },
                          ].map((util) => (
                            <div
                              key={util.key}
                              className="form-control d-flex align-items-center justify-content-between py-2 px-3"
                            >
                              <label htmlFor={`hdr-util-${util.key}`} className="mb-0 small fw-medium">
                                {util.label}
                              </label>
                              <div className="form-check form-switch m-0">
                                <input
                                  type="checkbox"
                                  id={`hdr-util-${util.key}`}
                                  className="form-check-input"
                                  checked={isOn(headerSec.value[util.key], true)}
                                  onChange={(e) =>
                                    patchSectionValue("heder-menu-setting", "heder-menu-setting", util.key, e.target.checked ? 1 : 0)
                                  }
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    <div className="d-flex justify-content-end pt-2">
                      <button type="submit" disabled={saving} className="btn btn-primary px-4">
                        <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save"}
                      </button>
                    </div>
                  </form>
                )}

                {/* 3. FOOTER SETTINGS — exact PHP views/footer-setting.blade.php */}
                {mainTab === "footer-setting" && (
                  <form onSubmit={(e) => saveSection(e, "footer-setting", "footer-setting")}>
                    <div className="form-control d-flex align-items-center justify-content-between py-2 px-3 mb-3">
                      <label htmlFor="footer_setting_master" className="mb-0 fw-semibold">
                        Enable Footer Setting
                      </label>
                      <div className="form-check form-switch m-0">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          id="footer_setting_master"
                          checked={footerSec.status === 1}
                          onChange={(e) => patchSectionStatus("footer-setting", "footer-setting", e.target.checked ? 1 : 0)}
                        />
                      </div>
                    </div>

                    {footerSec.status === 1 && (
                      <div className="d-flex flex-column gap-3 mb-3">
                        <div className="form-control d-flex align-items-center justify-content-between py-2 px-3">
                          <label htmlFor="enable_quick_link" className="mb-0 small fw-semibold">
                            Enable Quick Link
                          </label>
                          <div className="form-check form-switch m-0">
                            <input
                              type="checkbox"
                              id="enable_quick_link"
                              className="form-check-input"
                              checked={isOn(footerSec.value.enable_quick_link, true)}
                              onChange={(e) =>
                                patchSectionValue("footer-setting", "footer-setting", "enable_quick_link", e.target.checked ? 1 : 0)
                              }
                            />
                          </div>
                        </div>

                        <div className="form-control d-flex align-items-center justify-content-between py-2 px-3">
                          <label htmlFor="enable_top_category" className="mb-0 small fw-semibold">
                            Enable Top Categories
                          </label>
                          <div className="form-check form-switch m-0">
                            <input
                              type="checkbox"
                              id="enable_top_category"
                              className="form-check-input"
                              checked={isOn(footerSec.value.enable_top_category, true)}
                              onChange={(e) =>
                                patchSectionValue("footer-setting", "footer-setting", "enable_top_category", e.target.checked ? 1 : 0)
                              }
                            />
                          </div>
                        </div>

                        {isOn(footerSec.value.enable_top_category, true) && (
                          <div className="p-3 rounded border bg-body-tertiary">
                            <SearchableMultiSelect
                              label="Select Category"
                              required
                              maxItems={6}
                              items={options.categories.map((c) => ({
                                value: String(c.id),
                                label: c.name,
                              }))}
                              selectedValues={
                                Array.isArray(footerSec.value.category_id)
                                  ? footerSec.value.category_id.map(String)
                                  : []
                              }
                              onChange={(next) =>
                                patchSectionValue("footer-setting", "footer-setting", "category_id", next)
                              }
                            />
                          </div>
                        )}

                        <div className="form-control d-flex align-items-center justify-content-between py-2 px-3">
                          <label htmlFor="enable_top_service" className="mb-0 small fw-semibold">
                            Enable Top Services
                          </label>
                          <div className="form-check form-switch m-0">
                            <input
                              type="checkbox"
                              id="enable_top_service"
                              className="form-check-input"
                              checked={isOn(footerSec.value.enable_top_service, true)}
                              onChange={(e) =>
                                patchSectionValue("footer-setting", "footer-setting", "enable_top_service", e.target.checked ? 1 : 0)
                              }
                            />
                          </div>
                        </div>

                        {isOn(footerSec.value.enable_top_service, true) && (
                          <div className="p-3 rounded border bg-body-tertiary">
                            <SearchableMultiSelect
                              label="Select Service"
                              required
                              maxItems={6}
                              items={options.services.map((s) => ({
                                value: String(s.id),
                                label: s.name,
                              }))}
                              selectedValues={
                                Array.isArray(footerSec.value.service_id)
                                  ? footerSec.value.service_id.map(String)
                                  : []
                              }
                              onChange={(next) =>
                                patchSectionValue("footer-setting", "footer-setting", "service_id", next)
                              }
                            />
                          </div>
                        )}
                      </div>
                    )}

                    <div className="d-flex justify-content-end pt-2">
                      <button type="submit" disabled={saving} className="btn btn-primary px-4">
                        <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FrontendSettingPage() {
  return (
    <Suspense fallback={<div className="text-center py-5"><div className="spinner-border text-primary" /></div>}>
      <FrontendSettingContent />
    </Suspense>
  );
}

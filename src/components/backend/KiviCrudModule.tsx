"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import Swal from "sweetalert2";
import { useApp } from "@/components/providers/AppProvider";
import { RESOURCE_PERMISSIONS } from "@/lib/rbac-shared";
import { LocationPickerMap } from "@/components/common/LocationPickerMap";
import { SortableTh } from "@/components/backend/SortableTh";
import type { SortDirection } from "@/lib/table-sort";
import {
  clearClientSelectResourcesCache,
  clearSwrClientCache,
  fetchCachedSelectResources,
  getSwrClientCache,
  setSwrClientCache,
} from "@/lib/client-select-cache";

export interface CrudColumn {
  key: string;
  label: string;
  type?: "text" | "status" | "badge" | "currency" | "date" | "boolean";
  sortable?: boolean;
  sortKey?: string;
  render?: (
    row: Record<string, unknown>,
    helpers?: {
      isExpanded: boolean;
      toggleExpand: () => void;
      openEdit: (r: Record<string, unknown>) => void;
      openCreateWithPreset: (preset: Record<string, unknown>) => void;
      reload: () => void;
    }
  ) => React.ReactNode;
}

export interface CrudRadioCardOption {
  value: string | number;
  title: string;
  badge?: string;
  description: string;
  icon?: string;
}

export type CrudDynamicOptionsMap = Record<
  string,
  Array<{ value: string | number; label: string; raw?: Record<string, unknown> }>
>;

export interface CrudField {
  name: string;
  label: string | ((formState: Record<string, unknown>) => string);
  type?: "text" | "email" | "password" | "number" | "textarea" | "select" | "multiselect" | "date" | "checkbox" | "file" | "radio_cards" | "custom" | "location_map";
  required?: boolean;
  requiredWhen?: (formState: Record<string, unknown>) => boolean;
  visibleWhen?: (formState: Record<string, unknown>) => boolean;
  options?: Array<{ value: string | number; label: string; raw?: Record<string, unknown> }>;
  radioCards?: CrudRadioCardOption[];
  optionsResource?: string; // Dynamic fetch from /api/backend/select-options
  dynamicOptionsResource?: (formState: Record<string, unknown>) => string;
  extraOptionsResources?: string[];
  filterSelfId?: boolean;
  filePreviewStyle?: "default" | "circle" | "banner";
  optionLabelKey?: string;
  optionValueKey?: string;
  dependsOn?: string; // Field name in formState that filters options
  filterKey?: string; // Property key on raw option record compared against formState[dependsOn]
  defaultValue?: string | number | Array<string | number>;
  placeholder?: string;
  col?: string; // e.g., 'col-md-6'
  sectionTitle?: string;
  sectionSubtitle?: string;
  countryField?: string;
  stateField?: string;
  cityField?: string;
  pincodeField?: string;
  latField?: string;
  lngField?: string;
  mapHeight?: number;
  helpText?: string | ((formState: Record<string, unknown>, dynamicOptions: CrudDynamicOptionsMap) => React.ReactNode);
  renderCustom?: (
    formState: Record<string, unknown>,
    setFormState: React.Dispatch<React.SetStateAction<Record<string, unknown>>>,
    dynamicOptions: CrudDynamicOptionsMap
  ) => React.ReactNode;
  onValueChange?: (
    value: unknown,
    prevState: Record<string, unknown>
  ) => Record<string, unknown>;
}

export interface CrudAdvanceFilterField {
  name: string;
  label: string;
  type?: "select" | "text" | "date" | "number";
  options?: Array<{ value: string | number; label: string; raw?: Record<string, unknown> }>;
  optionsResource?: string;
  optionLabelKey?: string;
  dependsOn?: string;
  filterKey?: string;
  placeholder?: string;
}

export interface ExtraRowAction {
  label: string;
  icon: string;
  className?: string;
  href?: (row: Record<string, unknown>) => string;
  onClick?: (
    row: Record<string, unknown>,
    reload: () => void,
    helpers?: {
      openCreateWithPreset: (preset: Record<string, unknown>) => void;
      openEdit: (r: Record<string, unknown>) => void;
    }
  ) => void;
}

function formatOptionLabel(item: Record<string, unknown>, field: CrudField): string {
  if (
    field.optionsResource === "doctor-commissions" ||
    field.optionsResource === "pharma-commissions" ||
    field.optionsResource === "commissions"
  ) {
    const baseTitle = String(item[field.optionLabelKey || "title"] || item.title || item.name || `#${item.id}`);
    if (item.commission_value !== undefined && !/[%₦]/.test(baseTitle)) {
      const valStr =
        String(item.commission_type || "percentage") === "fixed"
          ? `₦${Number(item.commission_value || 0).toLocaleString("en-NG")}`
          : `${Number(item.commission_value || 0)}%`;
      return `${baseTitle} (${valStr})`;
    }
    return baseTitle;
  }
  if (field.optionLabelKey && item[field.optionLabelKey]) {
    return String(item[field.optionLabelKey]);
  }
  if (field.optionsResource === "customers" || field.optionsResource === "multivendors" || field.optionsResource === "receptionists" || field.optionsResource === "pharma") {
    const name = `${item.first_name || ""} ${item.last_name || ""}`.trim();
    return name ? `${name}${item.email ? ` (${String(item.email)})` : ""}` : String(item.email || `#${item.id}`);
  }
  if (field.optionsResource === "doctors") {
    const name = `${item.first_name || ""} ${item.last_name || ""}`.trim();
    return name ? `Dr. ${name}${item.email ? ` (${String(item.email)})` : ""}` : `Doctor #${item.id}`;
  }
  if (field.optionsResource === "encounters") {
    const pat = item.patient_name ? ` — ${String(item.patient_name)}` : "";
    const dt = item.encounter_date ? ` (${String(item.encounter_date)})` : "";
    return `Encounter #${item.id}${pat}${dt}`;
  }
  if (field.optionsResource === "suppliers") {
    const name = `${item.first_name || ""} ${item.last_name || ""}`.trim();
    return name || String(item.email || `Supplier #${item.id}`);
  }
  if (item.first_name) {
    return `${item.first_name} ${item.last_name || ""}`.trim();
  }
  if (item.bed) {
    const cl = item.clinic_name ? ` — ${String(item.clinic_name)}` : "";
    return `${String(item.bed)}${cl}`;
  }
  return String(item.name || item.title || item.type || `#${item.id}`);
}

export function KiviCrudModule({
  resource,
  title,
  subtitle,
  columns,
  fields,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  canExport = true,
  showStatusFilter = true,
  extraActions = [],
  advanceFilters = [],
  quickFilterSelects = [],
  expandRowRender,
  defaultSort,
  headerExtra,
  drawerWidth = 540,
}: {
  resource: string;
  title: string;
  subtitle?: string;
  columns: CrudColumn[];
  fields: CrudField[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canExport?: boolean;
  showStatusFilter?: boolean;
  extraActions?: ExtraRowAction[];
  advanceFilters?: CrudAdvanceFilterField[];
  quickFilterSelects?: Array<{
    name: string;
    label: string;
    options: Array<{ value: string; label: string }>;
  }>;
  expandRowRender?: (
    row: Record<string, unknown>,
    helpers: {
      openEdit: (r: Record<string, unknown>) => void;
      openCreateWithPreset: (preset: Record<string, unknown>) => void;
      reload: () => void;
    }
  ) => React.ReactNode;
  defaultSort?: { key: string; dir: "asc" | "desc" };
  headerExtra?: React.ReactNode;
  drawerWidth?: number;
}) {
  const { user, hasPermission } = useApp();
  const permSpec = RESOURCE_PERMISSIONS[resource];
  const effectiveCanCreate = canCreate && (!permSpec?.add || hasPermission(permSpec.add));
  const effectiveCanEdit = canEdit && (!permSpec?.edit || hasPermission(permSpec.edit));
  const effectiveCanDelete = canDelete && (!permSpec?.delete || hasPermission(permSpec.delete));

  const [mounted, setMounted] = useState(false);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [quickFilters, setQuickFilters] = useState<Record<string, string>>({});
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<Record<string, string>>({});
  const [appliedFilters, setAppliedFilters] = useState<Record<string, string>>({});
  const [sortBy, setSortBy] = useState(defaultSort?.key || "");
  const [sortDir, setSortDir] = useState<SortDirection>(defaultSort?.dir || "");
  const [expandedRowIds, setExpandedRowIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  // Offcanvas state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(null);
  const [formState, setFormState] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [dynamicOptions, setDynamicOptions] = useState<CrudDynamicOptionsMap>({});
  const [resourceOptionsByRes, setResourceOptionsByRes] = useState<CrudDynamicOptionsMap>({});
  const [loadingFields, setLoadingFields] = useState<Record<string, boolean>>({});
  const fetchedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setMounted(true);
  }, []);

  const buildFilterQueryParams = useCallback(
    (includePaging = true) => {
      const qs = new URLSearchParams();
      if (includePaging) {
        qs.set("page", String(page));
        qs.set("limit", String(perPage));
      }
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter !== "") qs.set("status", statusFilter);
      if (sortBy && sortDir) {
        qs.set("sortBy", sortBy);
        qs.set("sortDir", sortDir);
      }
      for (const [k, v] of Object.entries(quickFilters)) {
        if (v !== "" && v !== undefined) qs.set(k, v);
      }
      for (const [k, v] of Object.entries(appliedFilters)) {
        if (v !== "" && v !== undefined) qs.set(k, v);
      }
      return qs;
    },
    [page, perPage, search, statusFilter, sortBy, sortDir, quickFilters, appliedFilters]
  );

  const loadData = useCallback(async (forceFresh = false) => {
    const qs = buildFilterQueryParams(true);
    const swrKey = `crud:${user?.id || 0}:${resource}:${qs.toString()}`;
    const cached = !forceFresh
      ? getSwrClientCache<{ rows: Array<Record<string, unknown>>; total: number; pages: number }>(swrKey)
      : null;
    if (cached) {
      setRows(cached.rows);
      setTotal(cached.total);
      setPages(cached.pages);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/backend/crud/${resource}?${qs.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      const d = await res.json();
      if (d.status) {
        const nextTotal = d.pagination?.total || 0;
        const nextPages = Math.max(1, d.pagination?.pages || 1);
        setRows(d.data || []);
        setTotal(nextTotal);
        setPages(nextPages);
        setSwrClientCache(swrKey, { rows: d.data || [], total: nextTotal, pages: nextPages }, 15_000);
      } else {
        toast.error(d.message || `Failed to load ${title.toLowerCase()}.`);
      }
    } catch {
      if (!cached) {
        toast.error(`Network error loading ${title.toLowerCase()}.`);
      }
    } finally {
      setLoading(false);
    }
  }, [resource, title, buildFilterQueryParams, user?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Stable field & filter resource signature so drawer opens load all selects reliably without loops
  const dynamicFieldSpecs = [
    ...fields.map((f) => `${f.name}:${f.optionsResource || ""}:${(f.extraOptionsResources || []).join("+")}`),
    ...advanceFilters.map((af) => `af_${af.name}:${af.optionsResource || ""}`),
  ].join("|");

  const loadDynamicSelects = useCallback(async () => {
    const fieldSpecs: Array<{
      storeKey: string;
      resName: string;
      fieldObj: CrudField;
      isFilter?: boolean;
    }> = [];

    for (const f of fields) {
      if (f.optionsResource) {
        fieldSpecs.push({ storeKey: f.name, resName: f.optionsResource, fieldObj: f });
      }
      for (const extraRes of f.extraOptionsResources || []) {
        fieldSpecs.push({
          storeKey: `${f.name}__${extraRes}`,
          resName: extraRes,
          fieldObj: { ...f, optionsResource: extraRes },
        });
      }
    }
    for (const af of advanceFilters) {
      if (af.optionsResource) {
        fieldSpecs.push({
          storeKey: `af_${af.name}`,
          resName: af.optionsResource,
          fieldObj: {
            name: af.name,
            label: af.label,
            optionsResource: af.optionsResource,
            optionLabelKey: af.optionLabelKey,
          },
          isFilter: true,
        });
      }
    }

    const pending = fieldSpecs.filter((s) => !fetchedKeysRef.current.has(`${s.storeKey}:${s.resName}`));
    if (pending.length === 0) return;

    const resourceNames = Array.from(new Set(pending.map((s) => s.resName)));
    const loadingPatch: Record<string, boolean> = {};
    for (const s of pending) {
      fetchedKeysRef.current.add(`${s.storeKey}:${s.resName}`);
      loadingPatch[s.storeKey] = true;
    }
    setLoadingFields((prev) => ({ ...prev, ...loadingPatch }));

    try {
      const dataByRes = await fetchCachedSelectResources(resourceNames, user?.id || "anon");
      const nextOpts: CrudDynamicOptionsMap = {};
      const nextByRes: CrudDynamicOptionsMap = {};
      for (const s of pending) {
        const rawList = dataByRes[s.resName] || [];
        const mapped = rawList.map((item) => ({
          value:
            s.fieldObj.optionValueKey && item[s.fieldObj.optionValueKey] !== undefined
              ? String(item[s.fieldObj.optionValueKey])
              : Number(item.id),
          label: formatOptionLabel(item, s.fieldObj),
          raw: item,
        }));
        nextOpts[s.storeKey] = mapped;
        nextByRes[s.resName] = mapped;
      }
      setDynamicOptions((prev) => ({ ...prev, ...nextOpts }));
      setResourceOptionsByRes((prev) => ({ ...prev, ...nextByRes }));
    } catch {
      for (const s of pending) fetchedKeysRef.current.delete(`${s.storeKey}:${s.resName}`);
    } finally {
      const donePatch: Record<string, boolean> = {};
      for (const s of pending) donePatch[s.storeKey] = false;
      setLoadingFields((prev) => ({ ...prev, ...donePatch }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dynamicFieldSpecs, user?.id]);

  // Pre-warm dynamic selects AFTER initial table rows settle, or immediately when drawer opens
  useEffect(() => {
    if (drawerOpen || filterDrawerOpen) {
      loadDynamicSelects();
      return;
    }
    const timer = window.setTimeout(() => {
      loadDynamicSelects();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [drawerOpen, filterDrawerOpen, loadDynamicSelects]);

  const openCreateWithPreset = useCallback(
    (preset: Record<string, unknown> = {}) => {
      setEditingRow(null);
      const defaults: Record<string, unknown> = {};
      for (const f of fields) {
        if (f.type === "custom") continue;
        defaults[f.name] = f.defaultValue ?? (f.type === "checkbox" ? 1 : f.type === "multiselect" ? [] : "");
        if (f.type === "location_map") {
          defaults[f.latField || "latitude"] = "";
          defaults[f.lngField || "longitude"] = "";
        }
      }
      setFormState({ ...defaults, ...preset });
      setDrawerOpen(true);
    },
    [fields]
  );

  const openCreate = () => openCreateWithPreset({});

  const openEdit = (row: Record<string, unknown>) => {
    setEditingRow(row);
    const initial: Record<string, unknown> = { id: row.id };
    for (const f of fields) {
      if (f.type === "custom") continue;
      if (f.type === "password") {
        initial[f.name] = "";
      } else if (f.type === "multiselect") {
        const val = row[f.name];
        initial[f.name] = Array.isArray(val) ? val : val ? [val] : [];
      } else {
        initial[f.name] = row[f.name] ?? f.defaultValue ?? "";
      }
      if (f.type === "location_map") {
        const ltKey = f.latField || "latitude";
        const lgKey = f.lngField || "longitude";
        initial[ltKey] = row[ltKey] ?? "";
        initial[lgKey] = row[lgKey] ?? "";
      }
    }
    setFormState(initial);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const method = editingRow ? "PUT" : "POST";
      const res = await fetch(`/api/backend/crud/${resource}`, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(editingRow ? { ...formState, id: editingRow.id } : formState),
      });
      const d = await res.json();
      if (!d.status) {
        toast.error(d.message || "Operation failed.");
        return;
      }
      toast.success(d.message || "Saved!");
      setDrawerOpen(false);
      clearSwrClientCache();
      clearClientSelectResourcesCache();
      fetchedKeysRef.current.clear();
      loadData(true);
    } catch {
      toast.error("Failed to save record.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (row: Record<string, unknown>) => {
    const next = Number(row.status) === 1 ? 0 : 1;
    const res = await fetch(`/api/backend/crud/${resource}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ _action: "toggle_status", id: row.id, status: next }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Status updated.");
      clearSwrClientCache();
      loadData(true);
    } else {
      toast.error(d.message || "Failed to update status.");
    }
  };

  const handleDelete = async (id: number) => {
    const result = await Swal.fire({
      title: "Are you sure?",
      text: "This record will be removed.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#5670CC",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, delete it!",
    });
    if (!result.isConfirmed) return;
    const res = await fetch(`/api/backend/crud/${resource}?id=${id}`, {
      method: "DELETE",
      credentials: "include",
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Deleted.");
      clearSwrClientCache();
      clearClientSelectResourcesCache();
      fetchedKeysRef.current.clear();
      loadData(true);
    } else {
      toast.error(d.message || "Delete failed.");
    }
  };

  const handleBulkApply = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    const payload =
      bulkAction === "delete"
        ? { _action: "bulk", bulk_type: "delete", ids: selectedIds }
        : { _action: "bulk", bulk_type: "change-status", status: bulkAction === "active" ? 1 : 0, ids: selectedIds };
    const res = await fetch(`/api/backend/crud/${resource}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      setSelectedIds([]);
      setBulkAction("");
      clearSwrClientCache();
      clearClientSelectResourcesCache();
      fetchedKeysRef.current.clear();
      loadData(true);
    } else {
      toast.error(d.message || "Bulk action failed.");
    }
  };

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? rows.map((r) => Number(r.id)) : []);
  };

  const handleFileUpload = async (fieldName: string, file: File | null) => {
    if (!file) return;
    setUploadingField(fieldName);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", resource || "uploads");
      const res = await fetch("/api/backend/upload", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const d = await res.json();
      if (d.status && d.url) {
        setFormState((prev) => ({ ...prev, [fieldName]: d.url }));
        toast.success("File uploaded!");
      } else {
        toast.error(d.message || "Upload failed.");
      }
    } catch {
      toast.error("File upload failed.");
    } finally {
      setUploadingField(null);
    }
  };

  const drawerNode =
    drawerOpen && mounted
      ? createPortal(
          <>
            <div
              className="react-offcanvas-backdrop"
              style={{ zIndex: 1085 }}
              onClick={() => setDrawerOpen(false)}
            />
            <div
              className="offcanvas offcanvas-end show"
              style={{ width: drawerWidth, maxWidth: "100vw", zIndex: 1090 }}
            >
              <div className="offcanvas-header border-bottom">
                <h5 className="offcanvas-title fw-semibold mb-0">
                  {editingRow ? `Edit ${title}` : `New ${title}`}
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close"
                />
              </div>
              <form onSubmit={handleSave} className="offcanvas-body d-flex flex-column">
                <div className="row g-3 flex-grow-1">
                  {fields.map((f) => {
                    if (f.visibleWhen && !f.visibleWhen(formState)) {
                      return null;
                    }
                    const dynamicResKey = f.dynamicOptionsResource
                      ? f.dynamicOptionsResource(formState)
                      : "";
                    const resolvedOptsBase = dynamicResKey
                      ? resourceOptionsByRes[dynamicResKey] || dynamicOptions[`${f.name}__${dynamicResKey}`] || []
                      : f.options || dynamicOptions[f.name] || [];
                    const baseOpts =
                      f.filterSelfId && editingRow?.id
                        ? resolvedOptsBase.filter((o) => String(o.value) !== String(editingRow.id))
                        : resolvedOptsBase;
                    const depVal = f.dependsOn ? formState[f.dependsOn] : undefined;
                    const opts =
                      f.dependsOn && f.filterKey && depVal !== undefined && depVal !== ""
                        ? baseOpts.filter(
                            (o) => !o.raw || String(o.raw[f.filterKey!] ?? "") === String(depVal)
                          )
                        : baseOpts;
                    const isFetching = Boolean(
                      loadingFields[f.name] || (dynamicResKey && loadingFields[`${f.name}__${dynamicResKey}`])
                    );
                    const isReq = Boolean(f.requiredWhen ? f.requiredWhen(formState) : f.required && !editingRow);
                    const fieldLabel = typeof f.label === "function" ? f.label(formState) : f.label;
                    const applyChange = (nextVal: unknown) => {
                      setFormState((prev) => {
                        const baseNext = { ...prev, [f.name]: nextVal };
                        return f.onValueChange ? f.onValueChange(nextVal, baseNext) : baseNext;
                      });
                    };
                    return (
                      <React.Fragment key={f.name}>
                        {f.sectionTitle && (
                          <div className="col-12 mt-3">
                            <div className="border-top pt-3">
                              <h6 className="fw-bold text-primary mb-0">{f.sectionTitle}</h6>
                              {f.sectionSubtitle && (
                                <small className="text-muted d-block mt-1">{f.sectionSubtitle}</small>
                              )}
                            </div>
                          </div>
                        )}
                        <div className={f.col || "col-12"}>
                          {f.type === "custom" && f.renderCustom ? (
                            f.renderCustom(formState, setFormState, dynamicOptions)
                          ) : f.type === "location_map" ? (
                            (() => {
                              const cKey = f.countryField || "country";
                              const sKey = f.stateField || "state";
                              const ctKey = f.cityField || "city";
                              const ltKey = f.latField || "latitude";
                              const lgKey = f.lngField || "longitude";
                              const pKey = f.pincodeField || "pincode";
                              const cName =
                                (dynamicOptions[cKey] || []).find((o) => String(o.value) === String(formState[cKey] || ""))?.label || "Nigeria";
                              const sName =
                                (dynamicOptions[sKey] || []).find((o) => String(o.value) === String(formState[sKey] || ""))?.label || "";
                              const ctName =
                                (dynamicOptions[ctKey] || []).find((o) => String(o.value) === String(formState[ctKey] || ""))?.label || "";
                              return (
                                <LocationPickerMap
                                  label={fieldLabel}
                                  required={isReq}
                                  placeholder={f.placeholder}
                                  height={f.mapHeight || 220}
                                  address={String(formState[f.name] ?? "")}
                                  latitude={formState[ltKey] as string | number | undefined}
                                  longitude={formState[lgKey] as string | number | undefined}
                                  countryName={cName}
                                  stateName={sName}
                                  cityName={ctName}
                                  onChangeLocation={(patch) => {
                                    setFormState((prev) => ({
                                      ...prev,
                                      ...(patch.address !== undefined ? { [f.name]: patch.address } : {}),
                                      ...(patch.latitude !== undefined ? { [ltKey]: patch.latitude } : {}),
                                      ...(patch.longitude !== undefined ? { [lgKey]: patch.longitude } : {}),
                                      ...(patch.pincode !== undefined && fields.some((x) => x.name === pKey)
                                        ? { [pKey]: patch.pincode }
                                        : {}),
                                      ...(patch.country_id && fields.some((x) => x.name === cKey)
                                        ? { [cKey]: String(patch.country_id) }
                                        : {}),
                                      ...(patch.state_id && fields.some((x) => x.name === sKey)
                                        ? { [sKey]: String(patch.state_id) }
                                        : {}),
                                      ...(patch.city_id && fields.some((x) => x.name === ctKey)
                                        ? { [ctKey]: String(patch.city_id) }
                                        : {}),
                                    }));
                                  }}
                                />
                              );
                            })()
                          ) : f.type === "checkbox" ? (
                            <div className="form-check form-switch mt-2">
                              <input
                                type="checkbox"
                                className="form-check-input"
                                id={`field-${f.name}`}
                                checked={Number(formState[f.name]) === 1}
                                onChange={(e) => applyChange(e.target.checked ? 1 : 0)}
                              />
                              <label className="form-check-label" htmlFor={`field-${f.name}`}>
                                {fieldLabel}
                              </label>
                              {f.helpText && (
                                <small className="text-muted d-block mt-1">
                                  {typeof f.helpText === "function" ? f.helpText(formState, dynamicOptions) : f.helpText}
                                </small>
                              )}
                            </div>
                          ) : f.type === "radio_cards" && f.radioCards ? (
                            <div>
                              <label className="form-label small fw-semibold mb-2">
                                {fieldLabel} {isReq && <span className="text-danger">*</span>}
                              </label>
                              <div className="d-flex flex-column gap-2">
                                {f.radioCards.map((card) => {
                                  const selected = String(formState[f.name] ?? f.defaultValue ?? "") === String(card.value);
                                  return (
                                    <label
                                      key={String(card.value)}
                                      className={`d-flex align-items-start gap-3 p-3 rounded-3 border cursor-pointer mb-0 transition ${
                                        selected
                                          ? "border-primary border-2 bg-primary-subtle bg-opacity-25"
                                          : "bg-body border"
                                      }`}
                                    >
                                      <input
                                        type="radio"
                                        name={`field-${f.name}`}
                                        className="form-check-input mt-1 flex-shrink-0"
                                        checked={selected}
                                        onChange={() => applyChange(card.value)}
                                      />
                                      <div className="flex-grow-1">
                                        <div className="d-flex flex-wrap align-items-center gap-2">
                                          {card.icon && <i className={`${card.icon} text-primary`} />}
                                          <span className="fw-semibold small text-body">{card.title}</span>
                                          {card.badge && (
                                            <span
                                              className={`badge ${
                                                selected ? "bg-primary text-white" : "bg-body-tertiary text-muted border"
                                              }`}
                                              style={{ fontSize: "0.68rem" }}
                                            >
                                              {card.badge}
                                            </span>
                                          )}
                                        </div>
                                        <small className="text-muted d-block mt-1 lh-sm">{card.description}</small>
                                      </div>
                                    </label>
                                  );
                                })}
                              </div>
                              {f.helpText && (
                                <small className="text-muted d-block mt-2">
                                  {typeof f.helpText === "function" ? f.helpText(formState, dynamicOptions) : f.helpText}
                                </small>
                              )}
                            </div>
                          ) : (
                            <>
                              <label className="form-label small fw-semibold">
                                {fieldLabel} {isReq && <span className="text-danger">*</span>}
                              </label>
                              {f.type === "textarea" ? (
                                <textarea
                                  className="form-control"
                                  rows={3}
                                  required={isReq}
                                  placeholder={f.placeholder}
                                  value={String(formState[f.name] ?? "")}
                                  onChange={(e) => applyChange(e.target.value)}
                                />
                              ) : f.type === "multiselect" ? (
                                <div className="border rounded p-2 bg-body-tertiary" style={{ maxHeight: 165, overflowY: "auto" }}>
                                  {isFetching ? (
                                    <small className="text-muted">Loading {fieldLabel}...</small>
                                  ) : opts.length === 0 ? (
                                    <small className="text-muted">No options available.</small>
                                  ) : (
                                    <div className="d-flex flex-column gap-1">
                                      {opts.map((o) => {
                                        const curArr = Array.isArray(formState[f.name]) ? (formState[f.name] as Array<string | number>) : [];
                                        const isSelected = curArr.map(String).includes(String(o.value));
                                        return (
                                          <label
                                            key={String(o.value)}
                                            className="d-flex align-items-center gap-2 small px-2 py-1 rounded cursor-pointer mb-0"
                                          >
                                            <input
                                              type="checkbox"
                                              className="form-check-input mt-0"
                                              checked={isSelected}
                                              onChange={(e) => {
                                                const next = e.target.checked
                                                  ? [...curArr.filter((v) => String(v) !== String(o.value)), o.value]
                                                  : curArr.filter((v) => String(v) !== String(o.value));
                                                applyChange(next);
                                              }}
                                            />
                                            <span>{o.label}</span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              ) : f.type === "select" ? (
                                <select
                                  className="form-select"
                                  required={isReq}
                                  disabled={isFetching}
                                  value={String(formState[f.name] ?? "")}
                                  onChange={(e) => applyChange(e.target.value)}
                                >
                                  <option value="">
                                    {isFetching ? `Loading ${fieldLabel}...` : `Select ${fieldLabel}`}
                                  </option>
                                  {opts.map((o) => (
                                    <option key={String(o.value)} value={String(o.value)}>
                                      {o.label}
                                    </option>
                                  ))}
                                </select>
                              ) : f.type === "file" ? (
                                <div className="d-flex flex-column gap-2">
                                  {f.filePreviewStyle === "circle" ? (
                                    <div className="d-flex flex-column align-items-center p-3 border rounded-3 bg-body-tertiary">
                                      <div className="position-relative mb-2">
                                        {formState[f.name] ? (
                                          <img
                                            src={String(formState[f.name])}
                                            alt={fieldLabel}
                                            width={118}
                                            height={118}
                                            className="rounded-circle object-fit-cover border shadow-sm"
                                          />
                                        ) : (
                                          <div
                                            className="rounded-circle border d-flex align-items-center justify-content-center bg-body text-muted"
                                            style={{ width: 118, height: 118 }}
                                          >
                                            <i className="ph ph-image fs-1 opacity-50" />
                                          </div>
                                        )}
                                      </div>
                                      <div className="d-flex gap-2 align-items-center">
                                        <label className="btn btn-sm btn-primary mb-0 cursor-pointer">
                                          <i className="ph ph-upload-simple me-1" />
                                          {uploadingField === f.name ? "Uploading..." : "Upload Image"}
                                          <input
                                            type="file"
                                            accept="image/*"
                                            className="d-none"
                                            disabled={uploadingField === f.name}
                                            onChange={(e) => handleFileUpload(f.name, e.target.files?.[0] || null)}
                                          />
                                        </label>
                                        {Boolean(formState[f.name]) && (
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-outline-danger"
                                            onClick={() => applyChange("")}
                                          >
                                            Remove
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <>
                                      <div className="d-flex align-items-center gap-2">
                                        <input
                                          type="file"
                                          accept="image/*"
                                          className="form-control"
                                          disabled={uploadingField === f.name}
                                          onChange={(e) => handleFileUpload(f.name, e.target.files?.[0] || null)}
                                        />
                                        {Boolean(formState[f.name]) && (
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-outline-secondary"
                                            onClick={() => applyChange("")}
                                            title="Clear file"
                                          >
                                            <i className="ph ph-x" />
                                          </button>
                                        )}
                                      </div>
                                      {uploadingField === f.name && (
                                        <small className="text-primary">
                                          <span className="spinner-border spinner-border-sm me-1" /> Uploading...
                                        </small>
                                      )}
                                      {Boolean(formState[f.name]) && (
                                        <div className="d-flex align-items-center gap-2 p-2 border rounded">
                                          <img
                                            src={String(formState[f.name])}
                                            alt={fieldLabel}
                                            width={f.filePreviewStyle === "banner" ? 88 : 44}
                                            height={44}
                                            className="rounded object-fit-cover"
                                          />
                                          <small className="text-muted text-truncate">{String(formState[f.name])}</small>
                                        </div>
                                      )}
                                    </>
                                  )}
                                </div>
                              ) : (
                                <input
                                  type={f.type || "text"}
                                  className="form-control"
                                  required={isReq}
                                  placeholder={f.placeholder}
                                  value={String(formState[f.name] ?? "")}
                                  onChange={(e) => applyChange(e.target.value)}
                                />
                              )}
                              {f.helpText && (
                                <small className="text-muted d-block mt-1">
                                  {typeof f.helpText === "function" ? f.helpText(formState, dynamicOptions) : f.helpText}
                                </small>
                              )}
                            </>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
                <div className="pt-3 mt-4 border-top d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-light" onClick={() => setDrawerOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="btn btn-primary px-4">
                    {saving ? "Saving..." : "Save"}
                  </button>
                </div>
              </form>
            </div>
          </>,
          document.body
        )
      : null;

  const activeAdvanceCount = Object.values(appliedFilters).filter((v) => v !== "" && v !== undefined).length;
  const exportQuerySuffix = buildFilterQueryParams(false).toString();
  const handleColumnSort = (colKey: string) => {
    setPage(1);
    if (sortBy !== colKey) {
      setSortBy(colKey);
      setSortDir("asc");
    } else if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortBy("");
      setSortDir("");
    }
  };
  const toggleExpandRow = (id: number) => {
    setExpandedRowIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div>
      {/* Header Bar */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">{title}</h4>
          {subtitle && <p className="text-muted small mb-0">{subtitle}</p>}
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          {headerExtra}
          {canExport && (
            <>
              <a
                href={`/api/backend/crud/${resource}?export=csv${exportQuerySuffix ? `&${exportQuerySuffix}` : ""}`}
                className="btn btn-sm btn-primary-subtle"
              >
                <i className="ph ph-download-simple me-1" /> CSV
              </a>
              <a
                href={`/api/backend/crud/${resource}?export=xlsx${exportQuerySuffix ? `&${exportQuerySuffix}` : ""}`}
                className="btn btn-sm btn-primary-subtle"
              >
                <i className="ph ph-file-xls me-1" /> Excel
              </a>
            </>
          )}
          {advanceFilters.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDraftFilters({ ...appliedFilters });
                setFilterDrawerOpen(true);
              }}
              className={`btn btn-sm d-inline-flex align-items-center gap-1 ${
                activeAdvanceCount > 0 ? "btn-primary" : "btn-secondary"
              }`}
            >
              <i className="ph ph-funnel" />
              Advance Filter
              {activeAdvanceCount > 0 && (
                <span className="badge bg-white text-primary ms-1">{activeAdvanceCount}</span>
              )}
            </button>
          )}
          {effectiveCanCreate && (
            <button type="button" onClick={openCreate} className="btn btn-sm btn-primary">
              <i className="ph ph-plus-circle me-1" /> New
            </button>
          )}
        </div>
      </div>

      {/* DataTable Card */}
      <div className="card border-0 shadow-sm">
        <div className="card-header bg-transparent border-bottom py-3">
          <div className="row g-2 align-items-center">
            <div className="col-lg-3 col-md-4 d-flex gap-2">
              <select
                className="form-select form-select-sm"
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                disabled={selectedIds.length === 0 || (!effectiveCanEdit && !effectiveCanDelete)}
              >
                <option value="">Quick Action ({selectedIds.length})</option>
                {effectiveCanEdit && <option value="active">Set Active</option>}
                {effectiveCanEdit && <option value="inactive">Set Inactive</option>}
                {effectiveCanDelete && <option value="delete">Delete Selected</option>}
              </select>
              <button
                type="button"
                className={`btn btn-sm ${!bulkAction || selectedIds.length === 0 ? "btn-gray" : "btn-primary"}`}
                disabled={!bulkAction || selectedIds.length === 0}
                onClick={handleBulkApply}
              >
                Apply
              </button>
            </div>
            {showStatusFilter && (
              <div className="col-lg-2 col-md-3">
                <select
                  className="form-select form-select-sm"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All Status</option>
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </select>
              </div>
            )}
            {quickFilterSelects.map((qf) => (
              <div key={qf.name} className="col-lg-2 col-md-3">
                <select
                  className="form-select form-select-sm"
                  value={quickFilters[qf.name] || ""}
                  onChange={(e) => {
                    setQuickFilters((prev) => ({ ...prev, [qf.name]: e.target.value }));
                    setPage(1);
                  }}
                >
                  <option value="">{qf.label}</option>
                  {qf.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            <div className="col">
              <div className="input-group input-group-sm">
                <span className="input-group-text"><i className="ph ph-magnifying-glass" /></span>
                <input
                  type="text"
                  className="form-control"
                  placeholder={`Search ${title.toLowerCase()}...`}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </div>
          {activeAdvanceCount > 0 && (
            <div className="d-flex flex-wrap align-items-center gap-2 mt-2 pt-2 border-top">
              <span className="small text-muted fw-semibold">Active Filters:</span>
              {Object.entries(appliedFilters)
                .filter(([, v]) => v !== "")
                .map(([k, v]) => {
                  const spec = advanceFilters.find((af) => af.name === k);
                  const optLabel = (spec?.options || dynamicOptions[`af_${k}`] || []).find(
                    (o) => String(o.value) === String(v)
                  )?.label;
                  return (
                    <span
                      key={k}
                      className="badge bg-primary-subtle text-primary d-inline-flex align-items-center gap-1 px-2 py-1"
                    >
                      {spec?.label || k}: {optLabel || v}
                      <button
                        type="button"
                        className="btn-close"
                        style={{ width: 8, height: 8, filter: "none" }}
                        aria-label="Remove filter"
                        onClick={() => {
                          setAppliedFilters((prev) => ({ ...prev, [k]: "" }));
                          setPage(1);
                        }}
                      />
                    </span>
                  );
                })}
              <button
                type="button"
                className="btn btn-link btn-sm text-danger p-0 ms-1"
                onClick={() => {
                  setAppliedFilters({});
                  setPage(1);
                }}
              >
                Clear All
              </button>
            </div>
          )}
        </div>

        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th style={{ width: 38 }}>
                  <input
                    type="checkbox"
                    className="form-check-input"
                    checked={rows.length > 0 && selectedIds.length === rows.length}
                    onChange={(e) => toggleAll(e.target.checked)}
                  />
                </th>
                {columns.map((c) => (
                  <SortableTh
                    key={c.key}
                    sortKey={c.sortKey || c.key}
                    sortBy={sortBy}
                    sortDir={sortDir}
                    sortable={c.sortable !== false}
                    onSort={handleColumnSort}
                    label={c.label}
                  />
                ))}
                {(effectiveCanEdit || effectiveCanDelete || extraActions.length > 0) && (
                  <th className="text-end">Action</th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={columns.length + 2} className="text-center py-4">
                    <div className="spinner-border spinner-border-sm text-primary me-2" />
                    Loading...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 2} className="text-center py-5 text-muted">
                    No records found.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const id = Number(row.id);
                  const isExpanded = expandedRowIds.includes(id);
                  const expandedContent =
                    isExpanded && expandRowRender
                      ? expandRowRender(row, {
                          openEdit,
                          openCreateWithPreset,
                          reload: loadData,
                        })
                      : null;
                  return (
                    <React.Fragment key={id}>
                      <tr>
                        <td>
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={selectedIds.includes(id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)
                              )
                            }
                          />
                        </td>
                        {columns.map((c) => (
                          <td key={c.key}>
                            {c.render ? (
                              c.render(row, {
                                isExpanded,
                                toggleExpand: () => toggleExpandRow(id),
                                openEdit,
                                openCreateWithPreset,
                                reload: loadData,
                              })
                            ) : c.type === "status" ? (
                              <div className="form-check form-switch m-0">
                                <input
                                  type="checkbox"
                                  className="form-check-input cursor-pointer"
                                  checked={Number(row[c.key]) === 1}
                                  disabled={!effectiveCanEdit}
                                  onChange={() => handleToggleStatus(row)}
                                />
                              </div>
                            ) : c.type === "badge" ? (
                              <span className="badge bg-primary-subtle text-primary text-capitalize">
                                {String(row[c.key] ?? "-")}
                              </span>
                            ) : (
                              <span>{String(row[c.key] ?? "-")}</span>
                            )}
                          </td>
                        ))}
                        {(effectiveCanEdit || effectiveCanDelete || extraActions.length > 0) && (
                          <td className="text-end">
                            <div className="d-inline-flex gap-1">
                              {extraActions.map((act, idx) =>
                                act.href ? (
                                  <a
                                    key={idx}
                                    href={act.href(row)}
                                    className={`btn btn-sm ${act.className || "btn-outline-info"}`}
                                    title={act.label}
                                  >
                                    <i className={act.icon} />
                                  </a>
                                ) : (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() =>
                                      act.onClick?.(row, loadData, {
                                        openCreateWithPreset,
                                        openEdit,
                                      })
                                    }
                                    className={`btn btn-sm ${act.className || "btn-outline-info"}`}
                                    title={act.label}
                                  >
                                    <i className={act.icon} />
                                  </button>
                                )
                              )}
                              {effectiveCanEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEdit(row)}
                                  className="btn btn-sm btn-outline-primary"
                                  title="Edit"
                                >
                                  <i className="ph ph-pencil-simple" />
                                </button>
                              )}
                              {effectiveCanDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(id)}
                                  className="btn btn-sm btn-outline-danger"
                                  title="Delete"
                                >
                                  <i className="ph ph-trash" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                      {expandedContent && (
                        <tr>
                          <td colSpan={columns.length + 2} className="bg-body-tertiary p-3">
                            {expandedContent}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="card-footer bg-transparent d-flex flex-wrap justify-content-between align-items-center gap-2 py-3">
          <div className="d-flex align-items-center gap-2">
            <select
              aria-label="Entries per page"
              className="form-select form-select-sm w-auto"
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
            >
              {[10, 15, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
            <small className="text-muted">
              Showing {rows.length} of {total} entries (Page {page} of {pages})
            </small>
          </div>
          <div className="btn-group btn-group-sm">
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={page >= pages}
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {drawerNode}
      {filterDrawerOpen && mounted && advanceFilters.length > 0 &&
        createPortal(
          <>
            <div
              className="react-offcanvas-backdrop"
              style={{ zIndex: 1085 }}
              onClick={() => setFilterDrawerOpen(false)}
            />
            <div
              className="offcanvas offcanvas-end show"
              style={{ width: 400, maxWidth: "100vw", zIndex: 1090 }}
            >
              <div className="offcanvas-header border-bottom">
                <h5 className="offcanvas-title fw-semibold mb-0">
                  <i className="ph ph-funnel me-2 text-primary" />
                  Advanced Filter
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setFilterDrawerOpen(false)}
                  aria-label="Close"
                />
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedFilters({ ...draftFilters });
                  setPage(1);
                  setFilterDrawerOpen(false);
                }}
                className="offcanvas-body d-flex flex-column justify-content-between gap-3"
              >
                <div className="d-flex flex-column gap-3">
                  {advanceFilters.map((af) => {
                    const baseAfOpts = af.options || dynamicOptions[`af_${af.name}`] || [];
                    const depVal = af.dependsOn ? draftFilters[af.dependsOn] : "";
                    const opts =
                      af.dependsOn && af.filterKey && depVal
                        ? baseAfOpts.filter(
                            (o) => !o.raw || String(o.raw[af.filterKey!] ?? "") === String(depVal)
                          )
                        : baseAfOpts;
                    return (
                      <div key={af.name}>
                        <label className="form-label small fw-semibold mb-1">{af.label}</label>
                        {af.type === "select" || (!af.type && (af.optionsResource || af.options)) ? (
                          <select
                            className="form-select"
                            value={draftFilters[af.name] || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftFilters((prev) => {
                                const next = { ...prev, [af.name]: val };
                                // Reset dependent filter fields when parent filter changes
                                for (const child of advanceFilters) {
                                  if (child.dependsOn === af.name) next[child.name] = "";
                                }
                                return next;
                              });
                            }}
                          >
                            <option value="">All {af.label}</option>
                            {opts.map((o) => (
                              <option key={String(o.value)} value={String(o.value)}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type={af.type || "text"}
                            className="form-control"
                            placeholder={af.placeholder || `Filter by ${af.label.toLowerCase()}...`}
                            value={draftFilters[af.name] || ""}
                            onChange={(e) =>
                              setDraftFilters((prev) => ({ ...prev, [af.name]: e.target.value }))
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="pt-3 border-top d-flex justify-content-between gap-2">
                  <button
                    type="button"
                    className="btn btn-danger flex-fill"
                    onClick={() => {
                      setDraftFilters({});
                      setAppliedFilters({});
                      setStatusFilter("");
                      setQuickFilters({});
                      setSearch("");
                      setPage(1);
                      setFilterDrawerOpen(false);
                    }}
                  >
                    Reset
                  </button>
                  <button type="submit" className="btn btn-primary flex-fill">
                    Apply Filter
                  </button>
                </div>
              </form>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}

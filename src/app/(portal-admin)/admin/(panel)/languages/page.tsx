"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";
import ConfirmModal from "@/components/shared/ConfirmModal";

interface LangRow {
  _id?: string;
  name: string;
  code: string;
  dir: "ltr" | "rtl";
  status: boolean;
}

const PAGE_SIZE = 50;

export default function AdminLanguagesPage() {
  const { t } = useI18n();
  const [languages, setLanguages] = useState<LangRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Add modal
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [dir, setDir] = useState<"ltr" | "rtl">("ltr");
  const [submitting, setSubmitting] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState<LangRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editDir, setEditDir] = useState<"ltr" | "rtl">("ltr");

  // Import modal
  const [showImport, setShowImport] = useState(false);
  const [importCode, setImportCode] = useState("en");
  const [importFile, setImportFile] = useState<File | null>(null);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<LangRow | null>(null);

  // Keyword Info / Editor
  const [infoLang, setInfoLang] = useState<LangRow | null>(null);
  const [messagesMap, setMessagesMap] = useState<Record<string, string>>({});
  const [keySearch, setKeySearch] = useState("");
  const [page, setPage] = useState(1);
  const [rawMode, setRawMode] = useState(false);
  const [rawJson, setRawJson] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newVal, setNewVal] = useState("");
  const [savingKeys, setSavingKeys] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/languages");
      const json = await res.json();
      const list: LangRow[] = json?.data?.languages || [];
      setLanguages(list);
      if (list.length > 0 && !list.some((l) => l.code === importCode)) {
        setImportCode(list[0].code);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasDefault = languages.some((l) => Boolean(l.status));

  const handleAddLanguage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/languages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "create", name, code, dir }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Could not create language.");
        return;
      }
      toast.success(json?.message?.success?.[0] || "Language created successfully!");
      setName("");
      setCode("");
      setDir("ltr");
      setShowAdd(false);
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (lang: LangRow) => {
    setEditTarget(lang);
    setEditName(lang.name);
    setEditCode(lang.code);
    setEditDir(lang.dir);
  };

  const handleEditLanguage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget?._id) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/languages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "update",
          id: editTarget._id,
          name: editName,
          code: editCode,
          dir: editDir,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Could not update language.");
        return;
      }
      toast.success(json?.message?.success?.[0] || "Language updated successfully!");
      setEditTarget(null);
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetDefault = async (lang: LangRow) => {
    if (!lang._id) return;
    const res = await fetch("/api/admin/languages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "default", id: lang._id }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(json?.message?.success?.[0] || "Default language updated!");
      await load();
    } else {
      toast.error(json?.message?.error?.[0] || "Failed to update default language.");
    }
  };

  const handleDeleteLanguage = async () => {
    if (!deleteTarget?._id) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/languages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", id: deleteTarget._id }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Delete failed.");
        return;
      }
      toast.success(json?.message?.success?.[0] || "Language deleted successfully!");
      setDeleteTarget(null);
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) {
      toast.error("Please choose a .xlsx, .csv, or .json file.");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("language", importCode);
      fd.append("file", importFile);
      const res = await fetch("/api/admin/languages", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Import failed.");
        return;
      }
      toast.success(json?.message?.success?.[0] || "Language updated successfully!");
      setShowImport(false);
      setImportFile(null);
      if (infoLang?.code === importCode) {
        await openInfo(infoLang);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openInfo = async (lang: LangRow) => {
    const res = await fetch(`/api/admin/languages?code=${encodeURIComponent(lang.code)}`);
    const json = await res.json();
    const msgs: Record<string, string> = json?.data?.messages || {};
    const predefined: string[] = json?.data?.predefinedKeys || [];
    const combined: Record<string, string> = { ...msgs };
    for (const k of predefined) {
      if (!(k in combined)) combined[k] = "";
    }
    setInfoLang(lang);
    setMessagesMap(combined);
    setRawJson(JSON.stringify(combined, null, 2));
    setKeySearch("");
    setPage(1);
    setRawMode(false);
  };

  const filteredEntries = useMemo(() => {
    const q = keySearch.trim().toLowerCase();
    const entries = Object.entries(messagesMap);
    if (!q) return entries;
    return entries.filter(
      ([k, v]) => k.toLowerCase().includes(q) || String(v).toLowerCase().includes(q)
    );
  }, [messagesMap, keySearch]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const pagedEntries = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEntries.slice(start, start + PAGE_SIZE);
  }, [filteredEntries, page, totalPages]);

  const handleAddKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedKey = newKey.trim();
    if (!trimmedKey) return;
    setMessagesMap((prev) => ({ [trimmedKey]: newVal, ...prev }));
    setNewKey("");
    setNewVal("");
    setPage(1);
  };

  const saveTranslations = async () => {
    if (!infoLang) return;
    setSavingKeys(true);
    try {
      let payloadMessages = messagesMap;
      if (rawMode) {
        try {
          payloadMessages = JSON.parse(rawJson);
        } catch {
          toast.error("Invalid JSON format.");
          return;
        }
      }
      const res = await fetch("/api/admin/languages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "translations",
          code: infoLang.code,
          messages: payloadMessages,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Failed to save translations.");
        return;
      }
      toast.success(json?.message?.success?.[0] || `Saved translations for ${infoLang.name}!`);
      if (rawMode) {
        setMessagesMap(payloadMessages);
      } else {
        setRawJson(JSON.stringify(payloadMessages, null, 2));
      }
    } finally {
      setSavingKeys(false);
    }
  };

  // Keyword Info View (matching admin/sections/language/info.blade.php)
  if (infoLang) {
    return (
      <div className="table-area">
        <div className="table-wrapper">
          <div className="table-header flex-wrap gap-2">
            <div>
              <h5 className="title mb-0">
                {t("Language Information")} — {infoLang.name} ({infoLang.code.toUpperCase()})
              </h5>
              <small className="text-muted">
                {Object.keys(messagesMap).length} keys total
              </small>
            </div>
            <div className="table-btn-area d-flex flex-wrap gap-2">
              <a
                href={`/api/admin/languages-export?code=${encodeURIComponent(infoLang.code)}&format=xlsx`}
                className="btn--base py-2 px-3 bg--primary"
              >
                <i className="fas fa-file-excel me-1" /> {t("Download Excel")}
              </a>
              <a
                href={`/api/admin/languages-export?code=${encodeURIComponent(infoLang.code)}&format=json`}
                className="btn--base py-2 px-3 bg--info"
              >
                <i className="fas fa-download me-1" /> {t("Download JSON")}
              </a>
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() => {
                  if (!rawMode) setRawJson(JSON.stringify(messagesMap, null, 2));
                  setRawMode((v) => !v);
                }}
              >
                {rawMode ? "Table View" : "Raw JSON"}
              </button>
              <button
                type="button"
                className="btn--base py-2 px-3"
                disabled={savingKeys}
                onClick={saveTranslations}
              >
                <i className="fas fa-save me-1" /> {savingKeys ? "Saving..." : t("Save")}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setInfoLang(null)}
              >
                <i className="las la-arrow-left me-1" /> Back
              </button>
            </div>
          </div>

          {rawMode ? (
            <div className="p-3">
              <textarea
                className="form--control font-monospace"
                style={{ minHeight: "460px" }}
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
              />
            </div>
          ) : (
            <div className="p-3">
              <div className="row g-2 mb-3 align-items-end">
                <div className="col-md-5">
                  <label className="form-label small fw-semibold mb-1">
                    {t("Search Language Keys")}
                  </label>
                  <input
                    type="text"
                    className="form--control"
                    placeholder={`${t("Search")}...`}
                    value={keySearch}
                    onChange={(e) => {
                      setKeySearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <form onSubmit={handleAddKey} className="col-md-7 row g-2 m-0 align-items-end">
                  <div className="col-sm-5">
                    <label className="form-label small fw-semibold mb-1">New Key</label>
                    <input
                      type="text"
                      className="form--control"
                      placeholder="Key..."
                      value={newKey}
                      onChange={(e) => setNewKey(e.target.value)}
                    />
                  </div>
                  <div className="col-sm-5">
                    <label className="form-label small fw-semibold mb-1">Value ({infoLang.code})</label>
                    <input
                      type="text"
                      className="form--control"
                      placeholder="Translated value..."
                      value={newVal}
                      onChange={(e) => setNewVal(e.target.value)}
                    />
                  </div>
                  <div className="col-sm-2">
                    <button type="submit" className="btn--base w-100 py-2">
                      + Key
                    </button>
                  </div>
                </form>
              </div>

              <div className="table-responsive">
                <table className="custom-table two">
                  <thead>
                    <tr>
                      <th style={{ width: "44%" }}>Key</th>
                      <th>{infoLang.name}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedEntries.length === 0 ? (
                      <tr>
                        <td colSpan={2} className="text-center text-muted py-4">
                          {t("No Record Found!")}
                        </td>
                      </tr>
                    ) : (
                      pagedEntries.map(([k, val]) => (
                        <tr key={k}>
                          <td className="text-break small fw-medium">{k}</td>
                          <td>
                            <input
                              type="text"
                              className="form--control py-1"
                              dir={infoLang.dir}
                              value={val ?? ""}
                              onChange={(e) =>
                                setMessagesMap((prev) => ({
                                  ...prev,
                                  [k]: e.target.value,
                                }))
                              }
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="d-flex justify-content-between align-items-center mt-3">
                  <small className="text-muted">
                    Page {page} / {totalPages} ({filteredEntries.length} matching keys)
                  </small>
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="table-area">
      <div className="table-wrapper">
        {!loading && !hasDefault && (
          <div className="alert alert-warning mb-3">
            <i className="fas fa-exclamation-triangle me-2" />
            There is no default language in your system. System will automatically select English as a default language.
          </div>
        )}

        <div className="table-header flex-wrap gap-2">
          <h5 className="title mb-0">{t("Language Manager")}</h5>
          <div className="table-btn-area d-flex flex-wrap gap-2">
            <button
              type="button"
              className="btn--base py-2 px-4"
              onClick={() => setShowAdd((v) => !v)}
            >
              <i className="fas fa-plus me-1" /> {t("Add New")}
            </button>
            <button
              type="button"
              className="btn--base py-2 px-4 bg--info"
              onClick={() => setShowImport((v) => !v)}
            >
              <i className="fas fa-upload me-1" /> {t("Import")}
            </button>
            <a
              href="/api/admin/languages-export"
              className="btn--base py-2 px-4 bg--primary"
            >
              <i className="fas fa-download me-1" /> {t("Download")}
            </a>
          </div>
        </div>

        {/* Add Language Panel */}
        {showAdd && (
          <form onSubmit={handleAddLanguage} className="p-3 mb-4 border rounded bg-light">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="mb-0">{t("Add Language")}</h6>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => setShowAdd(false)}
              >
                {t("Cancel")}
              </button>
            </div>
            <div className="row g-3 align-items-end">
              <div className="col-md-4">
                <label className="form-label small fw-semibold">{t("Name")} *</label>
                <input
                  className="form--control"
                  required
                  placeholder="Write Here... (e.g. German)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">{t("Code")} *</label>
                <input
                  className="form--control"
                  required
                  placeholder="Write Here... (e.g. de)"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">{t("Direction")} *</label>
                <select
                  className="form--control"
                  value={dir}
                  onChange={(e) => setDir(e.target.value as "ltr" | "rtl")}
                >
                  <option value="ltr">LTR</option>
                  <option value="rtl">RTL</option>
                </select>
              </div>
              <div className="col-md-2">
                <button type="submit" className="btn--base w-100" disabled={submitting}>
                  {t("Add New")}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Import Language Panel */}
        {showImport && (
          <form onSubmit={handleImport} className="p-3 mb-4 border rounded bg-light">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="mb-0">{t("Import")}</h6>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => setShowImport(false)}
              >
                {t("Cancel")}
              </button>
            </div>
            <div className="row g-3 align-items-end">
              <div className="col-md-4">
                <label className="form-label small fw-semibold">{t("Languages")} *</label>
                <select
                  className="form--control"
                  value={importCode}
                  onChange={(e) => setImportCode(e.target.value)}
                >
                  {languages.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-5">
                <label className="form-label small fw-semibold">
                  {t("Language File (.xlsx, .csv, .json)")} *
                </label>
                <input
                  type="file"
                  accept=".csv,.xlsx,.json"
                  className="form--control"
                  style={{ height: "auto" }}
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  required
                />
              </div>
              <div className="col-md-3">
                <button type="submit" className="btn--base w-100" disabled={submitting}>
                  {t("Update")}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Edit Language Panel */}
        {editTarget && (
          <form onSubmit={handleEditLanguage} className="p-3 mb-4 border rounded bg-light">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h6 className="mb-0">
                {t("Edit Language")} — {editTarget.name}
              </h6>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => setEditTarget(null)}
              >
                {t("Cancel")}
              </button>
            </div>
            <div className="row g-3 align-items-end">
              <div className="col-md-4">
                <label className="form-label small fw-semibold">{t("Name")} *</label>
                <input
                  className="form--control"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">{t("Code")} *</label>
                <input
                  className="form--control"
                  required
                  disabled={editTarget.code === "en"}
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">{t("Direction")} *</label>
                <select
                  className="form--control"
                  value={editDir}
                  onChange={(e) => setEditDir(e.target.value as "ltr" | "rtl")}
                >
                  <option value="ltr">LTR</option>
                  <option value="rtl">RTL</option>
                </select>
              </div>
              <div className="col-md-2">
                <button type="submit" className="btn--base w-100" disabled={submitting}>
                  {t("Update")}
                </button>
              </div>
            </div>
          </form>
        )}

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t("Name")}</th>
                <th>{t("Code")}</th>
                <th>{t("Direction")}</th>
                <th>{t("Status")}</th>
                <th>{t("Action")}</th>
              </tr>
            </thead>
            <tbody>
              {languages.length === 0 && !loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-4 text-muted">
                    {t("No Record Found!")}
                  </td>
                </tr>
              ) : (
                languages.map((l) => (
                  <tr key={l._id || l.code}>
                    <td>{l.name}</td>
                    <td>{l.code}</td>
                    <td className="text-uppercase">{l.dir}</td>
                    <td>
                      {l.status ? (
                        <span className="badge badge--success">{t("Default")}</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => handleSetDefault(l)}
                        >
                          {t("Selectable")}
                        </button>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        title={t("Language Information")}
                        className="btn btn-sm btn-info text-white me-2"
                        onClick={() => openInfo(l)}
                      >
                        <i className="las la-info-circle" />
                      </button>
                      {l._id && (
                        <button
                          type="button"
                          title={t("Edit Language")}
                          className="btn btn-sm btn-primary me-2"
                          onClick={() => openEditModal(l)}
                        >
                          <i className="las la-pen" />
                        </button>
                      )}
                      {l.code !== "en" && l._id && (
                        <button
                          type="button"
                          title="Delete"
                          className="btn btn-sm btn-danger"
                          onClick={() => setDeleteTarget(l)}
                        >
                          <i className="las la-trash" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => {
          if (!o) setDeleteTarget(null);
        }}
        title="Delete Language"
        description={`Are you sure you want to delete ${deleteTarget?.name || ""}?`}
        confirmLabel="Delete"
        loading={submitting}
        onConfirm={handleDeleteLanguage}
      />
    </div>
  );
}

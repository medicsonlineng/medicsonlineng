"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";
import { SortableTh, useClientTableSort } from "@/components/backend/SortableTh";
import { useApp } from "@/components/providers/AppProvider";
import { CustomizationTab } from "@/components/backend/settings/CustomizationTab";
import { TelemedTab } from "@/components/backend/settings/TelemedTab";
import { MobileAppTab } from "@/components/backend/settings/MobileAppTab";
import {
  GeneralTab,
  ModuleSettingTab,
  MiscSettingTab,
  QuickBookingTab,
  InvoiceTab,
  CustomCodeTab,
} from "@/components/backend/settings/GeneralAndMiscTabs";
import {
  AppConfigTab,
  IntegrationTab,
  PaymentMethodTab,
  MailSettingTab,
  CancellationChargeTab,
  NotificationSettingTab,
} from "@/components/backend/settings/IntegrationPaymentTabs";

interface MenuItem {
  key: string;
  label: string;
  icon: string;
}

const SETTING_MENUS: MenuItem[] = [
  { key: "general", label: "Business Settings", icon: "ph-buildings" },
  { key: "module-setting", label: "Module Settings", icon: "ph-puzzle-piece" },
  { key: "misc-setting", label: "Misc Settings", icon: "ph-sliders" },
  { key: "quick-booking", label: "Quick Booking", icon: "ph-lightning" },
  { key: "invoice-setting", label: "Invoice Setting", icon: "ph-receipt" },
  { key: "custom-code", label: "Custom Code", icon: "ph-code" },
  { key: "mobile-app", label: "Mobile App & Splash", icon: "ph-device-mobile-camera" },
  { key: "app-configuration", label: "Other Settings", icon: "ph-device-mobile" },
  { key: "customization", label: "Customization", icon: "ph-palette" },
  { key: "mail-setting", label: "Mail Setting", icon: "ph-envelope-simple" },
  { key: "notification-setting", label: "Notification Setting", icon: "ph-bell" },
  { key: "integration", label: "Integration", icon: "ph-plugs-connected" },
  { key: "custom-fields", label: "Custom Fields", icon: "ph-list-plus" },
  { key: "currency-settings", label: "Currency Settings", icon: "ph-currency-ngn" },
  { key: "commission", label: "Commission", icon: "ph-percent" },
  { key: "payment-method", label: "Payment Method", icon: "ph-credit-card" },
  { key: "language-settings", label: "Language Settings", icon: "ph-translate" },
  { key: "telemed-service", label: "Telemed Service", icon: "ph-video-camera" },
  { key: "holiday", label: "Holiday", icon: "ph-calendar-x" },
  { key: "doctor-holiday", label: "Doctor Holiday", icon: "ph-calendar-minus" },
  { key: "bodychart-setting", label: "Body Chart Setting", icon: "ph-person" },
  { key: "cancellation-charge", label: "Cancellation Charge", icon: "ph-prohibit" },
  { key: "customform", label: "Custom Forms", icon: "ph-clipboard-text" },
];

export function SettingsWorkspace({ section = "general" }: { section?: string }) {
  const router = useRouter();
  const { refreshAuth } = useApp();
  const [activeTab, setActiveTab] = useState(
    SETTING_MENUS.some((m) => m.key === section) ? section : "general"
  );
  useEffect(() => {
    if (section && SETTING_MENUS.some((m) => m.key === section)) {
      setActiveTab(section);
    }
  }, [section]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [values, setValues] = useState<Record<string, string>>({});
  const [holidays, setHolidays] = useState<Array<Record<string, unknown>>>([]);
  const [doctorHolidays, setDoctorHolidays] = useState<Array<Record<string, unknown>>>([]);
  const [clinics, setClinics] = useState<Array<{ id: number; name: string }>>([]);
  const [doctors, setDoctors] = useState<Array<{ id: number; name: string }>>([]);
  const [languages, setLanguages] = useState<Array<Record<string, unknown>>>([]);
  const [bodychart, setBodychart] = useState<{
    theme_mode: string;
    Menubar_position: string;
    menu_items: string[];
    full_name: number;
    image_handling: string;
    default_width: number;
    default_height: number;
  }>({
    theme_mode: "whiteTheme",
    Menubar_position: "top",
    menu_items: ["crop", "flip", "rotate", "draw", "shape", "icon", "text", "mask"],
    full_name: 1,
    image_handling: "new_image",
    default_width: 760,
    default_height: 480,
  });
  const [bodychartTemplates, setBodychartTemplates] = useState<
    Array<{ id?: number; uniqueId: string; name: string; full_url: string; image_name: string; default: number }>
  >([]);
  const [uploadingBcTpl, setUploadingBcTpl] = useState<string | null>(null);

  const [newHoliday, setNewHoliday] = useState({
    clinic_id: "",
    date: "",
    start_time: "00:00",
    end_time: "23:59",
  });
  const [newDocHoliday, setNewDocHoliday] = useState({
    doctor_id: "",
    date: "",
    start_time: "00:00",
    end_time: "23:59",
  });
  const [newLang, setNewLang] = useState({
    language: "en",
    file: "messages",
    key: "",
    value: "",
  });

  const holidaySort = useClientTableSort(holidays);
  const docHolidaySort = useClientTableSort(doctorHolidays);
  const langSort = useClientTableSort(languages);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backend/settings", {
        credentials: "include",
        cache: "no-store",
      });
      const d = await res.json();
      if (d.status) {
        setValues(d.settings || {});
        setHolidays(d.holidays || []);
        setDoctorHolidays(d.doctorHolidays || []);
        setClinics(d.clinics || []);
        setDoctors(d.doctors || []);
        setLanguages(d.languages || []);
        if (d.bodychart) {
          setBodychart((prev) => ({
            ...prev,
            ...d.bodychart,
            menu_items: Array.isArray(d.bodychart.menu_items)
              ? d.bodychart.menu_items
              : typeof d.bodychart.menu_items === "string"
              ? d.bodychart.menu_items.split(",").filter(Boolean)
              : prev.menu_items,
          }));
        }
        if (Array.isArray(d.bodychartTemplates)) {
          setBodychartTemplates(d.bodychartTemplates);
        }
        if (d.clinics?.length) {
          setNewHoliday((p) => ({ ...p, clinic_id: p.clinic_id || String(d.clinics[0].id) }));
        }
        if (d.doctors?.length) {
          setNewDocHoliday((p) => ({ ...p, doctor_id: p.doctor_id || String(d.doctors[0].id) }));
        }
      } else {
        toast.error(d.message || "Unable to load settings.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const setVal = (k: string, v: string) => {
    setValues((prev) => ({ ...prev, [k]: v }));
  };

  const setMultiple = (patch: Record<string, string>) => {
    setValues((prev) => ({ ...prev, ...patch }));
  };

  const savePairs = async (pairs: Record<string, string>, successMsg = "Settings saved.") => {
    setSaving(true);
    try {
      const res = await fetch("/api/backend/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "save_settings", settings: pairs }),
      });
      const d = await res.json();
      if (d.status) {
        setValues((prev) => ({ ...prev, ...pairs }));
        toast.success(successMsg);
        await refreshAuth(true);
        router.refresh();
      } else {
        toast.error(d.message || "Save failed.");
      }
    } finally {
      setSaving(false);
    }
  };

  const postAction = async (payload: Record<string, unknown>, resetFn?: () => void) => {
    setSaving(true);
    try {
      const res = await fetch("/api/backend/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message || "Updated.");
        resetFn?.();
        loadSettings();
      } else {
        toast.error(d.message || "Operation failed.");
      }
    } finally {
      setSaving(false);
    }
  };

  const tabProps = { values, setVal, setMultiple, onSavePairs: savePairs, saving };

  return (
    <div className="row g-4">
      {/* Left Navigation Sidebar — exact SidebarPanel.vue */}
      <div className="col-lg-3">
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-transparent border-bottom py-3">
            <h5 className="fw-bold mb-0">
              <i className="ph ph-gear-six me-2 text-primary" />
              System Settings
            </h5>
          </div>
          <div className="list-group list-group-flush kivi-cms-tabs">
            {SETTING_MENUS.map((m) => {
              const active = activeTab === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(m.key);
                    if (typeof window !== "undefined") {
                      window.history.replaceState(null, "", `/app/settings/${m.key}`);
                    }
                  }}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--bs-primary)",
                          color: "#ffffff",
                          borderColor: "var(--bs-primary)",
                        }
                      : undefined
                  }
                  className={`list-group-item list-group-item-action border-0 d-flex align-items-center gap-2 py-2 px-3 small ${
                    active ? "active bg-primary text-white fw-semibold" : ""
                  }`}
                >
                  <i className={`ph ${m.icon} fs-6`} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="col-lg-9">
        {loading ? (
          <div className="card border-0 shadow-sm p-5 text-center">
            <div className="spinner-border text-primary mx-auto" />
          </div>
        ) : (
          <div className="card border-0 shadow-sm">
            <div className="card-body p-4">
              {activeTab === "general" && <GeneralTab {...tabProps} />}
              {activeTab === "module-setting" && <ModuleSettingTab {...tabProps} />}
              {activeTab === "misc-setting" && <MiscSettingTab {...tabProps} />}
              {activeTab === "quick-booking" && <QuickBookingTab {...tabProps} />}
              {activeTab === "invoice-setting" && <InvoiceTab {...tabProps} />}
              {activeTab === "custom-code" && <CustomCodeTab {...tabProps} />}
              {activeTab === "mobile-app" && <MobileAppTab {...tabProps} />}
              {activeTab === "app-configuration" && <AppConfigTab {...tabProps} />}
              {activeTab === "customization" && (
                <CustomizationTab
                  settings={values}
                  onSavePairs={savePairs}
                  saving={saving}
                />
              )}
              {activeTab === "mail-setting" && <MailSettingTab {...tabProps} />}
              {activeTab === "notification-setting" && <NotificationSettingTab {...tabProps} />}
              {activeTab === "integration" && <IntegrationTab {...tabProps} />}
              {activeTab === "payment-method" && <PaymentMethodTab {...tabProps} />}
              {activeTab === "telemed-service" && <TelemedTab {...tabProps} />}
              {activeTab === "cancellation-charge" && <CancellationChargeTab {...tabProps} />}

              {activeTab === "currency-settings" && (
                <div>
                  <KiviCrudModule
                    resource="currencies"
                    title="Currencies"
                    subtitle="Configure primary currency formatting and symbol placement."
                    columns={[
                      { key: "id", label: "ID" },
                      { key: "currency_name", label: "Currency" },
                      { key: "currency_code", label: "Code" },
                      { key: "currency_symbol", label: "Symbol" },
                      {
                        key: "is_primary",
                        label: "Primary",
                        render: (r) =>
                          Number(r.is_primary) === 1 ? (
                            <span className="badge bg-success">Primary</span>
                          ) : (
                            <span className="badge bg-secondary-subtle text-secondary">No</span>
                          ),
                      },
                      { key: "status", label: "Status", type: "status" },
                    ]}
                    fields={[
                      { name: "currency_name", label: "Currency Name", required: true, col: "col-md-6" },
                      { name: "currency_code", label: "Currency Code", required: true, col: "col-md-3" },
                      { name: "currency_symbol", label: "Symbol", required: true, col: "col-md-3" },
                      {
                        name: "currency_position",
                        label: "Symbol Position",
                        type: "select",
                        defaultValue: "left",
                        col: "col-md-4",
                        options: [
                          { value: "left", label: "Left (₦100)" },
                          { value: "right", label: "Right (100₦)" },
                          { value: "left_with_space", label: "Left w/ Space (₦ 100)" },
                          { value: "right_with_space", label: "Right w/ Space (100 ₦)" },
                        ],
                      },
                      { name: "no_of_decimal", label: "Decimals", type: "number", defaultValue: 2, col: "col-md-4" },
                      { name: "thousand_separator", label: "Thousand Separator", defaultValue: ",", col: "col-md-2" },
                      { name: "decimal_separator", label: "Decimal Separator", defaultValue: ".", col: "col-md-2" },
                      { name: "is_primary", label: "Set as Primary Currency", type: "checkbox", defaultValue: 0, col: "col-md-6" },
                      { name: "status", label: "Active", type: "checkbox", defaultValue: 1, col: "col-md-6" },
                    ]}
                  />
                </div>
              )}

              {activeTab === "commission" && (
                <div>
                  <KiviCrudModule
                    resource="commissions"
                    title="Commission Plans"
                    subtitle="Manage Doctor, Clinic Admin, and Pharma commission splits."
                    columns={[
                      { key: "id", label: "ID" },
                      { key: "title", label: "Title" },
                      { key: "type", label: "Type", type: "badge" },
                      { key: "commission_type", label: "Mode", type: "badge" },
                      { key: "commission_value", label: "Value" },
                      { key: "status", label: "Status", type: "status" },
                    ]}
                    fields={[
                      { name: "title", label: "Commission Title", required: true, col: "col-md-6" },
                      {
                        name: "type",
                        label: "Role Target",
                        type: "select",
                        defaultValue: "doctor_commission",
                        col: "col-md-6",
                        options: [
                          { value: "doctor_commission", label: "Doctor Commission" },
                          { value: "admin_fees", label: "Platform / Admin Fee" },
                          { value: "pharma_commission", label: "Pharma Commission" },
                        ],
                      },
                      {
                        name: "commission_type",
                        label: "Calculation Type",
                        type: "select",
                        defaultValue: "percentage",
                        col: "col-md-6",
                        options: [
                          { value: "percentage", label: "Percentage (%)" },
                          { value: "fixed", label: "Fixed Amount" },
                        ],
                      },
                      { name: "commission_value", label: "Commission Value", type: "number", required: true, col: "col-md-6" },
                      { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
                    ]}
                  />
                </div>
              )}

              {activeTab === "custom-fields" && (
                <div>
                  <KiviCrudModule
                    resource="customfields"
                    title="Custom Fields"
                    subtitle="Define extra custom fields on clinics, doctors, patients & appointments."
                    columns={[
                      { key: "id", label: "ID" },
                      { key: "label", label: "Label" },
                      { key: "name", label: "Field Key" },
                      { key: "type", label: "Input Type", type: "badge" },
                      { key: "required", label: "Required" },
                      { key: "status", label: "Status", type: "status" },
                    ]}
                    fields={[
                      { name: "label", label: "Display Label", required: true, col: "col-md-6" },
                      { name: "name", label: "Field Key", required: true, col: "col-md-6" },
                      {
                        name: "type",
                        label: "Input Type",
                        type: "select",
                        defaultValue: "text",
                        col: "col-md-6",
                        options: [
                          { value: "text", label: "Text" },
                          { value: "number", label: "Number" },
                          { value: "textarea", label: "Textarea" },
                          { value: "select", label: "Select" },
                          { value: "date", label: "Date" },
                        ],
                      },
                      { name: "required", label: "Required Field", type: "checkbox", defaultValue: 0, col: "col-md-6" },
                      { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
                    ]}
                  />
                </div>
              )}

              {activeTab === "customform" && (
                <div>
                  <KiviCrudModule
                    resource="customforms"
                    title="Custom Forms"
                    subtitle="Manage intake questionnaires attached to appointments & encounters."
                    columns={[
                      { key: "id", label: "ID" },
                      { key: "title", label: "Form Title" },
                      { key: "module_type", label: "Module", type: "badge" },
                      { key: "status", label: "Status", type: "status" },
                    ]}
                    fields={[
                      { name: "title", label: "Form Title", required: true, col: "col-md-6" },
                      {
                        name: "module_type",
                        label: "Target Module",
                        type: "select",
                        defaultValue: "appointment",
                        col: "col-md-6",
                        options: [
                          { value: "appointment", label: "Appointment" },
                          { value: "encounter", label: "Patient Encounter" },
                        ],
                      },
                      { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
                    ]}
                  />
                </div>
              )}

              {activeTab === "holiday" && (
                <div className="d-flex flex-column gap-4">
                  <div className="pb-2 border-bottom">
                    <h6 className="fw-bold mb-1">Clinic Holidays</h6>
                    <small className="text-muted">Block clinic booking slots on scheduled public or clinic holidays.</small>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      postAction({ action: "add_holiday", ...newHoliday }, () =>
                        setNewHoliday((p) => ({ ...p, date: "" }))
                      );
                    }}
                    className="row g-2 align-items-end p-3 border rounded-3 bg-body-tertiary"
                  >
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Clinic</label>
                      <select
                        className="form-select form-select-sm"
                        value={newHoliday.clinic_id}
                        onChange={(e) => setNewHoliday((p) => ({ ...p, clinic_id: e.target.value }))}
                      >
                        {clinics.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Date</label>
                      <input
                        type="date"
                        required
                        className="form-control form-control-sm"
                        value={newHoliday.date}
                        onChange={(e) => setNewHoliday((p) => ({ ...p, date: e.target.value }))}
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Start</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={newHoliday.start_time}
                        onChange={(e) => setNewHoliday((p) => ({ ...p, start_time: e.target.value }))}
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">End</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={newHoliday.end_time}
                        onChange={(e) => setNewHoliday((p) => ({ ...p, end_time: e.target.value }))}
                      />
                    </div>
                    <div className="col-md-1">
                      <button type="submit" disabled={saving} className="btn btn-sm btn-primary w-100">
                        Add
                      </button>
                    </div>
                  </form>

                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <SortableTh sortKey="id" sortBy={holidaySort.sortBy} sortDir={holidaySort.sortDir} onSort={holidaySort.handleSort} label="ID" />
                          <SortableTh sortKey="clinic_id" sortBy={holidaySort.sortBy} sortDir={holidaySort.sortDir} onSort={holidaySort.handleSort} label="Clinic" />
                          <SortableTh sortKey="date" sortBy={holidaySort.sortBy} sortDir={holidaySort.sortDir} onSort={holidaySort.handleSort} label="Date" />
                          <SortableTh sortKey="start_time" sortBy={holidaySort.sortBy} sortDir={holidaySort.sortDir} onSort={holidaySort.handleSort} label="Window" />
                          <th className="text-end">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {holidaySort.sortedRows.map((h) => (
                          <tr key={Number(h.id)}>
                            <td>#{String(h.id)}</td>
                            <td>{clinics.find((c) => c.id === Number(h.clinic_id))?.name || `Clinic #${h.clinic_id}`}</td>
                            <td>{String(h.date || "-")}</td>
                            <td>{String(h.start_time || "00:00")} - {String(h.end_time || "23:59")}</td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => postAction({ action: "delete_holiday", id: h.id })}
                              >
                                <i className="ph ph-trash" />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {holidaySort.sortedRows.length === 0 && (
                          <tr>
                            <td colSpan={5} className="text-center py-4 text-muted">No clinic holidays scheduled.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === "doctor-holiday" && (
                <div className="d-flex flex-column gap-4">
                  <div className="pb-2 border-bottom">
                    <h6 className="fw-bold mb-1">Doctor Holidays</h6>
                    <small className="text-muted">Manage doctor leave days so patients cannot book during unavailability.</small>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      postAction({ action: "add_doctor_holiday", ...newDocHoliday }, () =>
                        setNewDocHoliday((p) => ({ ...p, date: "" }))
                      );
                    }}
                    className="row g-2 align-items-end p-3 border rounded-3 bg-body-tertiary"
                  >
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Doctor</label>
                      <select
                        className="form-select form-select-sm"
                        value={newDocHoliday.doctor_id}
                        onChange={(e) => setNewDocHoliday((p) => ({ ...p, doctor_id: e.target.value }))}
                      >
                        {doctors.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Date</label>
                      <input
                        type="date"
                        required
                        className="form-control form-control-sm"
                        value={newDocHoliday.date}
                        onChange={(e) => setNewDocHoliday((p) => ({ ...p, date: e.target.value }))}
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Start</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={newDocHoliday.start_time}
                        onChange={(e) => setNewDocHoliday((p) => ({ ...p, start_time: e.target.value }))}
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">End</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={newDocHoliday.end_time}
                        onChange={(e) => setNewDocHoliday((p) => ({ ...p, end_time: e.target.value }))}
                      />
                    </div>
                    <div className="col-md-1">
                      <button type="submit" disabled={saving} className="btn btn-sm btn-primary w-100">
                        Add
                      </button>
                    </div>
                  </form>

                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <SortableTh sortKey="id" sortBy={docHolidaySort.sortBy} sortDir={docHolidaySort.sortDir} onSort={docHolidaySort.handleSort} label="ID" />
                          <SortableTh sortKey="doctor_id" sortBy={docHolidaySort.sortBy} sortDir={docHolidaySort.sortDir} onSort={docHolidaySort.handleSort} label="Doctor" />
                          <SortableTh sortKey="date" sortBy={docHolidaySort.sortBy} sortDir={docHolidaySort.sortDir} onSort={docHolidaySort.handleSort} label="Date" />
                          <SortableTh sortKey="start_time" sortBy={docHolidaySort.sortBy} sortDir={docHolidaySort.sortDir} onSort={docHolidaySort.handleSort} label="Window" />
                          <th className="text-end">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {docHolidaySort.sortedRows.map((h) => (
                          <tr key={Number(h.id)}>
                            <td>#{String(h.id)}</td>
                            <td>Dr. {doctors.find((d) => d.id === Number(h.doctor_id))?.name || `#${h.doctor_id}`}</td>
                            <td>{String(h.date || "-")}</td>
                            <td>{String(h.start_time || "00:00")} - {String(h.end_time || "23:59")}</td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() => postAction({ action: "delete_doctor_holiday", id: h.id })}
                              >
                                <i className="ph ph-trash" />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {docHolidaySort.sortedRows.length === 0 && (
                          <tr>
                            <td colSpan={5} className="text-center py-4 text-muted">No doctor holidays scheduled.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === "language-settings" && (
                <div className="d-flex flex-column gap-4">
                  <div className="pb-2 border-bottom">
                    <h6 className="fw-bold mb-1">Language Settings &amp; Translation Overrides</h6>
                    <small className="text-muted">Manage custom i18n label overrides per locale.</small>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      postAction({ action: "save_language", ...newLang }, () =>
                        setNewLang((p) => ({ ...p, key: "", value: "" }))
                      );
                    }}
                    className="row g-2 align-items-end p-3 border rounded-3 bg-body-tertiary"
                  >
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Language</label>
                      <select
                        className="form-select form-select-sm"
                        value={newLang.language}
                        onChange={(e) => setNewLang((p) => ({ ...p, language: e.target.value }))}
                      >
                        <option value="en">en</option>
                        <option value="ar">ar</option>
                        <option value="fr">fr</option>
                        <option value="es">es</option>
                        <option value="de">de</option>
                      </select>
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Group</label>
                      <input
                        className="form-control form-control-sm"
                        value={newLang.file}
                        onChange={(e) => setNewLang((p) => ({ ...p, file: e.target.value }))}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Key</label>
                      <input
                        required
                        className="form-control form-control-sm"
                        placeholder="welcome_title"
                        value={newLang.key}
                        onChange={(e) => setNewLang((p) => ({ ...p, key: e.target.value }))}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Translated Value</label>
                      <input
                        required
                        className="form-control form-control-sm"
                        placeholder="Welcome to MedicsOnline"
                        value={newLang.value}
                        onChange={(e) => setNewLang((p) => ({ ...p, value: e.target.value }))}
                      />
                    </div>
                    <div className="col-md-1">
                      <button type="submit" disabled={saving} className="btn btn-sm btn-primary w-100">
                        Save
                      </button>
                    </div>
                  </form>

                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <SortableTh sortKey="language" sortBy={langSort.sortBy} sortDir={langSort.sortDir} onSort={langSort.handleSort} label="Locale" />
                          <SortableTh sortKey="file" sortBy={langSort.sortBy} sortDir={langSort.sortDir} onSort={langSort.handleSort} label="Group" />
                          <SortableTh sortKey="key" sortBy={langSort.sortBy} sortDir={langSort.sortDir} onSort={langSort.handleSort} label="Key" />
                          <SortableTh sortKey="value" sortBy={langSort.sortBy} sortDir={langSort.sortDir} onSort={langSort.handleSort} label="Value" />
                        </tr>
                      </thead>
                      <tbody>
                        {langSort.sortedRows.map((l) => (
                          <tr key={Number(l.id)}>
                            <td><span className="badge bg-primary-subtle text-primary">{String(l.language)}</span></td>
                            <td className="small text-muted">{String(l.file)}</td>
                            <td className="small font-monospace">{String(l.key)}</td>
                            <td>{String(l.value)}</td>
                          </tr>
                        ))}
                        {langSort.sortedRows.length === 0 && (
                          <tr>
                            <td colSpan={4} className="text-center py-4 text-muted">No language overrides added yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === "bodychart-setting" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSaving(true);
                    try {
                      const res = await fetch("/api/backend/bodychart-templates", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({
                          action: "save_all",
                          ...bodychart,
                          templates: bodychartTemplates,
                        }),
                      });
                      const d = await res.json();
                      if (d.status) {
                        toast.success(d.message || "Body chart settings saved!");
                        loadSettings();
                      } else {
                        toast.error(d.message || "Failed to save body chart settings.");
                      }
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="d-flex flex-column gap-4"
                >
                  <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-2 border-bottom">
                    <div>
                      <h6 className="fw-bold mb-1">Body Chart Setting</h6>
                      <small className="text-muted">Configure editor layout, annotation tools &amp; anatomical image templates.</small>
                    </div>
                    <Link href="/app/bodychart-setting" className="btn btn-sm btn-outline-primary">
                      Open Full Body Chart Templates
                    </Link>
                  </div>

                  {/* PHP BodyChartSetting.vue 4 core options + canvas sizing */}
                  <div className="row g-3">
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Theme Mode</label>
                      <select
                        className="form-select"
                        value={bodychart.theme_mode}
                        onChange={(e) => setBodychart((p) => ({ ...p, theme_mode: e.target.value }))}
                      >
                        <option value="blackTheme">Black Theme</option>
                        <option value="whiteTheme">White Theme</option>
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Menubar Position</label>
                      <select
                        className="form-select"
                        value={bodychart.Menubar_position}
                        onChange={(e) => setBodychart((p) => ({ ...p, Menubar_position: e.target.value }))}
                      >
                        <option value="top">Top</option>
                        <option value="bottom">Bottom</option>
                        <option value="right">Right</option>
                        <option value="left">Left</option>
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label small fw-semibold">Image Handling</label>
                      <select
                        className="form-select"
                        value={bodychart.image_handling}
                        onChange={(e) => setBodychart((p) => ({ ...p, image_handling: e.target.value }))}
                      >
                        <option value="new_image">Create New Image</option>
                        <option value="Saved_image">Use Saved Image</option>
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Default Width (px)</label>
                      <input
                        type="number"
                        className="form-control"
                        value={bodychart.default_width}
                        onChange={(e) => setBodychart((p) => ({ ...p, default_width: Number(e.target.value) }))}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Default Height (px)</label>
                      <input
                        type="number"
                        className="form-control"
                        value={bodychart.default_height}
                        onChange={(e) => setBodychart((p) => ({ ...p, default_height: Number(e.target.value) }))}
                      />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Menu Items</label>
                      <div className="d-flex flex-wrap gap-2 p-2 border rounded bg-body-tertiary">
                        {[
                          { value: "crop", label: "Crop" },
                          { value: "flip", label: "Flip" },
                          { value: "rotate", label: "Rotation" },
                          { value: "draw", label: "Drawing" },
                          { value: "shape", label: "Shape" },
                          { value: "icon", label: "Icon" },
                          { value: "text", label: "Text" },
                          { value: "mask", label: "Mask Filter" },
                        ].map((opt) => {
                          const checked = bodychart.menu_items.includes(opt.value);
                          return (
                            <label
                              key={opt.value}
                              className={`btn btn-sm mb-0 d-inline-flex align-items-center gap-1 ${
                                checked ? "btn-primary" : "btn-outline-secondary"
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="d-none"
                                checked={checked}
                                onChange={(e) =>
                                  setBodychart((p) => ({
                                    ...p,
                                    menu_items: e.target.checked
                                      ? Array.from(new Set([...p.menu_items, opt.value]))
                                      : p.menu_items.filter((x) => x !== opt.value),
                                  }))
                                }
                              />
                              <i className={`ph ${checked ? "ph-check" : "ph-plus"}`} />
                              <span>{opt.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="form-check form-switch">
                    <input
                      id="bc_fullname"
                      type="checkbox"
                      className="form-check-input"
                      checked={Number(bodychart.full_name) === 1}
                      onChange={(e) => setBodychart((p) => ({ ...p, full_name: e.target.checked ? 1 : 0 }))}
                    />
                    <label htmlFor="bc_fullname" className="form-check-label small fw-semibold">
                      Display Patient Full Name on Exported Body Charts
                    </label>
                  </div>

                  {/* Image Template Section — Exact PHP BodyChartSetting.vue table */}
                  <div className="border-top pt-3">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                      <h6 className="fw-bold mb-0">Image Template Section</h6>
                      <button
                        type="button"
                        onClick={() =>
                          setBodychartTemplates((prev) => [
                            ...prev,
                            {
                              uniqueId: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
                              name: "",
                              full_url: "/dummy-images/body-chart/body_chart_4.png",
                              image_name: "body_chart_4.png",
                              default: prev.length === 0 ? 1 : 0,
                            },
                          ])
                        }
                        className="btn btn-info text-white btn-sm"
                      >
                        <i className="ph ph-plus me-1" /> Add New Images
                      </button>
                    </div>
                    <div className="table-responsive">
                      <table className="table align-middle mb-0">
                        <thead>
                          <tr>
                            <th>Name</th>
                            <th>Image</th>
                            <th>Default</th>
                            <th className="text-end">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bodychartTemplates.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="text-center py-4 text-muted small">
                                No image templates added yet. Click <strong>Add New Images</strong>.
                              </td>
                            </tr>
                          ) : (
                            bodychartTemplates.map((tpl) => (
                              <tr key={tpl.uniqueId}>
                                <td style={{ minWidth: 160 }}>
                                  <input
                                    type="text"
                                    className="form-control form-control-sm"
                                    placeholder="Template name"
                                    value={tpl.name}
                                    onChange={(e) =>
                                      setBodychartTemplates((prev) =>
                                        prev.map((x) =>
                                          x.uniqueId === tpl.uniqueId ? { ...x, name: e.target.value } : x
                                        )
                                      )
                                    }
                                  />
                                </td>
                                <td style={{ minWidth: 220 }}>
                                  <div className="d-flex align-items-center gap-2">
                                    <img
                                      src={tpl.full_url || "/dummy-images/body-chart/body_chart_4.png"}
                                      alt={tpl.name}
                                      width={40}
                                      height={40}
                                      className="rounded border bg-white object-fit-contain flex-shrink-0"
                                    />
                                    <div className="flex-grow-1 min-w-0">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="form-control form-control-sm"
                                        disabled={uploadingBcTpl === tpl.uniqueId}
                                        onChange={async (e) => {
                                          const f = e.target.files?.[0];
                                          if (!f) return;
                                          setUploadingBcTpl(tpl.uniqueId);
                                          try {
                                            const fd = new FormData();
                                            fd.append("file", f);
                                            fd.append("folder", "bodychart_template");
                                            const res = await fetch("/api/backend/upload", {
                                              method: "POST",
                                              credentials: "include",
                                              body: fd,
                                            });
                                            const d = await res.json();
                                            if (d.status && d.url) {
                                              setBodychartTemplates((prev) =>
                                                prev.map((x) =>
                                                  x.uniqueId === tpl.uniqueId
                                                    ? { ...x, full_url: d.url, image_name: f.name }
                                                    : x
                                                )
                                              );
                                              toast.success("Template image uploaded.");
                                            } else {
                                              toast.error(d.message || "Upload failed.");
                                            }
                                          } finally {
                                            setUploadingBcTpl(null);
                                          }
                                        }}
                                      />
                                      <small className="text-muted text-truncate d-block">
                                        {uploadingBcTpl === tpl.uniqueId ? "Uploading..." : tpl.image_name}
                                      </small>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  <div className="form-check">
                                    <input
                                      type="radio"
                                      name="inlineDefaultBodychart"
                                      id={`inline-def-${tpl.uniqueId}`}
                                      className="form-check-input"
                                      checked={Number(tpl.default) === 1}
                                      onChange={() =>
                                        setBodychartTemplates((prev) =>
                                          prev.map((x) => ({
                                            ...x,
                                            default: x.uniqueId === tpl.uniqueId ? 1 : 0,
                                          }))
                                        )
                                      }
                                    />
                                    <label htmlFor={`inline-def-${tpl.uniqueId}`} className="form-check-label small">
                                      Default
                                    </label>
                                  </div>
                                </td>
                                <td className="text-end">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBodychartTemplates((prev) =>
                                        prev.filter((x) => x.uniqueId !== tpl.uniqueId)
                                      )
                                    }
                                    className="btn btn-sm btn-danger"
                                  >
                                    Remove
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="pt-2 d-flex justify-content-end">
                    <button type="submit" disabled={saving} className="btn btn-primary px-4">
                      <i className="ph ph-floppy-disk me-1" /> {saving ? "Saving..." : "Save Body Chart Settings"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

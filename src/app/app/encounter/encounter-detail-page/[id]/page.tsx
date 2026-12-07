"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { BodyChartEditor, type EditingBodyChartItem } from "@/components/backend/BodyChartEditor";

type TabKey = "clinical" | "prescriptions" | "bodycharts" | "reports" | "beds" | "forms" | "billing";

export default function EncounterDetailPage() {
  const params = useParams();
  const encounterId = Number(params?.id || 0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [ws, setWs] = useState<any>(null);
  const [currency, setCurrency] = useState("₦");
  const [pharmaActive, setPharmaActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>("clinical");
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [editingBodyChart, setEditingBodyChart] = useState<EditingBodyChartItem | null>(null);

  // Clinical forms
  const [soap, setSoap] = useState({ subjective: "", objective: "", assessment: "", plan: "" });
  const [problemInput, setProblemInput] = useState("");
  const [obsInput, setObsInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [otherDetail, setOtherDetail] = useState("");

  // Prescription form
  const [rxForm, setRxForm] = useState({
    medicine_id: "",
    name: "",
    frequency: "1-0-1",
    duration: "5",
    quantity: "1",
    instruction: "After meal",
  });

  // Medical report form
  const [reportForm, setReportForm] = useState({
    name: "",
    date: new Date().toISOString().slice(0, 10),
    file_base64: "",
  });

  // Inline bed form
  const [bedForm, setBedForm] = useState({
    bed_master_id: "",
    assign_date: new Date().toISOString().slice(0, 10),
    discharge_date: new Date().toISOString().slice(0, 10),
    temperature: "",
    symptoms: "",
    notes: "",
  });

  // Billing forms
  const [billItem, setBillItem] = useState({ item_id: "", item_name: "", quantity: "1", service_amount: "" });
  const [billFinal, setBillFinal] = useState({
    final_discount: 0,
    final_discount_type: "percentage",
    final_discount_value: 0,
    payment_status: 1,
  });

  const loadWorkspace = useCallback(async () => {
    if (!encounterId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/backend/encounters/${encounterId}`);
      const d = await res.json();
      if (d.status) {
        setWs(d.data);
        setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
        setPharmaActive(Boolean(d.pharmaActive));
        setSoap({
          subjective: d.data.soap?.subjective || "",
          objective: d.data.soap?.objective || "",
          assessment: d.data.soap?.assessment || "",
          plan: d.data.soap?.plan || "",
        });
        setOtherDetail(d.data.otherDetail || "");
        if (d.data.billing) {
          setBillFinal({
            final_discount: Number(d.data.billing.final_discount || 0),
            final_discount_type: String(d.data.billing.final_discount_type || "percentage"),
            final_discount_value: Number(d.data.billing.final_discount_value || 0),
            payment_status: Number(d.data.billing.payment_status ?? 1),
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }, [encounterId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const callAction = async (payload: Record<string, unknown>) => {
    const res = await fetch(`/api/backend/encounters/${encounterId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!d.status) {
      toast.error(d.message || "Action failed.");
      return false;
    }
    toast.success(d.message || "Saved.");
    await loadWorkspace();
    return true;
  };

  if (loading && !ws) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" />
      </div>
    );
  }

  if (!ws) {
    return (
      <div className="alert alert-warning">
        Encounter not found. <Link href="/app/encounter">Back to Encounters</Link>
      </div>
    );
  }

  const isClosed = Number(ws.encounter.status) === 0;

  return (
    <div>
      {/* Top Clinical Banner */}
      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center gap-3">
              <img
                src={ws.patient?.profile_image || "/img/avatar/avatar.webp"}
                width={56}
                height={56}
                className="rounded-circle object-fit-cover border"
                alt="Patient"
              />
              <div>
                <div className="d-flex align-items-center gap-2">
                  <h5 className="fw-bold mb-0">{ws.patient?.full_name || `Patient #${ws.encounter.user_id}`}</h5>
                  <span className={`badge ${isClosed ? "bg-secondary" : "bg-success"}`}>
                    {isClosed ? "Closed" : "Active Encounter"}
                  </span>
                </div>
                <div className="small text-muted">
                  Encounter #{ws.encounter.id} • {ws.encounter.encounter_date} • Dr. {ws.doctor?.full_name} • {ws.clinic?.name}
                </div>
                <div className="small text-muted">
                  {ws.patient?.email} {ws.patient?.mobile ? `• ${ws.patient.mobile}` : ""}
                </div>
              </div>
            </div>

            <div className="d-flex flex-wrap align-items-center gap-2">
              {/* Template Loader */}
              {ws.templates?.length > 0 && (
                <div className="input-group input-group-sm" style={{ width: 250 }}>
                  <select
                    className="form-select"
                    value={selectedTemplate}
                    onChange={(e) => setSelectedTemplate(e.target.value)}
                  >
                    <option value="">Apply Encounter Template...</option>
                    {ws.templates.map((t: Record<string, unknown>) => (
                      <option key={Number(t.id)} value={String(t.id)}>{String(t.name)}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedTemplate}
                    onClick={() => callAction({ action: "apply_template", template_id: Number(selectedTemplate) })}
                    className="btn btn-outline-primary"
                  >
                    Load
                  </button>
                </div>
              )}

              <a
                href={`/api/backend/encounters/${encounterId}/prescription-pdf`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm btn-outline-primary"
              >
                <i className="ph ph-file-pdf me-1" /> Print Rx PDF
              </a>
              <button
                type="button"
                onClick={() => callAction({ action: "email_prescription" })}
                className="btn btn-sm btn-outline-secondary"
              >
                <i className="ph ph-envelope me-1" /> Email Rx
              </button>
              <Link href="/app/encounter" className="btn btn-sm btn-light">
                <i className="ph ph-arrow-left me-1" /> List
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <ul className="nav nav-pills gap-2 mb-4 bg-body p-2 rounded shadow-sm">
        {(
          [
            ["clinical", "ph-note-pencil", "Clinical Notes & SOAP"],
            ["prescriptions", "ph-pill", `Prescriptions (${ws.prescriptions?.length || 0})`],
            ["bodycharts", "ph-person-arms-spread", `Body Charts (${ws.bodycharts?.length || 0})`],
            ["reports", "ph-file-text", `Medical Reports (${ws.reports?.length || 0})`],
            ["beds", "ph-bed", `Bed Allocation (${ws.bedAllocations?.length || 0})`],
            ["forms", "ph-list-checks", `Custom Forms (${ws.customForms?.length || 0})`],
            ["billing", "ph-invoice", "Billing & Checkout"],
          ] as const
        ).map(([key, icon, label]) => (
          <li className="nav-item" key={key}>
            <button
              type="button"
              onClick={() => setActiveTab(key)}
              className={`nav-link btn-sm d-flex align-items-center gap-1 ${activeTab === key ? "active" : ""}`}
            >
              <i className={`ph ${icon}`} /> {label}
            </button>
          </li>
        ))}
      </ul>

      {/* TAB 1: Clinical Notes (Problems, Observations, Notes) + SOAP */}
      {activeTab === "clinical" && (
        <div className="row g-4">
          {/* Problems */}
          <div className="col-md-4">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-transparent fw-bold">Problems / Symptoms</div>
              <div className="card-body">
                <div className="input-group input-group-sm mb-3">
                  <input
                    list="problem-opts"
                    className="form-control"
                    placeholder="Add or choose problem..."
                    value={problemInput}
                    onChange={(e) => setProblemInput(e.target.value)}
                  />
                  <datalist id="problem-opts">
                    {(ws.problemOptions || []).map((o: Record<string, unknown>) => (
                      <option key={Number(o.id)} value={String(o.name)} />
                    ))}
                  </datalist>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      if (!problemInput.trim()) return;
                      const ok = await callAction({ action: "add_history", type: "encounter_problem", title: problemInput });
                      if (ok) setProblemInput("");
                    }}
                  >
                    Add
                  </button>
                </div>
                <div className="d-flex flex-wrap gap-2">
                  {(ws.problems || []).map((p: Record<string, unknown>) => (
                    <span key={Number(p.id)} className="badge bg-primary-subtle text-primary d-inline-flex align-items-center gap-1 px-2 py-2">
                      {String(p.title)}
                      <button
                        type="button"
                        className="btn-close"
                        style={{ fontSize: 8 }}
                        onClick={() => callAction({ action: "remove_history", id: p.id })}
                      />
                    </span>
                  ))}
                  {!ws.problems?.length && <small className="text-muted">No problems recorded.</small>}
                </div>
              </div>
            </div>
          </div>

          {/* Observations */}
          <div className="col-md-4">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-transparent fw-bold">Observations</div>
              <div className="card-body">
                <div className="input-group input-group-sm mb-3">
                  <input
                    list="obs-opts"
                    className="form-control"
                    placeholder="Add or choose observation..."
                    value={obsInput}
                    onChange={(e) => setObsInput(e.target.value)}
                  />
                  <datalist id="obs-opts">
                    {(ws.observationOptions || []).map((o: Record<string, unknown>) => (
                      <option key={Number(o.id)} value={String(o.name)} />
                    ))}
                  </datalist>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      if (!obsInput.trim()) return;
                      const ok = await callAction({ action: "add_history", type: "encounter_observations", title: obsInput });
                      if (ok) setObsInput("");
                    }}
                  >
                    Add
                  </button>
                </div>
                <div className="d-flex flex-wrap gap-2">
                  {(ws.observations || []).map((o: Record<string, unknown>) => (
                    <span key={Number(o.id)} className="badge bg-info-subtle text-info d-inline-flex align-items-center gap-1 px-2 py-2">
                      {String(o.title)}
                      <button
                        type="button"
                        className="btn-close"
                        style={{ fontSize: 8 }}
                        onClick={() => callAction({ action: "remove_history", id: o.id })}
                      />
                    </span>
                  ))}
                  {!ws.observations?.length && <small className="text-muted">No observations recorded.</small>}
                </div>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="col-md-4">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-transparent fw-bold">Clinical Notes</div>
              <div className="card-body">
                <div className="input-group input-group-sm mb-3">
                  <input
                    className="form-control"
                    placeholder="Add note..."
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      if (!noteInput.trim()) return;
                      const ok = await callAction({ action: "add_history", type: "encounter_notes", title: noteInput });
                      if (ok) setNoteInput("");
                    }}
                  >
                    Add
                  </button>
                </div>
                <ul className="list-group list-group-flush small">
                  {(ws.notes || []).map((n: Record<string, unknown>) => (
                    <li key={Number(n.id)} className="list-group-item px-0 d-flex justify-content-between align-items-center">
                      <span>{String(n.title)}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-link text-danger p-0"
                        onClick={() => callAction({ action: "remove_history", id: n.id })}
                      >
                        <i className="ph ph-trash" />
                      </button>
                    </li>
                  ))}
                  {!ws.notes?.length && <small className="text-muted">No notes added.</small>}
                </ul>
              </div>
            </div>
          </div>

          {/* SOAP Form */}
          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-transparent d-flex justify-content-between align-items-center">
                <span className="fw-bold">SOAP Documentation</span>
                <button
                  type="button"
                  onClick={() => callAction({ action: "save_soap", ...soap })}
                  className="btn btn-sm btn-primary"
                >
                  <i className="ph ph-floppy-disk me-1" /> Save SOAP
                </button>
              </div>
              <div className="card-body row g-3">
                {(["subjective", "objective", "assessment", "plan"] as const).map((field) => (
                  <div className="col-md-6" key={field}>
                    <label className="form-label small fw-semibold text-capitalize">{field}</label>
                    <textarea
                      rows={3}
                      className="form-control"
                      placeholder={`Enter ${field} notes...`}
                      value={soap[field]}
                      onChange={(e) => setSoap({ ...soap, [field]: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Other Clinical Information */}
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-transparent d-flex justify-content-between align-items-center">
                <span className="fw-bold">Other Clinical Details</span>
                <button
                  type="button"
                  onClick={() => callAction({ action: "save_other_details", other_details: otherDetail })}
                  className="btn btn-sm btn-outline-primary"
                >
                  Save
                </button>
              </div>
              <div className="card-body">
                <textarea
                  rows={8}
                  className="form-control"
                  placeholder="Additional examination notes, allergies, follow-up instructions..."
                  value={otherDetail}
                  onChange={(e) => setOtherDetail(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Prescriptions (Pharma Inventory + Free Text) */}
      {activeTab === "prescriptions" && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-transparent fw-bold">
            Add Prescription {pharmaActive && <span className="badge bg-success-subtle text-success ms-2">Pharma Stock Connected</span>}
          </div>
          <div className="card-body">
            <div className="row g-2 align-items-end mb-4">
              {pharmaActive && (
                <div className="col-md-3">
                  <label className="form-label small">Pharma Medicine (Stock)</label>
                  <select
                    className="form-select form-select-sm"
                    value={rxForm.medicine_id}
                    onChange={(e) => {
                      const medId = e.target.value;
                      const found = (ws.medicines || []).find((m: Record<string, unknown>) => String(m.id) === medId);
                      setRxForm({
                        ...rxForm,
                        medicine_id: medId,
                        name: found ? String(found.name) : rxForm.name,
                      });
                    }}
                  >
                    <option value="">-- Free-text Medicine --</option>
                    {(ws.medicines || []).map((m: Record<string, unknown>) => (
                      <option key={Number(m.id)} value={String(m.id)}>
                        {String(m.name)} (Stock: {String(m.quntity || 0)} | {currency}{String(m.selling_price || 0)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="col-md-2">
                <label className="form-label small">Medicine Name *</label>
                <input
                  className="form-control form-control-sm"
                  placeholder="Paracetamol 500mg"
                  value={rxForm.name}
                  onChange={(e) => setRxForm({ ...rxForm, name: e.target.value })}
                />
              </div>
              <div className="col-md-2">
                <label className="form-label small">Frequency</label>
                <input
                  className="form-control form-control-sm"
                  value={rxForm.frequency}
                  onChange={(e) => setRxForm({ ...rxForm, frequency: e.target.value })}
                />
              </div>
              <div className="col-md-1">
                <label className="form-label small">Days</label>
                <input
                  className="form-control form-control-sm"
                  value={rxForm.duration}
                  onChange={(e) => setRxForm({ ...rxForm, duration: e.target.value })}
                />
              </div>
              <div className="col-md-1">
                <label className="form-label small">Qty</label>
                <input
                  type="number"
                  min={1}
                  className="form-control form-control-sm"
                  value={rxForm.quantity}
                  onChange={(e) => setRxForm({ ...rxForm, quantity: e.target.value })}
                />
              </div>
              <div className="col-md-2">
                <label className="form-label small">Instruction</label>
                <input
                  className="form-control form-control-sm"
                  value={rxForm.instruction}
                  onChange={(e) => setRxForm({ ...rxForm, instruction: e.target.value })}
                />
              </div>
              <div className="col-md-1">
                <button
                  type="button"
                  className="btn btn-sm btn-primary w-100"
                  onClick={async () => {
                    const ok = await callAction({
                      action: "add_prescription",
                      medicine_id: rxForm.medicine_id ? Number(rxForm.medicine_id) : null,
                      name: rxForm.name,
                      frequency: rxForm.frequency,
                      duration: rxForm.duration,
                      quantity: Number(rxForm.quantity || 1),
                      instruction: rxForm.instruction,
                    });
                    if (ok) setRxForm({ ...rxForm, medicine_id: "", name: "", quantity: "1" });
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Medicine</th>
                    <th>Frequency</th>
                    <th>Duration</th>
                    <th>Qty</th>
                    <th>Amount</th>
                    <th>Instruction</th>
                    <th className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(ws.prescriptions || []).map((p: Record<string, unknown>) => (
                    <tr key={Number(p.id)}>
                      <td className="fw-semibold">
                        {String(p.name)}
                        {Boolean(p.medicine_id) && <span className="badge bg-info-subtle text-info ms-1">Stock</span>}
                      </td>
                      <td>{String(p.frequency || "-")}</td>
                      <td>{String(p.duration || "-")} days</td>
                      <td>{String(p.quantity || 1)}</td>
                      <td>{Number(p.total_amount || 0) > 0 ? `${currency}${Number(p.total_amount).toFixed(2)}` : "-"}</td>
                      <td>{String(p.instruction || "-")}</td>
                      <td className="text-end">
                        <button
                          type="button"
                          onClick={() => callAction({ action: "delete_prescription", id: p.id })}
                          className="btn btn-sm btn-outline-danger"
                        >
                          <i className="ph ph-trash" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!ws.prescriptions?.length && (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">No prescriptions added yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Interactive Body Chart Studio */}
      {activeTab === "bodycharts" && (
        <div className="d-flex flex-column gap-4">
          <BodyChartEditor
            encounterId={encounterId}
            defaultWidth={Number(ws.bodychartSettings?.default_width || 760)}
            defaultHeight={Number(ws.bodychartSettings?.default_height || 480)}
            templates={ws.bodychartTemplates || []}
            editingChart={editingBodyChart}
            onCancelEdit={() => setEditingBodyChart(null)}
            onSaved={loadWorkspace}
          />

          <div className="card border-0 shadow-sm">
            <div className="card-header bg-transparent fw-bold">Saved Body Charts ({ws.bodycharts?.length || 0})</div>
            <div className="card-body row g-3">
              {(ws.bodycharts || []).map((bc: Record<string, unknown>) => {
                const imgSrc = String(bc.image_url || "/dummy-images/body-chart/body_chart_4.png");
                return (
                  <div className="col-md-4" key={Number(bc.id)}>
                    <div className="card h-100 border">
                      <a href={imgSrc} target="_blank" rel="noreferrer">
                        <img
                          src={imgSrc}
                          alt={String(bc.name || "Body Chart")}
                          className="card-img-top p-2 keep-bg-white"
                          style={{ height: 220, objectFit: "contain" }}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = "/dummy-images/body-chart/body_chart_4.png";
                          }}
                        />
                      </a>
                      <div className="card-body pt-2 d-flex justify-content-between align-items-start gap-2">
                        <div className="min-w-0">
                          <div className="fw-semibold small text-truncate">{String(bc.name || "Body Chart")}</div>
                          <div className="text-muted" style={{ fontSize: 12 }}>{String(bc.description || "")}</div>
                        </div>
                        <div className="d-flex gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBodyChart({
                                id: Number(bc.id),
                                name: String(bc.name || "Body Chart"),
                                description: String(bc.description || ""),
                                image_url: imgSrc,
                              });
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            className="btn btn-sm btn-outline-primary"
                            title="Edit Body Chart"
                          >
                            <i className="ph ph-pencil-simple" />
                          </button>
                          <a
                            href={imgSrc}
                            download={`bodychart-${bc.id}.png`}
                            className="btn btn-sm btn-outline-secondary"
                            title="Download"
                          >
                            <i className="ph ph-download-simple" />
                          </a>
                          <button
                            type="button"
                            onClick={() => callAction({ action: "delete_bodychart", id: bc.id })}
                            className="btn btn-sm btn-outline-danger"
                            title="Delete"
                          >
                            <i className="ph ph-trash" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {!ws.bodycharts?.length && <p className="text-muted small mb-0">No saved body charts for this encounter.</p>}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Medical Reports */}
      {activeTab === "reports" && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-transparent fw-bold">Upload Medical Report</div>
          <div className="card-body">
            <div className="row g-2 align-items-end mb-4">
              <div className="col-md-4">
                <label className="form-label small">Report Title *</label>
                <input
                  className="form-control form-control-sm"
                  placeholder="Blood CBC / Chest X-Ray"
                  value={reportForm.name}
                  onChange={(e) => setReportForm({ ...reportForm, name: e.target.value })}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small">Date</label>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  value={reportForm.date}
                  onChange={(e) => setReportForm({ ...reportForm, date: e.target.value })}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small">Attachment (PDF/Image)</label>
                <input
                  type="file"
                  className="form-control form-control-sm"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const reader = new FileReader();
                    reader.onload = () => setReportForm((prev) => ({ ...prev, file_base64: String(reader.result || "") }));
                    reader.readAsDataURL(f);
                  }}
                />
              </div>
              <div className="col-md-2">
                <button
                  type="button"
                  className="btn btn-sm btn-primary w-100"
                  onClick={async () => {
                    const ok = await callAction({ action: "add_report", ...reportForm });
                    if (ok) setReportForm({ name: "", date: new Date().toISOString().slice(0, 10), file_base64: "" });
                  }}
                >
                  Upload Report
                </button>
              </div>
            </div>

            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Report Name</th>
                  <th>Date</th>
                  <th>File</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {(ws.reports || []).map((r: Record<string, unknown>) => (
                  <tr key={Number(r.id)}>
                    <td className="fw-semibold">{String(r.name)}</td>
                    <td>{String(r.date || "-")}</td>
                    <td>
                      {r.file_url ? (
                        <a href={String(r.file_url)} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary">
                          <i className="ph ph-download-simple me-1" /> View File
                        </a>
                      ) : (
                        <span className="text-muted small">No file</span>
                      )}
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => callAction({ action: "email_report", id: r.id })}
                          className="btn btn-sm btn-outline-info"
                          title="Email to Patient"
                        >
                          <i className="ph ph-envelope" />
                        </button>
                        <button
                          type="button"
                          onClick={() => callAction({ action: "delete_report", id: r.id })}
                          className="btn btn-sm btn-outline-danger"
                        >
                          <i className="ph ph-trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!ws.reports?.length && (
                  <tr><td colSpan={4} className="text-center py-4 text-muted">No medical reports uploaded.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: Inline Bed Allocation */}
      {activeTab === "beds" && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-transparent fw-bold">Allocate Bed to Encounter</div>
          <div className="card-body">
            <div className="row g-2 align-items-end mb-4">
              <div className="col-md-3">
                <label className="form-label small">Select Bed *</label>
                <select
                  className="form-select form-select-sm"
                  value={bedForm.bed_master_id}
                  onChange={(e) => setBedForm({ ...bedForm, bed_master_id: e.target.value })}
                >
                  <option value="">Choose Bed</option>
                  {(ws.bedMasters || []).map((bm: Record<string, unknown>) => (
                    <option key={Number(bm.id)} value={String(bm.id)}>
                      {String(bm.bed)} ({String(bm.bed_type_name)} — {currency}{String(bm.charges || 0)}/day)
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-2">
                <label className="form-label small">Assign Date</label>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  value={bedForm.assign_date}
                  onChange={(e) => setBedForm({ ...bedForm, assign_date: e.target.value })}
                />
              </div>
              <div className="col-md-2">
                <label className="form-label small">Discharge Date</label>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  value={bedForm.discharge_date}
                  onChange={(e) => setBedForm({ ...bedForm, discharge_date: e.target.value })}
                />
              </div>
              <div className="col-md-2">
                <label className="form-label small">Temperature</label>
                <input
                  className="form-control form-control-sm"
                  placeholder="98.6°F"
                  value={bedForm.temperature}
                  onChange={(e) => setBedForm({ ...bedForm, temperature: e.target.value })}
                />
              </div>
              <div className="col-md-2">
                <label className="form-label small">Symptoms</label>
                <input
                  className="form-control form-control-sm"
                  value={bedForm.symptoms}
                  onChange={(e) => setBedForm({ ...bedForm, symptoms: e.target.value })}
                />
              </div>
              <div className="col-md-1">
                <button
                  type="button"
                  className="btn btn-sm btn-primary w-100"
                  onClick={() =>
                    callAction({
                      action: "add_bed_allocation",
                      ...bedForm,
                      bed_master_id: Number(bedForm.bed_master_id),
                    })
                  }
                >
                  Assign
                </button>
              </div>
            </div>

            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Bed</th>
                  <th>Type</th>
                  <th>Assign Date</th>
                  <th>Discharge Date</th>
                  <th>Charge</th>
                  <th>Symptoms</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {(ws.bedAllocations || []).map((ba: Record<string, unknown>) => (
                  <tr key={Number(ba.id)}>
                    <td className="fw-semibold">{String(ba.bed_name)}</td>
                    <td>{String(ba.bed_type_name)}</td>
                    <td>{String(ba.assign_date)}</td>
                    <td>{String(ba.discharge_date)}</td>
                    <td className="fw-semibold">{currency}{Number(ba.charge || 0).toFixed(2)}</td>
                    <td>{String(ba.symptoms || "-")}</td>
                    <td className="text-end">
                      <button
                        type="button"
                        onClick={() => callAction({ action: "remove_bed_allocation", id: ba.id })}
                        className="btn btn-sm btn-outline-danger"
                      >
                        <i className="ph ph-trash" />
                      </button>
                    </td>
                  </tr>
                ))}
                {!ws.bedAllocations?.length && (
                  <tr><td colSpan={7} className="text-center py-4 text-muted">No beds allocated to this encounter.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: Custom Forms */}
      {activeTab === "forms" && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-transparent fw-bold">Clinical Custom Forms</div>
          <div className="card-body">
            {!ws.customForms?.length ? (
              <p className="text-muted small mb-0">
                No active custom forms configured. Create custom forms in{" "}
                <Link href="/app/settings/customform">Settings → Custom Forms</Link>.
              </p>
            ) : (
              ws.customForms.map((cf: Record<string, unknown>) => {
                let fields: Array<{ label: string; type?: string; name?: string }> = [];
                try {
                  fields = typeof cf.fields === "string" ? JSON.parse(cf.fields) : [];
                } catch {
                  fields = [];
                }
                const savedRec = (ws.customFormResponses || []).find(
                  (r: Record<string, unknown>) => Number(r.form_id) === Number(cf.id)
                );
                let savedData: Record<string, string> = {};
                try {
                  savedData = savedRec?.form_data ? JSON.parse(String(savedRec.form_data)) : {};
                } catch {
                  savedData = {};
                }
                return (
                  <form
                    key={Number(cf.id)}
                    className="border rounded p-3 mb-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      const obj: Record<string, string> = {};
                      fd.forEach((v, k) => {
                        obj[k] = String(v);
                      });
                      callAction({ action: "save_custom_form", form_id: Number(cf.id), form_data: obj });
                    }}
                  >
                    <div className="d-flex justify-content-between align-items-center mb-3">
                      <h6 className="fw-bold mb-0">{String(cf.title || `Form #${cf.id}`)}</h6>
                      <button type="submit" className="btn btn-sm btn-primary">Save Form</button>
                    </div>
                    <div className="row g-3">
                      {fields.map((f, idx) => {
                        const key = f.name || f.label || `field_${idx}`;
                        return (
                          <div className="col-md-6" key={key}>
                            <label className="form-label small fw-semibold">{f.label || key}</label>
                            <input
                              name={key}
                              defaultValue={savedData[key] || ""}
                              className="form-control form-control-sm"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </form>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 7: Billing & Encounter Checkout */}
      {activeTab === "billing" && (
        <div className="row g-4">
          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-transparent fw-bold">Billing Services & Line Items</div>
              <div className="card-body">
                <div className="row g-2 align-items-end mb-3">
                  <div className="col-md-4">
                    <label className="form-label small">Add Clinic Service</label>
                    <select
                      className="form-select form-select-sm"
                      value={billItem.item_id}
                      onChange={(e) => {
                        const sid = e.target.value;
                        const found = (ws.services || []).find((s: Record<string, unknown>) => String(s.id) === sid);
                        setBillItem({
                          ...billItem,
                          item_id: sid,
                          item_name: found ? String(found.name) : "",
                          service_amount: found ? String(found.charges || 0) : "",
                        });
                      }}
                    >
                      <option value="">Select Service</option>
                      {(ws.services || []).map((s: Record<string, unknown>) => (
                        <option key={Number(s.id)} value={String(s.id)}>
                          {String(s.name)} ({currency}{String(s.charges || 0)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small">Custom Item Name</label>
                    <input
                      className="form-control form-control-sm"
                      value={billItem.item_name}
                      onChange={(e) => setBillItem({ ...billItem, item_name: e.target.value })}
                    />
                  </div>
                  <div className="col-md-1">
                    <label className="form-label small">Qty</label>
                    <input
                      type="number"
                      min={1}
                      className="form-control form-control-sm"
                      value={billItem.quantity}
                      onChange={(e) => setBillItem({ ...billItem, quantity: e.target.value })}
                    />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small">Price ({currency})</label>
                    <input
                      type="number"
                      className="form-control form-control-sm"
                      value={billItem.service_amount}
                      onChange={(e) => setBillItem({ ...billItem, service_amount: e.target.value })}
                    />
                  </div>
                  <div className="col-md-2">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary w-100"
                      onClick={() =>
                        callAction({
                          action: "add_billing_item",
                          item_id: billItem.item_id ? Number(billItem.item_id) : null,
                          item_name: billItem.item_name,
                          quantity: Number(billItem.quantity || 1),
                          service_amount: Number(billItem.service_amount || 0),
                        })
                      }
                    >
                      + Add Item
                    </button>
                  </div>
                </div>

                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Item</th>
                      <th>Qty</th>
                      <th>Unit Price</th>
                      <th>Total</th>
                      <th className="text-end">Remove</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(ws.billing?.items || []).map((it: Record<string, unknown>) => (
                      <tr key={Number(it.id)}>
                        <td className="fw-semibold">{String(it.item_name)}</td>
                        <td>{String(it.quantity || 1)}</td>
                        <td>{currency}{Number(it.service_amount || 0).toFixed(2)}</td>
                        <td className="fw-semibold">{currency}{Number(it.total_amount || 0).toFixed(2)}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            onClick={() => callAction({ action: "delete_billing_item", id: it.id })}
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
            </div>
          </div>

          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-transparent fw-bold">Checkout Summary</div>
              <div className="card-body d-flex flex-column gap-3">
                <div className="form-check form-switch">
                  <input
                    type="checkbox"
                    className="form-check-input"
                    id="enableDisc"
                    checked={billFinal.final_discount === 1}
                    onChange={(e) => setBillFinal({ ...billFinal, final_discount: e.target.checked ? 1 : 0 })}
                  />
                  <label className="form-check-label small fw-semibold" htmlFor="enableDisc">
                    Apply Final Discount
                  </label>
                </div>

                {billFinal.final_discount === 1 && (
                  <div className="row g-2">
                    <div className="col-6">
                      <select
                        className="form-select form-select-sm"
                        value={billFinal.final_discount_type}
                        onChange={(e) => setBillFinal({ ...billFinal, final_discount_type: e.target.value })}
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Fixed ({currency})</option>
                      </select>
                    </div>
                    <div className="col-6">
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        value={billFinal.final_discount_value}
                        onChange={(e) => setBillFinal({ ...billFinal, final_discount_value: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="form-label small fw-semibold">Payment Status</label>
                  <select
                    className="form-select form-select-sm"
                    value={billFinal.payment_status}
                    onChange={(e) => setBillFinal({ ...billFinal, payment_status: Number(e.target.value) })}
                  >
                    <option value={1}>Paid</option>
                    <option value={0}>Unpaid / Pending</option>
                  </select>
                </div>

                <div className="border-top pt-2 small d-flex flex-column gap-1">
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Services Subtotal</span>
                    <strong>{currency}{Number(ws.billing?.service_amount || 0).toFixed(2)}</strong>
                  </div>
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Bed Charges</span>
                    <strong>{currency}{Number(ws.billing?.bed_charges || 0).toFixed(2)}</strong>
                  </div>
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Exclusive Tax</span>
                    <strong>{currency}{Number(ws.billing?.final_tax_amount || 0).toFixed(2)}</strong>
                  </div>
                  <div className="d-flex justify-content-between fs-5 fw-bold text-primary pt-2 border-top">
                    <span>Grand Total</span>
                    <span>{currency}{Number(ws.billing?.final_total_amount || 0).toFixed(2)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => callAction({ action: "save_billing_and_close", ...billFinal, close_encounter: true })}
                  className="btn btn-primary w-100"
                >
                  <i className="ph ph-check-circle me-1" /> Save Billing & Close Encounter
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import AdminModal from "@/components/admin/AdminModal";

interface GatewayCurrencyRow {
  _id: string;
  payment_gateway_id: string;
  name: string;
  alias: string;
  currency_code: string;
  currency_symbol: string;
  min_limit: number;
  max_limit: number;
  fixed_charge: number;
  percent_charge: number;
  rate: number;
}

interface GatewayRow {
  _id: string;
  name: string;
  alias: string;
  slug: string;
  type: "AUTOMATIC" | "MANUAL";
  env?: "SANDBOX" | "PRODUCTION";
  status: boolean;
  credentials?: Array<{ label: string; name: string; value: string; placeholder: string }>;
  input_fields?: Array<{ label: string; name: string; type: string; required?: boolean }>;
  desc?: string;
}

function AdminPaymentGatewaysInner() {
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type");
  const initialTab = typeParam === "MANUAL" ? "MANUAL" : "AUTOMATIC";
  const [tab, setTab] = useState<"AUTOMATIC" | "MANUAL">(initialTab);
  const [gateways, setGateways] = useState<GatewayRow[]>([]);
  const [currencies, setCurrencies] = useState<GatewayCurrencyRow[]>([]);
  const [editing, setEditing] = useState<GatewayRow | null>(null);
  const [editCurrencies, setEditCurrencies] = useState<GatewayCurrencyRow[]>([]);

  // Create manual gateway form
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCurrency, setNewCurrency] = useState("NGN");
  const [newSymbol, setNewSymbol] = useState("₦");

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [newMin, setNewMin] = useState("1");
  const [newMax, setNewMax] = useState("10000");
  const [newFixed, setNewFixed] = useState("1");
  const [newPercent, setNewPercent] = useState("2");
  const [newRate, setNewRate] = useState("1");
  const [newDesc, setNewDesc] = useState("");
  const [newFieldLabel, setNewFieldLabel] = useState("Account Number");

  const load = (t = tab) => {
    fetch(`/api/admin/payment-gateways?type=${t}`)
      .then((r) => r.json())
      .then((j) => {
        setGateways(j?.data?.gateways || []);
        setCurrencies(j?.data?.currencies || []);
      });
  };

  useEffect(() => {
    load(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const toggleStatus = async (id: string) => {
    const res = await fetch("/api/admin/payment-gateways", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", id }),
    });
    if (res.ok) load(tab);
  };

  const openEdit = (gw: GatewayRow) => {
    setEditing(gw);
    setEditCurrencies(
      currencies.filter((c) => String(c.payment_gateway_id) === String(gw._id))
    );
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const res = await fetch("/api/admin/payment-gateways", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editing.type === "AUTOMATIC"
          ? {
              op: "update-automatic",
              id: editing._id,
              env: editing.env,
              credentials: editing.credentials,
              currencies: editCurrencies,
            }
          : {
              op: "update-manual",
              id: editing._id,
              name: editing.name,
              desc: editing.desc,
              input_fields: editing.input_fields,
              currencies: editCurrencies,
            }
      ),
    });
    if (res.ok) {
      toast.success("Payment gateway updated!");
      setEditing(null);
      load(tab);
    } else {
      toast.error("Failed to update payment gateway.");
    }
  };

  const createManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/payment-gateways", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: "create-manual",
        name: newName,
        currency_code: newCurrency,
        currency_symbol: newSymbol,
        min_limit: Number(newMin),
        max_limit: Number(newMax),
        fixed_charge: Number(newFixed),
        percent_charge: Number(newPercent),
        rate: Number(newRate),
        desc: newDesc,
        input_fields: newFieldLabel.trim()
          ? [
              {
                label: newFieldLabel.trim(),
                name: newFieldLabel.trim().toLowerCase().replace(/\s+/g, "_"),
                type: "text",
                required: true,
              },
            ]
          : [],
      }),
    });
    if (res.ok) {
      toast.success("Manual payout gateway created!");
      setShowCreate(false);
      setNewName("");
      setNewDesc("");
      load("MANUAL");
    } else {
      toast.error("Could not create manual gateway.");
    }
  };

  return (
    <div className="table-area">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <h5 className="title mb-0">Payment Gateways</h5>
        <div className="d-flex flex-wrap gap-2">
          <div className="btn-group">
            <button type="button" className={`btn btn-sm ${tab === "AUTOMATIC" ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab("AUTOMATIC")}>
              Automatic (Booking Payments)
            </button>
            <button type="button" className={`btn btn-sm ${tab === "MANUAL" ? "btn--base text-white" : "btn-outline-secondary"}`} onClick={() => setTab("MANUAL")}>
              Manual (Hospital Money Out)
            </button>
          </div>
          {tab === "MANUAL" && (
            <button type="button" className="btn--base btn-sm" onClick={() => setShowCreate((v) => !v)}>
              + Add Manual Gateway
            </button>
          )}
        </div>
      </div>

      <AdminModal
        open={showCreate && tab === "MANUAL"}
        onClose={() => setShowCreate(false)}
        title="Create Manual Money-Out Gateway"
        size="lg"
      >
        <form onSubmit={createManual} className="row g-3">
          <div className="col-md-6"><label className="small fw-bold mb-1">Gateway Name *</label><input className="form--control" required placeholder="Bank Transfer" value={newName} onChange={(e) => setNewName(e.target.value)} /></div>
          <div className="col-md-3"><label className="small fw-bold mb-1">Currency *</label><input className="form--control" required placeholder="NGN" value={newCurrency} onChange={(e) => setNewCurrency(e.target.value)} /></div>
          <div className="col-md-3"><label className="small fw-bold mb-1">Symbol *</label><input className="form--control" required placeholder="₦" value={newSymbol} onChange={(e) => setNewSymbol(e.target.value)} /></div>
          <div className="col-md-4"><label className="small fw-bold mb-1">Min Limit</label><input className="form--control" type="number" step="any" value={newMin} onChange={(e) => setNewMin(e.target.value)} /></div>
          <div className="col-md-4"><label className="small fw-bold mb-1">Max Limit</label><input className="form--control" type="number" step="any" value={newMax} onChange={(e) => setNewMax(e.target.value)} /></div>
          <div className="col-md-4"><label className="small fw-bold mb-1">Rate</label><input className="form--control" type="number" step="any" value={newRate} onChange={(e) => setNewRate(e.target.value)} /></div>
          <div className="col-md-6"><label className="small fw-bold mb-1">Fixed Charge</label><input className="form--control" type="number" step="any" value={newFixed} onChange={(e) => setNewFixed(e.target.value)} /></div>
          <div className="col-md-6"><label className="small fw-bold mb-1">Percent Charge (%)</label><input className="form--control" type="number" step="any" value={newPercent} onChange={(e) => setNewPercent(e.target.value)} /></div>
          <div className="col-md-6"><label className="small fw-bold mb-1">Required Input Label</label><input className="form--control" placeholder="e.g. Account Number / IBAN" value={newFieldLabel} onChange={(e) => setNewFieldLabel(e.target.value)} /></div>
          <div className="col-md-6"><label className="small fw-bold mb-1">Instructions</label><input className="form--control" placeholder="Instructions..." value={newDesc} onChange={(e) => setNewDesc(e.target.value)} /></div>
          <div className="col-12 d-flex justify-content-end gap-2 pt-3 border-top">
            <button type="button" className="btn btn--secondary" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn--base">Create Gateway</button>
          </div>
        </form>
      </AdminModal>

      <div className="table-responsive">
        <table className="custom-table">
          <thead>
            <tr>
              <th>Gateway</th>
              <th>Alias</th>
              <th>Mode</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {gateways.map((gw) => (
              <tr key={gw._id}>
                <td>{gw.name}</td>
                <td>{gw.alias}</td>
                <td><span className="badge badge--info">{gw.env || gw.type}</span></td>
                <td>
                  <SlidingSwitch checked={gw.status} activeLabel="Active" inactiveLabel="Disabled" onChange={() => toggleStatus(gw._id)} />
                </td>
                <td>
                  <button type="button" className="btn btn-sm btn--base me-2" onClick={() => openEdit(gw)}>
                    Configure
                  </button>
                  {gw.type === "MANUAL" && (
                    <button
                      type="button"
                      className="btn btn-sm btn--danger"
                      onClick={async () => {
                        await fetch("/api/admin/payment-gateways", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ op: "delete", id: gw._id }),
                        });
                        load(tab);
                      }}
                    >
                      <i className="las la-trash" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AdminModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Configure ${editing.name}` : "Configure Payment Gateway"}
        size="xl"
      >
        {editing && (
          <form onSubmit={saveEdit} className="row g-3">
            {editing.type === "AUTOMATIC" ? (
              <>
                <div className="col-md-4">
                  <label className="small fw-bold">Environment</label>
                  <select
                    className="form--control"
                    value={editing.env || "SANDBOX"}
                    onChange={(e) => setEditing({ ...editing, env: e.target.value as "SANDBOX" | "PRODUCTION" })}
                  >
                    <option value="SANDBOX">SANDBOX</option>
                    <option value="PRODUCTION">PRODUCTION</option>
                  </select>
                </div>
                {(editing.credentials || []).map((c, idx) => (
                  <div key={c.name} className="col-md-4">
                    <label className="small fw-bold">{c.label}</label>
                    <input
                      className="form--control"
                      value={c.value}
                      placeholder={c.placeholder}
                      onChange={(e) => {
                        const next = [...(editing.credentials || [])];
                        next[idx] = { ...c, value: e.target.value };
                        setEditing({ ...editing, credentials: next });
                      }}
                    />
                  </div>
                ))}
                {editCurrencies.length > 0 && (
                  <div className="col-12 mt-3">
                    <strong className="small d-block mb-2">Gateway Currencies &amp; Limits</strong>
                    {editCurrencies.map((c, idx) => (
                      <div key={c._id} className="row g-2 mb-2 p-2 bg-white border rounded align-items-end">
                        <div className="col-md-2 fw-bold small">{c.currency_code}</div>
                        <div className="col-md-2"><label className="small">Rate</label><input type="number" step="any" className="form--control py-1" value={c.rate} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, rate: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                        <div className="col-md-2"><label className="small">Min</label><input type="number" step="any" className="form--control py-1" value={c.min_limit} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, min_limit: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                        <div className="col-md-2"><label className="small">Max</label><input type="number" step="any" className="form--control py-1" value={c.max_limit} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, max_limit: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                        <div className="col-md-2"><label className="small">Fixed</label><input type="number" step="any" className="form--control py-1" value={c.fixed_charge} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, fixed_charge: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                        <div className="col-md-2"><label className="small">% Charge</label><input type="number" step="any" className="form--control py-1" value={c.percent_charge} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, percent_charge: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="col-md-6">
                  <label className="small fw-bold">Gateway Name</label>
                  <input className="form--control" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                </div>
                <div className="col-12">
                  <label className="small fw-bold">Instructions (HTML)</label>
                  <textarea className="form--control" value={editing.desc || ""} onChange={(e) => setEditing({ ...editing, desc: e.target.value })} />
                </div>
                {editCurrencies.length > 0 && (
                  <div className="col-12 mt-2">
                    <strong className="small d-block mb-2">Payout Currency Limits &amp; Charges</strong>
                    {editCurrencies.map((c, idx) => (
                      <div key={c._id} className="row g-2 mb-2 p-2 bg-white border rounded align-items-end">
                        <div className="col-md-2 fw-bold small">{c.currency_code} ({c.currency_symbol})</div>
                        <div className="col-md-2"><label className="small">Rate</label><input type="number" step="any" className="form--control py-1" value={c.rate} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, rate: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                        <div className="col-md-2"><label className="small">Min Limit</label><input type="number" step="any" className="form--control py-1" value={c.min_limit} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, min_limit: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                        <div className="col-md-2"><label className="small">Max Limit</label><input type="number" step="any" className="form--control py-1" value={c.max_limit} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, max_limit: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                        <div className="col-md-2"><label className="small">Fixed Chg</label><input type="number" step="any" className="form--control py-1" value={c.fixed_charge} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, fixed_charge: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                        <div className="col-md-2"><label className="small">% Charge</label><input type="number" step="any" className="form--control py-1" value={c.percent_charge} onChange={(e) => { const n = [...editCurrencies]; n[idx] = { ...c, percent_charge: Number(e.target.value) }; setEditCurrencies(n); }} /></div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="col-12 mt-2">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <strong className="small">Payout Form Fields</strong>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          input_fields: [
                            ...(editing.input_fields || []),
                            { label: "Field Label", name: `field_${(editing.input_fields || []).length + 1}`, type: "text", required: true },
                          ],
                        })
                      }
                    >
                      + Add Field
                    </button>
                  </div>
                  {(editing.input_fields || []).map((f, idx) => (
                    <div key={idx} className="row g-2 mb-2 p-2 bg-white border rounded align-items-end">
                      <div className="col-md-4">
                        <label className="small">Label</label>
                        <input
                          className="form--control py-1"
                          value={f.label}
                          onChange={(e) => {
                            const next = [...(editing.input_fields || [])];
                            const lbl = e.target.value;
                            next[idx] = { ...f, label: lbl, name: lbl.toLowerCase().replace(/[^a-z0-9]+/g, "_") };
                            setEditing({ ...editing, input_fields: next });
                          }}
                        />
                      </div>
                      <div className="col-md-3">
                        <label className="small">Type</label>
                        <select
                          className="form--control py-1"
                          value={f.type || "text"}
                          onChange={(e) => {
                            const next = [...(editing.input_fields || [])];
                            next[idx] = { ...f, type: e.target.value };
                            setEditing({ ...editing, input_fields: next });
                          }}
                        >
                          <option value="text">Text</option>
                          <option value="textarea">Textarea</option>
                          <option value="file">File</option>
                        </select>
                      </div>
                      <div className="col-md-3">
                        <label className="small d-flex align-items-center gap-1">
                          <input
                            type="checkbox"
                            checked={Boolean(f.required)}
                            onChange={(e) => {
                              const next = [...(editing.input_fields || [])];
                              next[idx] = { ...f, required: e.target.checked };
                              setEditing({ ...editing, input_fields: next });
                            }}
                          />
                          Required
                        </label>
                      </div>
                      <div className="col-md-2">
                        <button
                          type="button"
                          className="btn btn-sm btn--danger w-100"
                          onClick={() =>
                            setEditing({
                              ...editing,
                              input_fields: (editing.input_fields || []).filter((_, j) => j !== idx),
                            })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            <div className="col-12 d-flex justify-content-end gap-2 pt-3 border-top">
              <button type="button" className="btn btn--secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn--base">Save Gateway Configuration</button>
            </div>
          </form>
        )}
      </AdminModal>
    </div>
  );
}

export default function AdminPaymentGatewaysPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading payment gateways...</div>}>
      <AdminPaymentGatewaysInner />
    </Suspense>
  );
}

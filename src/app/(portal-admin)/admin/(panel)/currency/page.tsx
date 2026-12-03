"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";
import AdminModal from "@/components/admin/AdminModal";

interface CurrencyRow {
  _id: string;
  country: string;
  name: string;
  code: string;
  symbol: string;
  type: "FIAT" | "CRYPTO";
  rate: number;
  default: boolean;
  status: boolean;
}

interface WorldCountry {
  id: number;
  name: string;
  currency?: string;
  currency_name?: string;
  currency_symbol?: string;
}

export default function AdminCurrencyPage() {
  const [currencies, setCurrencies] = useState<CurrencyRow[]>([]);
  const [countries, setCountries] = useState<WorldCountry[]>([]);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CurrencyRow | null>(null);
  const [country, setCountry] = useState("Nigeria");
  const [name, setName] = useState("Nigerian Naira");
  const [code, setCode] = useState("NGN");
  const [symbol, setSymbol] = useState("₦");
  const [rate, setRate] = useState("1");
  const [type, setType] = useState<"FIAT" | "CRYPTO">("FIAT");

  const load = (q = "") => {
    fetch(`/api/admin/currencies?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((j) => setCurrencies(j?.data?.currencies || []));
  };

  useEffect(() => {
    fetch("/api/global?type=countries")
      .then((r) => r.json())
      .then((j) => setCountries(j?.data?.countries || []));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const handleCountrySelect = (selectedName: string) => {
    setCountry(selectedName);
    const match = countries.find((c) => c.name === selectedName);
    if (match && type === "FIAT") {
      if (match.currency_name) setName(match.currency_name);
      if (match.currency) setCode(match.currency);
      if (match.currency_symbol) setSymbol(match.currency_symbol);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setCountry("Nigeria");
    setName("Nigerian Naira");
    setCode("NGN");
    setSymbol("₦");
    setRate("1");
    setType("FIAT");
    setFormOpen(true);
  };

  const openEdit = (c: CurrencyRow) => {
    setEditing(c);
    setCountry(c.country || "Nigeria");
    setName(c.name);
    setCode(c.code);
    setSymbol(c.symbol);
    setRate(String(c.rate));
    setType(c.type || "FIAT");
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/currencies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        op: editing ? "update" : "create",
        id: editing?._id,
        country,
        name,
        code,
        symbol,
        rate: Number(rate),
        type,
      }),
    });
    const json = await res.json();
    if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed.");
    toast.success(editing ? "Currency updated!" : "Currency created!");
    setFormOpen(false);
    setEditing(null);
    load(search);
  };

  const setDefaultCurrency = async (id: string) => {
    const res = await fetch("/api/admin/currencies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "default", id }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(json?.message?.success?.[0] || "Default currency updated!");
      load(search);
    } else toast.error(json?.message?.error?.[0] || "Failed.");
  };

  const toggleStatus = async (id: string) => {
    const res = await fetch("/api/admin/currencies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "status", id }),
    });
    const json = await res.json();
    if (res.ok) load(search);
    else toast.error(json?.message?.error?.[0] || "Cannot update.");
  };

  const remove = async (id: string) => {
    const res = await fetch("/api/admin/currencies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "delete", id }),
    });
    const json = await res.json();
    if (res.ok) {
      toast.success("Currency deleted.");
      load(search);
    } else toast.error(json?.message?.error?.[0] || "Cannot delete.");
  };

  const defaultCur = currencies.find((c) => c.default);

  return (
    <div className="table-area">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <h5 className="title mb-0">Setup Currency</h5>
        <div className="d-flex flex-wrap gap-2">
          <input
            className="form--control"
            style={{ width: "220px" }}
            placeholder="Search currency..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button
            type="button"
            className="btn--base"
            onClick={() => (formOpen ? setFormOpen(false) : openCreate())}
          >
            + Add Currency
          </button>
        </div>
      </div>

      <AdminModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Currency (${editing.code})` : "Add New Currency"}
        size="lg"
      >
        <form onSubmit={handleSave}>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="small fw-bold mb-1">Country *</label>
              <select
                className="form--control"
                value={country}
                onChange={(e) => handleCountrySelect(e.target.value)}
              >
                <option value="">Select Country</option>
                {countries.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="col-md-6">
              <label className="small fw-bold mb-1">Currency Name *</label>
              <input className="form--control" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold mb-1">Code *</label>
              <input className="form--control" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="NGN" />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold mb-1">Symbol *</label>
              <input className="form--control" required value={symbol} onChange={(e) => setSymbol(e.target.value)} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold mb-1">Type *</label>
              <select className="form--control" value={type} onChange={(e) => setType(e.target.value as "FIAT" | "CRYPTO")}>
                <option value="FIAT">FIAT</option>
                <option value="CRYPTO">CRYPTO</option>
              </select>
            </div>
            <div className="col-12">
              <label className="small fw-bold mb-1">
                Exchange Rate (1 {defaultCur?.code || "NGN"} = ?) *
              </label>
              <input type="number" step="0.00001" className="form--control" required value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4 pt-3 border-top">
            <button type="button" className="btn btn--secondary" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" className="btn--base">
              {editing ? "Update Currency" : "Add Currency"}
            </button>
          </div>
        </form>
      </AdminModal>

      <div className="table-responsive">
        <table className="custom-table">
          <thead>
            <tr>
              <th>Country</th>
              <th>Name</th>
              <th>Code</th>
              <th>Symbol</th>
              <th>Type</th>
              <th>Rate</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {currencies.map((c) => (
              <tr key={c._id}>
                <td>{c.country}</td>
                <td>
                  {c.name} {c.default && <span className="badge badge--success ms-1">Default</span>}
                </td>
                <td>{c.code}</td>
                <td>{c.symbol}</td>
                <td>{c.type}</td>
                <td>{Number(c.rate).toFixed(5)}</td>
                <td>
                  <SlidingSwitch checked={c.status} activeLabel="Enabled" inactiveLabel="Disabled" onChange={() => toggleStatus(c._id)} disabled={c.default} />
                </td>
                <td>
                  <div className="d-flex gap-1">
                    {!c.default && (
                      <button type="button" className="btn btn-sm btn--success" title="Make Default Currency" onClick={() => setDefaultCurrency(c._id)}>
                        Default
                      </button>
                    )}
                    <button type="button" className="btn btn-sm btn--base" title="Edit Currency" onClick={() => openEdit(c)}>
                      <i className="las la-pencil-alt" />
                    </button>
                    {!c.default && (
                      <button type="button" className="btn btn-sm btn--danger" title="Delete Currency" onClick={() => remove(c._id)}>
                        <i className="las la-trash" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

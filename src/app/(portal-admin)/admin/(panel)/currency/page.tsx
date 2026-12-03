"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";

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

export default function AdminCurrencyPage() {
  const [currencies, setCurrencies] = useState<CurrencyRow[]>([]);
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [country, setCountry] = useState("United States");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [symbol, setSymbol] = useState("$");
  const [rate, setRate] = useState("1");
  const [type, setType] = useState<"FIAT" | "CRYPTO">("FIAT");

  const load = (q = "") => {
    fetch(`/api/admin/currencies?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((j) => setCurrencies(j?.data?.currencies || []));
  };

  useEffect(() => {
    const t = setTimeout(() => load(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/currencies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "create", country, name, code, symbol, rate: Number(rate), type }),
    });
    const json = await res.json();
    if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed.");
    toast.success("Currency created!");
    setFormOpen(false);
    setName("");
    setCode("");
    load(search);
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

  return (
    <div className="table-area">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <h5 className="title mb-0">Setup Currency</h5>
        <div className="d-flex gap-2">
          <input
            className="form--control"
            placeholder="Search currency..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="btn--base" onClick={() => setFormOpen((v) => !v)}>
            + Add Currency
          </button>
        </div>
      </div>

      {formOpen && (
        <form onSubmit={handleAdd} className="p-3 mb-4 border rounded bg-light">
          <div className="row g-3">
            <div className="col-md-4">
              <label className="small fw-bold">Country</label>
              <input className="form--control" required value={country} onChange={(e) => setCountry(e.target.value)} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">Currency Name</label>
              <input className="form--control" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="col-md-2">
              <label className="small fw-bold">Code</label>
              <input className="form--control" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="EUR" />
            </div>
            <div className="col-md-2">
              <label className="small fw-bold">Symbol</label>
              <input className="form--control" required value={symbol} onChange={(e) => setSymbol(e.target.value)} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">Exchange Rate (1 USD = ?)</label>
              <input type="number" step="0.0001" className="form--control" required value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
            <div className="col-md-4">
              <label className="small fw-bold">Type</label>
              <select className="form--control" value={type} onChange={(e) => setType(e.target.value as "FIAT" | "CRYPTO")}>
                <option value="FIAT">FIAT</option>
                <option value="CRYPTO">CRYPTO</option>
              </select>
            </div>
            <div className="col-md-4 d-flex align-items-end">
              <button type="submit" className="btn--base w-100">Save Currency</button>
            </div>
          </div>
        </form>
      )}

      <div className="table-responsive">
        <table className="custom-table">
          <thead>
            <tr>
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
                <td>
                  {c.name} {c.default && <span className="badge badge--success ms-1">Default</span>}
                </td>
                <td>{c.code}</td>
                <td>{c.symbol}</td>
                <td>{c.type}</td>
                <td>{Number(c.rate).toFixed(4)}</td>
                <td>
                  <SlidingSwitch checked={c.status} activeLabel="Enabled" inactiveLabel="Disabled" onChange={() => toggleStatus(c._id)} disabled={c.default} />
                </td>
                <td>
                  {!c.default && (
                    <button type="button" className="btn btn-sm btn--danger" onClick={() => remove(c._id)}>
                      <i className="las la-trash" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

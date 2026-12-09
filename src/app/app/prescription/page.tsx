"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";

interface PrescriptionOrder {
  encounter_id: number;
  encounter_date: string;
  patient_name: string;
  doctor_name: string;
  clinic_name: string;
  prescription_status: number;
  prescription_payment_status: number;
  subtotal: number;
  exclusive_tax_amount: number;
  total_amount: number;
  items: Array<Record<string, unknown>>;
}

export default function PharmaPrescriptionQueuePage() {
  const [rows, setRows] = useState<PrescriptionOrder[]>([]);
  const [medicines, setMedicines] = useState<Array<{ id: number; name: string; quntity: number; selling_price: number }>>([]);
  const [currency, setCurrency] = useState("₦");
  const [search, setSearch] = useState("");
  const [rxStatusFilter, setRxStatusFilter] = useState("");
  const [rxPayFilter, setRxPayFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [addingFor, setAddingFor] = useState<number | null>(null);
  const [extraMed, setExtraMed] = useState({ medicine_id: "", quantity: "1", frequency: "1-0-1", duration: "5" });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/backend/prescriptions?search=${encodeURIComponent(search)}`);
      const d = await res.json();
      if (d.status) {
        setRows(d.data || []);
        setMedicines(d.medicines || []);
        setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
      }
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateOrder = async (encounter_id: number, prescription_status: number, payment_status: number) => {
    const res = await fetch("/api/backend/prescriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_status", encounter_id, prescription_status, payment_status }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      loadData();
    } else {
      toast.error(d.message || "Failed");
    }
  };

  const addExtraMedicine = async (encounter_id: number) => {
    if (!extraMed.medicine_id) return;
    const res = await fetch("/api/backend/prescriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_extra_medicine",
        encounter_id,
        medicine_id: Number(extraMed.medicine_id),
        quantity: Number(extraMed.quantity || 1),
        frequency: extraMed.frequency,
        duration: extraMed.duration,
      }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      setAddingFor(null);
      setExtraMed({ medicine_id: "", quantity: "1", frequency: "1-0-1", duration: "5" });
      loadData();
    } else {
      toast.error(d.message || "Error adding medicine");
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Pharma Prescriptions Queue</h4>
          <p className="text-muted small mb-0">
            Dispense encounter prescriptions, add extra medicines from inventory & collect pharmacy payments
          </p>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <select
            className="form-select form-select-sm w-auto"
            value={rxStatusFilter}
            onChange={(e) => setRxStatusFilter(e.target.value)}
          >
            <option value="">All Dispense Status</option>
            <option value="0">Pending Dispense</option>
            <option value="1">Dispensed</option>
          </select>
          <select
            className="form-select form-select-sm w-auto"
            value={rxPayFilter}
            onChange={(e) => setRxPayFilter(e.target.value)}
          >
            <option value="">All Payment Status</option>
            <option value="0">Unpaid</option>
            <option value="1">Paid</option>
          </select>
          <div className="input-group input-group-sm" style={{ width: 260 }}>
            <span className="input-group-text"><i className="ph ph-magnifying-glass" /></span>
            <input
              className="form-control"
              placeholder="Search patient, doctor or #..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
      ) : (() => {
        const visibleRows = rows.filter((r) => {
          if (rxStatusFilter !== "" && String(Number(r.prescription_status ?? 0)) !== rxStatusFilter) return false;
          if (rxPayFilter !== "" && String(Number(r.prescription_payment_status ?? 0)) !== rxPayFilter) return false;
          return true;
        });
        return visibleRows.length === 0 ? (
        <div className="card border-0 shadow-sm p-5 text-center text-muted">No encounter prescriptions found.</div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {visibleRows.map((r) => (
            <div className="card border-0 shadow-sm" key={r.encounter_id}>
              <div className="card-header bg-transparent d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div>
                  <Link href={`/app/encounter/encounter-detail-page/${r.encounter_id}`} className="fw-bold text-primary text-decoration-none">
                    Encounter #{r.encounter_id}
                  </Link>
                  <span className="text-muted small ms-2">
                    {r.encounter_date} • Patient: <strong>{r.patient_name}</strong> • Dr. {r.doctor_name} ({r.clinic_name})
                  </span>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <span className={`badge ${r.prescription_status === 1 ? "bg-success" : "bg-warning text-dark"}`}>
                    {r.prescription_status === 1 ? "Dispensed" : "Pending Dispense"}
                  </span>
                  <span className={`badge ${r.prescription_payment_status === 1 ? "bg-success" : "bg-danger"}`}>
                    {r.prescription_payment_status === 1 ? "Paid" : "Unpaid"} ({currency}{r.total_amount.toFixed(2)})
                  </span>
                  <button
                    type="button"
                    onClick={() => updateOrder(r.encounter_id, 1, 1)}
                    className="btn btn-sm btn-primary"
                  >
                    <i className="ph ph-check-circle me-1" /> Dispense & Mark Paid
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddingFor(addingFor === r.encounter_id ? null : r.encounter_id)}
                    className="btn btn-sm btn-outline-primary"
                  >
                    <i className="ph ph-plus me-1" /> Add Medicine
                  </button>
                  <a
                    href={`/api/backend/encounters/${r.encounter_id}/prescription-pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm btn-outline-secondary"
                  >
                    <i className="ph ph-file-pdf" />
                  </a>
                </div>
              </div>

              {addingFor === r.encounter_id && (
                <div className="card-body bg-light border-bottom py-2">
                  <div className="row g-2 align-items-end">
                    <div className="col-md-5">
                      <label className="form-label small mb-1">Medicine</label>
                      <select
                        className="form-select form-select-sm"
                        value={extraMed.medicine_id}
                        onChange={(e) => setExtraMed({ ...extraMed, medicine_id: e.target.value })}
                      >
                        <option value="">Select Medicine</option>
                        {medicines.map((m) => (
                          <option key={m.id} value={String(m.id)}>
                            {m.name} (Stock: {m.quntity} | {currency}{m.selling_price})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small mb-1">Qty</label>
                      <input
                        type="number"
                        min={1}
                        className="form-control form-control-sm"
                        value={extraMed.quantity}
                        onChange={(e) => setExtraMed({ ...extraMed, quantity: e.target.value })}
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small mb-1">Frequency</label>
                      <input
                        className="form-control form-control-sm"
                        value={extraMed.frequency}
                        onChange={(e) => setExtraMed({ ...extraMed, frequency: e.target.value })}
                      />
                    </div>
                    <div className="col-md-3">
                      <button
                        type="button"
                        onClick={() => addExtraMedicine(r.encounter_id)}
                        className="btn btn-sm btn-success w-100"
                      >
                        Confirm & Deduct Stock
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="table-responsive">
                <table className="table table-sm mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Medicine</th>
                      <th>Frequency</th>
                      <th>Duration</th>
                      <th>Qty</th>
                      <th>Amount</th>
                      <th>Instruction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.items.map((it) => (
                      <tr key={Number(it.id)}>
                        <td className="fw-semibold">{String(it.name)}</td>
                        <td>{String(it.frequency || "-")}</td>
                        <td>{String(it.duration || "-")} days</td>
                        <td>{String(it.quantity || 1)}</td>
                        <td>{currency}{Number(it.total_amount || 0).toFixed(2)}</td>
                        <td>{String(it.instruction || "-")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      );
      })()}
    </div>
  );
}

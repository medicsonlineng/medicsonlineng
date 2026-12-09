"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { UserCell } from "@/components/backend/UserCell";
import { SortableTh, useClientTableSort } from "@/components/backend/SortableTh";

export default function PharmaBillingRecordsPage() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rows, setRows] = useState<any[]>([]);
  const [currency, setCurrency] = useState("₦");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [payFilter, setPayFilter] = useState("");

  useEffect(() => {
    fetch("/api/backend/prescriptions")
      .then((r) => r.json())
      .then((d) => {
        if (d.status) {
          setRows(d.data || []);
          setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (payFilter !== "" && String(Number(r.prescription_payment_status ?? 0)) !== payFilter) return false;
      if (!q) return true;
      return (
        String(r.encounter_id || "").includes(q) ||
        String(r.patient_name || "").toLowerCase().includes(q) ||
        String(r.doctor_name || "").toLowerCase().includes(q)
      );
    });
  }, [rows, search, payFilter]);

  const { sortedRows, sortBy, sortDir, handleSort } = useClientTableSort(filteredRows);

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Pharma Billing Records</h4>
          <p className="text-muted small mb-0">Prescription dispensing invoices, exclusive pharma taxes & payment records</p>
        </div>
        <Link href="/app/prescription" className="btn btn-sm btn-primary">
          <i className="ph ph-notepad me-1" /> Prescriptions Queue
        </Link>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-header bg-transparent border-bottom py-3">
          <div className="row g-2 align-items-center">
            <div className="col-md-3">
              <select
                className="form-select form-select-sm"
                value={payFilter}
                onChange={(e) => setPayFilter(e.target.value)}
              >
                <option value="">All Payment Status</option>
                <option value="1">Paid</option>
                <option value="0">Pending</option>
              </select>
            </div>
            <div className="col-md-5 ms-auto">
              <div className="input-group input-group-sm">
                <span className="input-group-text"><i className="ph ph-magnifying-glass" /></span>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search encounter #, patient, or doctor..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <SortableTh sortKey="encounter_id" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Encounter #" />
                <SortableTh sortKey="encounter_date" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Date" />
                <SortableTh sortKey="patient_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Patient" />
                <SortableTh sortKey="doctor_name" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Doctor" />
                <th>Items</th>
                <SortableTh sortKey="subtotal" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Subtotal" />
                <SortableTh sortKey="exclusive_tax_amount" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Tax" />
                <SortableTh sortKey="total_amount" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Total" />
                <SortableTh sortKey="prescription_payment_status" sortBy={sortBy} sortDir={sortDir} onSort={handleSort} label="Status" />
                <th className="text-end">Rx PDF</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary" /></td></tr>
              ) : sortedRows.length === 0 ? (
                <tr><td colSpan={10} className="text-center py-5 text-muted">No pharmacy billing records yet.</td></tr>
              ) : (
                sortedRows.map((r) => (
                  <tr key={r.encounter_id}>
                    <td className="fw-semibold text-primary">#{r.encounter_id}</td>
                    <td>{r.encounter_date}</td>
                    <td>
                      <UserCell
                        name={r.patient_name}
                        email={r.patient_email}
                        image={r.patient_image}
                        href={`/app/customers/patient_detail/${r.patient_id}`}
                        size={36}
                      />
                    </td>
                    <td>
                      <UserCell
                        name={`Dr. ${r.doctor_name}`}
                        email={r.doctor_email}
                        image={r.doctor_image}
                        size={34}
                      />
                    </td>
                    <td>{r.items?.length || 0}</td>
                    <td>{currency}{Number(r.subtotal || 0).toFixed(2)}</td>
                    <td>{currency}{Number(r.exclusive_tax_amount || 0).toFixed(2)}</td>
                    <td className="fw-bold">{currency}{Number(r.total_amount || 0).toFixed(2)}</td>
                    <td>
                      <span className={`badge ${r.prescription_payment_status === 1 ? "bg-success-subtle text-success" : "bg-warning-subtle text-warning"}`}>
                        {r.prescription_payment_status === 1 ? "Paid" : "Pending"}
                      </span>
                    </td>
                    <td className="text-end">
                      <a
                        href={`/api/backend/encounters/${r.encounter_id}/prescription-pdf`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-sm btn-outline-primary"
                      >
                        <i className="ph ph-file-pdf" />
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

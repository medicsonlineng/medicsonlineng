"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { UserCell } from "@/components/backend/UserCell";

export default function PharmaBillingRecordsPage() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rows, setRows] = useState<any[]>([]);
  const [currency, setCurrency] = useState("₦");
  const [loading, setLoading] = useState(true);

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

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div>
          <h4 className="fw-bold mb-1">Pharma Billing Records</h4>
          <p className="text-muted small mb-0">Prescription dispensing invoices, exclusive pharma taxes & payment records</p>
        </div>
        <Link href="/app/prescription" className="btn btn-sm btn-primary">
          <i className="ph ph-notepad me-1" /> Prescriptions Queue
        </Link>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Encounter #</th>
                <th>Date</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Items</th>
                <th>Subtotal</th>
                <th>Tax</th>
                <th>Total</th>
                <th>Status</th>
                <th className="text-end">Rx PDF</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="text-center py-4"><div className="spinner-border spinner-border-sm text-primary" /></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={10} className="text-center py-5 text-muted">No pharmacy billing records yet.</td></tr>
              ) : (
                rows.map((r) => (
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

"use client";

import React, { useEffect, useState } from "react";
import { Breadcrumb } from "@/components/frontend/Cards";

export default function PatientMedicineListPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/frontend/patient?section=medicines")
      .then((r) => r.json())
      .then((d) => setRows(d.data || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <Breadcrumb title="My Prescribed Medicines" />
      <section className="section-spacing">
        <div className="container">
          {loading ? (
            <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
          ) : rows.length === 0 ? (
            <div className="section-bg rounded p-5 text-center text-muted">No prescribed medicines found.</div>
          ) : (
            <div className="table-responsive section-bg rounded p-3">
              <table className="table align-middle mb-0">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Frequency</th>
                    <th>Duration</th>
                    <th>Quantity</th>
                    <th>Instructions</th>
                    <th>Encounter</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={Number(m.id)}>
                      <td className="fw-semibold">{String(m.name || "")}</td>
                      <td>{String(m.frequency || "-")}</td>
                      <td>{String(m.duration || "-")} days</td>
                      <td>{String(m.quantity || 1)}</td>
                      <td>{String(m.instruction || "-")}</td>
                      <td>#{String(m.encounter_id || "")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

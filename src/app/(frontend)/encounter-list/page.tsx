"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Breadcrumb } from "@/components/frontend/Cards";

export default function PatientEncounterListPage() {
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/frontend/patient?section=encounters")
      .then((r) => r.json())
      .then((d) => setRows(d.data || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <Breadcrumb title="My Clinical Encounters" />
      <section className="section-spacing">
        <div className="container">
          {loading ? (
            <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
          ) : rows.length === 0 ? (
            <div className="section-bg rounded p-5 text-center text-muted">No clinical encounters recorded yet.</div>
          ) : (
            <div className="row g-4">
              {rows.map((e) => (
                <div key={Number(e.id)} className="col-lg-6">
                  <div className="section-bg rounded p-4 h-100">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="badge bg-primary-subtle text-primary">Encounter #{String(e.id)}</span>
                      <span className={`badge ${Number(e.status) === 1 ? "bg-success" : "bg-secondary"}`}>
                        {Number(e.status) === 1 ? "Active" : "Closed"}
                      </span>
                    </div>
                    <h6 className="fw-semibold mb-1">{String(e.doctor_name)}</h6>
                    <p className="text-muted font-size-13 mb-2">
                      {String(e.clinic_name)} · Date: {String(e.encounter_date || "")}
                    </p>
                    <p className="font-size-14 mb-3">{String(e.description || "Clinical consultation record.")}</p>
                    <div className="d-flex gap-2">
                      {Boolean(e.appointment_id) && (
                        <Link href={`/appointment-details/${e.appointment_id}`} className="btn btn-sm btn-primary">
                          View Full Clinical Details
                        </Link>
                      )}
                      {Boolean(e.appointment_id) && (
                        <a
                          href={`/api/frontend/invoice/${e.appointment_id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-outline-primary"
                        >
                          Invoice PDF
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

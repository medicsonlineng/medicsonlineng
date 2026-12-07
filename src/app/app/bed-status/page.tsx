"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";

interface BedCard {
  id: number;
  bed: string;
  bed_type_name: string;
  clinic_name: string;
  charges: number;
  capacity: number;
  is_under_maintenance: number;
  state: "available" | "occupied" | "maintenance";
  allocation: {
    id: number;
    encounter_id: number | null;
    patient_name: string;
    assign_date: string;
    discharge_date: string;
    charge: number;
    symptoms: string;
  } | null;
}

export default function BedStatusPage() {
  const [beds, setBeds] = useState<BedCard[]>([]);
  const [stats, setStats] = useState({ total: 0, available: 0, occupied: 0, maintenance: 0 });
  const [clinics, setClinics] = useState<Array<{ id: number; name: string }>>([]);
  const [bedTypes, setBedTypes] = useState<Array<{ id: number; type: string }>>([]);
  const [currency, setCurrency] = useState("₦");
  const [clinicId, setClinicId] = useState("");
  const [bedTypeId, setBedTypeId] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (clinicId) qs.set("clinic_id", clinicId);
      if (bedTypeId) qs.set("bed_type_id", bedTypeId);
      if (stateFilter) qs.set("state", stateFilter);
      const res = await fetch(`/api/backend/bed-status?${qs.toString()}`);
      const d = await res.json();
      if (d.status) {
        setBeds(d.beds || []);
        setStats(d.stats || { total: 0, available: 0, occupied: 0, maintenance: 0 });
        setClinics(d.clinics || []);
        setBedTypes(d.bedTypes || []);
        setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
      }
    } finally {
      setLoading(false);
    }
  }, [clinicId, bedTypeId, stateFilter]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const toggleMaint = async (bed: BedCard) => {
    const res = await fetch("/api/backend/bed-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_maintenance",
        bed_id: bed.id,
        value: bed.is_under_maintenance === 1 ? 0 : 1,
      }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      loadBoard();
    }
  };

  const dischargeBed = async (allocationId: number) => {
    const res = await fetch("/api/backend/bed-status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "discharge", allocation_id: allocationId }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      loadBoard();
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div>
          <h4 className="fw-bold mb-1">Bed Status Overview</h4>
          <p className="text-muted small mb-0">Real-time hospital ward availability, patient occupancy & maintenance monitor</p>
        </div>
        <div className="d-flex gap-2">
          <Link href="/app/bed-allocation" className="btn btn-sm btn-primary">
            <i className="ph ph-plus-circle me-1" /> Allocate Bed
          </Link>
          <Link href="/app/bed-master" className="btn btn-sm btn-outline-secondary">
            <i className="ph ph-bed me-1" /> Manage Beds
          </Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="row g-3 mb-4">
        {[
          { label: "Total Beds", val: stats.total, color: "primary", icon: "ph-bed" },
          { label: "Available", val: stats.available, color: "success", icon: "ph-check-circle" },
          { label: "Occupied", val: stats.occupied, color: "danger", icon: "ph-user-focus" },
          { label: "Maintenance", val: stats.maintenance, color: "warning", icon: "ph-wrench" },
        ].map((k) => (
          <div className="col-sm-6 col-xl-3" key={k.label}>
            <div className="card border-0 shadow-sm h-100">
              <div className="card-body d-flex align-items-center justify-content-between">
                <div>
                  <div className="text-muted small">{k.label}</div>
                  <h3 className={`fw-bold mb-0 text-${k.color}`}>{k.val}</h3>
                </div>
                <div className={`rounded-circle bg-${k.color}-subtle text-${k.color} d-flex align-items-center justify-content-center`} style={{ width: 46, height: 46 }}>
                  <i className={`ph ${k.icon} fs-4`} />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body row g-2">
          <div className="col-md-4">
            <select className="form-select form-select-sm" value={clinicId} onChange={(e) => setClinicId(e.target.value)}>
              <option value="">All Clinics</option>
              {clinics.map((c) => (
                <option key={c.id} value={String(c.id)}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="col-md-4">
            <select className="form-select form-select-sm" value={bedTypeId} onChange={(e) => setBedTypeId(e.target.value)}>
              <option value="">All Bed Types</option>
              {bedTypes.map((bt) => (
                <option key={bt.id} value={String(bt.id)}>{bt.type}</option>
              ))}
            </select>
          </div>
          <div className="col-md-4">
            <select className="form-select form-select-sm" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
              <option value="">All States</option>
              <option value="available">Available</option>
              <option value="occupied">Occupied</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </div>
        </div>
      </div>

      {/* Visual Bed Grid */}
      {loading ? (
        <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
      ) : beds.length === 0 ? (
        <div className="card border-0 shadow-sm p-5 text-center text-muted">No beds found matching filters.</div>
      ) : (
        <div className="row g-3">
          {beds.map((b) => {
            const borderCls =
              b.state === "available"
                ? "border-success"
                : b.state === "occupied"
                ? "border-danger"
                : "border-warning";
            const badgeCls =
              b.state === "available"
                ? "bg-success-subtle text-success"
                : b.state === "occupied"
                ? "bg-danger-subtle text-danger"
                : "bg-warning-subtle text-warning";

            return (
              <div className="col-md-6 col-xl-3" key={b.id}>
                <div className={`card h-100 shadow-sm border-top border-4 ${borderCls}`}>
                  <div className="card-body d-flex flex-column">
                    <div className="d-flex justify-content-between align-items-start mb-2">
                      <div>
                        <h6 className="fw-bold mb-0">{b.bed}</h6>
                        <small className="text-muted">{b.bed_type_name} • {b.clinic_name}</small>
                      </div>
                      <span className={`badge text-capitalize ${badgeCls}`}>{b.state}</span>
                    </div>

                    <div className="small text-muted mb-3">
                      Rate: <strong>{currency}{b.charges.toFixed(2)}/day</strong> • Cap: {b.capacity}
                    </div>

                    {b.allocation ? (
                      <div className="bg-light rounded p-2 small mb-3">
                        <div className="fw-semibold">{b.allocation.patient_name}</div>
                        <div className="text-muted">
                          {b.allocation.assign_date} → {b.allocation.discharge_date || "Ongoing"}
                        </div>
                        {b.allocation.symptoms && <div className="text-muted fst-italic">{b.allocation.symptoms}</div>}
                      </div>
                    ) : (
                      <div className="small text-muted mb-3 flex-grow-1">
                        {b.state === "maintenance" ? "Bed currently undergoing cleaning / maintenance." : "Ready for patient admission."}
                      </div>
                    )}

                    <div className="mt-auto d-flex gap-1">
                      {b.allocation && (
                        <button
                          type="button"
                          onClick={() => dischargeBed(b.allocation!.id)}
                          className="btn btn-sm btn-outline-danger flex-grow-1"
                        >
                          Discharge
                        </button>
                      )}
                      {b.allocation?.encounter_id && (
                        <Link
                          href={`/app/encounter/encounter-detail-page/${b.allocation.encounter_id}`}
                          className="btn btn-sm btn-outline-primary"
                          title="Open Encounter"
                        >
                          <i className="ph ph-stethoscope" />
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleMaint(b)}
                        className="btn btn-sm btn-outline-secondary"
                        title="Toggle Maintenance"
                      >
                        <i className="ph ph-wrench" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

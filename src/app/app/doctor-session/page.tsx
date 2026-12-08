"use client";

import React, { useState, useEffect } from "react";
import { toast } from "sonner";

interface DaySchedule {
  day: string;
  start_time: string;
  end_time: string;
  is_holiday: number;
  breaks: Array<{ start_break: string; end_break: string }>;
}

interface HolidayRow {
  id: number;
  doctor_id: number;
  date: string;
  start_time: string;
  end_time: string;
}

export default function DoctorSessionPage() {
  const [clinics, setClinics] = useState<Array<{ id: number; name: string }>>([]);
  const [doctors, setDoctors] = useState<Array<{ id: number; name: string }>>([]);
  const [clinicId, setClinicId] = useState<number>(0);
  const [doctorId, setDoctorId] = useState<number>(0);
  const [schedule, setSchedule] = useState<DaySchedule[]>([]);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [newHoliday, setNewHoliday] = useState({ date: "", start_time: "00:00", end_time: "23:59" });
  const [saving, setSaving] = useState(false);

  const load = (cId = clinicId, dId = doctorId) => {
    const qs = new URLSearchParams();
    if (cId) qs.set("clinic_id", String(cId));
    if (dId) qs.set("doctor_id", String(dId));
    fetch(`/api/backend/doctor-sessions?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status) {
          const cl = d.clinics || [];
          const dc = d.doctors || [];
          setClinics(cl);
          setDoctors(dc);
          if (d.selected_clinic_id && d.selected_clinic_id !== cId) setClinicId(d.selected_clinic_id);
          else if (cl.length && !cl.some((c: { id: number }) => c.id === cId)) setClinicId(cl[0].id);
          if (d.selected_doctor_id && d.selected_doctor_id !== dId) setDoctorId(d.selected_doctor_id);
          else if (dc.length && !dc.some((doc: { id: number }) => doc.id === dId)) setDoctorId(dc[0].id);
          setSchedule(d.schedule || []);
          setHolidays(d.holidays || []);
        }
      });
  };

  useEffect(() => {
    load(clinicId, doctorId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicId, doctorId]);

  const updateDay = (idx: number, patch: Partial<DaySchedule>) => {
    setSchedule((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const addBreak = (idx: number) => {
    setSchedule((prev) =>
      prev.map((row, i) =>
        i === idx
          ? { ...row, breaks: [...row.breaks, { start_break: "13:00", end_break: "14:00" }] }
          : row
      )
    );
  };

  const removeBreak = (idx: number, bIdx: number) => {
    setSchedule((prev) =>
      prev.map((row, i) =>
        i === idx ? { ...row, breaks: row.breaks.filter((_, j) => j !== bIdx) } : row
      )
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/backend/doctor-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clinic_id: clinicId, doctor_id: doctorId, schedule }),
      });
      const d = await res.json();
      if (d.status) toast.success(d.message);
      else toast.error(d.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHoliday.date || !doctorId) return;
    const res = await fetch("/api/backend/doctor-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_holiday", doctor_id: doctorId, ...newHoliday }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      setNewHoliday({ date: "", start_time: "00:00", end_time: "23:59" });
      load(clinicId, doctorId);
    } else toast.error(d.message);
  };

  const handleDeleteHoliday = async (id: number) => {
    const res = await fetch("/api/backend/doctor-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_holiday", id }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success(d.message);
      load(clinicId, doctorId);
    } else toast.error(d.message);
  };

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-4">
        <div>
          <h4 className="fw-bold mb-1">Doctor Sessions &amp; Weekly Schedule</h4>
          <p className="text-muted small mb-0">Configure working hours, holidays, and break windows per clinic and doctor.</p>
        </div>
        <button type="button" onClick={handleSave} disabled={saving} className="btn btn-primary">
          {saving ? "Saving..." : "Save Weekly Schedule"}
        </button>
      </div>

      <div className="card border-0 shadow-sm mb-4">
        <div className="card-body">
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label fw-semibold small">Clinic</label>
              <select className="form-select" value={clinicId} onChange={(e) => setClinicId(Number(e.target.value))}>
                {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label fw-semibold small">Doctor</label>
              <select className="form-select" value={doctorId} onChange={(e) => setDoctorId(Number(e.target.value))}>
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="card border-0 shadow-sm">
        <div className="card-body d-flex flex-column gap-3">
          {schedule.length === 0 && (
            <div className="text-center py-5 text-muted">
              No assigned clinics or doctors found yet to configure weekly sessions.
            </div>
          )}
          {schedule.map((row, idx) => (
            <div key={row.day} className="border rounded p-3">
              <div className="row g-2 align-items-center">
                <div className="col-md-2 fw-bold">{row.day}</div>
                <div className="col-md-2">
                  <div className="form-check form-switch">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      checked={row.is_holiday === 0}
                      onChange={(e) => updateDay(idx, { is_holiday: e.target.checked ? 0 : 1 })}
                    />
                    <label className="form-check-label small">
                      {row.is_holiday === 0 ? "Working" : "Day Off"}
                    </label>
                  </div>
                </div>
                {row.is_holiday === 0 && (
                  <>
                    <div className="col-md-3">
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={row.start_time}
                        onChange={(e) => updateDay(idx, { start_time: e.target.value })}
                      />
                    </div>
                    <div className="col-md-3">
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={row.end_time}
                        onChange={(e) => updateDay(idx, { end_time: e.target.value })}
                      />
                    </div>
                    <div className="col-md-2 text-end">
                      <button type="button" onClick={() => addBreak(idx)} className="btn btn-sm btn-outline-primary">
                        + Break
                      </button>
                    </div>
                  </>
                )}
              </div>

              {row.is_holiday === 0 && row.breaks.length > 0 && (
                <div className="mt-2 pt-2 border-top d-flex flex-column gap-2">
                  {row.breaks.map((b, bIdx) => (
                    <div key={bIdx} className="d-flex align-items-center gap-2 small">
                      <span className="text-muted">Break #{bIdx + 1}:</span>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        style={{ width: 130 }}
                        value={b.start_break}
                        onChange={(e) => {
                          const next = [...row.breaks];
                          next[bIdx] = { ...next[bIdx], start_break: e.target.value };
                          updateDay(idx, { breaks: next });
                        }}
                      />
                      <span>to</span>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        style={{ width: 130 }}
                        value={b.end_break}
                        onChange={(e) => {
                          const next = [...row.breaks];
                          next[bIdx] = { ...next[bIdx], end_break: e.target.value };
                          updateDay(idx, { breaks: next });
                        }}
                      />
                      <button type="button" onClick={() => removeBreak(idx, bIdx)} className="btn btn-sm btn-outline-danger">
                        <i className="ph ph-x" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Doctor Holidays / Leave Schedule (moved cleanly from Settings into Sessions for Doctor/Vendor access) */}
      {doctorId > 0 && (
        <div className="card border-0 shadow-sm mt-4">
          <div className="card-header bg-transparent border-bottom py-3">
            <h5 className="mb-0 fw-semibold">Doctor Holidays &amp; Leave Dates</h5>
          </div>
          <div className="card-body">
            <form onSubmit={handleAddHoliday} className="row g-2 align-items-end mb-3">
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Holiday Date</label>
                <input
                  type="date"
                  required
                  className="form-control form-control-sm"
                  value={newHoliday.date}
                  onChange={(e) => setNewHoliday((h) => ({ ...h, date: e.target.value }))}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Start Time</label>
                <input
                  type="time"
                  className="form-control form-control-sm"
                  value={newHoliday.start_time}
                  onChange={(e) => setNewHoliday((h) => ({ ...h, start_time: e.target.value }))}
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">End Time</label>
                <input
                  type="time"
                  className="form-control form-control-sm"
                  value={newHoliday.end_time}
                  onChange={(e) => setNewHoliday((h) => ({ ...h, end_time: e.target.value }))}
                />
              </div>
              <div className="col-md-2">
                <button type="submit" className="btn btn-sm btn-primary w-100">Add Holiday</button>
              </div>
            </form>
            {holidays.length === 0 ? (
              <p className="text-muted small mb-0">No upcoming holidays scheduled for this doctor.</p>
            ) : (
              <div className="d-flex flex-wrap gap-2">
                {holidays.map((h) => (
                  <div key={h.id} className="badge bg-light text-dark border p-2 d-flex align-items-center gap-2">
                    <span>{h.date} ({h.start_time} - {h.end_time})</span>
                    <button
                      type="button"
                      className="btn-close"
                      style={{ fontSize: 10 }}
                      aria-label="Remove holiday"
                      onClick={() => handleDeleteHoliday(h.id)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

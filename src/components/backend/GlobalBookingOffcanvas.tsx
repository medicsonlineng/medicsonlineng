"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers/AppProvider";

function formatSlot12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

export function GlobalBookingOffcanvas({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}) {
  const router = useRouter();
  const { formatCurrency } = useApp();
  const [mounted, setMounted] = useState(false);

  const [patients, setPatients] = useState<Array<Record<string, unknown>>>([]);
  const [clinics, setClinics] = useState<Array<Record<string, unknown>>>([]);
  const [doctors, setDoctors] = useState<Array<Record<string, unknown>>>([]);
  const [services, setServices] = useState<Array<Record<string, unknown>>>([]);
  const [slots, setSlots] = useState<string[]>([]);

  const [loadingOpts, setLoadingOpts] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [patientFilter, setPatientFilter] = useState("");

  const [form, setForm] = useState({
    user_id: "",
    clinic_id: "",
    doctor_id: "",
    service_id: "",
    appointment_date: new Date().toISOString().slice(0, 10),
    appointment_time: "09:00",
    status: "confirmed",
    payment_status: "0",
    transaction_type: "cash",
    description: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchFormOptions = useCallback(async () => {
    setLoadingOpts(true);
    setLoadError("");
    try {
      const res = await fetch("/api/backend/select-options?resources=customers,clinics,doctors,services", {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json();
      if (!json?.status || !json?.data) {
        setLoadError("Unable to load booking lists. Please retry.");
        return;
      }
      setPatients(json.data.customers || []);
      setClinics(json.data.clinics || []);
      setDoctors(json.data.doctors || []);
      setServices(json.data.services || []);
    } catch {
      setLoadError("Network error loading booking lists.");
    } finally {
      setLoadingOpts(false);
    }
  }, []);

  // Pre-load options as soon as staff portal mounts AND refresh if empty when opened
  useEffect(() => {
    fetchFormOptions();
  }, [fetchFormOptions]);

  useEffect(() => {
    if (open && patients.length === 0 && !loadingOpts) {
      fetchFormOptions();
    }
  }, [open, patients.length, loadingOpts, fetchFormOptions]);

  useEffect(() => {
    if (!open || !form.clinic_id || !form.doctor_id || !form.appointment_date) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    fetch("/api/frontend/slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clinic_id: Number(form.clinic_id),
        doctor_id: Number(form.doctor_id),
        service_id: form.service_id ? Number(form.service_id) : null,
        appointment_date: form.appointment_date,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        const raw: string[] = Array.isArray(d.rawSlots) ? d.rawSlots : [];
        setSlots(raw);
        if (raw.length > 0) {
          setForm((prev) => ({
            ...prev,
            appointment_time: raw.includes(prev.appointment_time) ? prev.appointment_time : raw[0],
          }));
        }
      })
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [open, form.clinic_id, form.doctor_id, form.service_id, form.appointment_date]);

  const filteredPatients = useMemo(() => {
    const q = patientFilter.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => {
      const text = `${p.first_name || ""} ${p.last_name || ""} ${p.email || ""} ${p.mobile || ""} ${p.id || ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [patients, patientFilter]);

  const selectedService = useMemo(
    () => services.find((s) => String(s.id) === form.service_id),
    [services, form.service_id]
  );

  if (!open || !mounted) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.user_id || !form.clinic_id || !form.doctor_id || !form.service_id) {
      toast.error("Please select Patient, Clinic, Doctor, and Service.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/backend/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...form,
          user_id: Number(form.user_id),
          clinic_id: Number(form.clinic_id),
          doctor_id: Number(form.doctor_id),
          service_id: Number(form.service_id),
          payment_status: Number(form.payment_status),
        }),
      });
      const data = await res.json();
      if (!data.status) {
        toast.error(data.message || "Failed to create appointment");
        return;
      }
      toast.success("Appointment created successfully!");
      setForm({
        user_id: "",
        clinic_id: "",
        doctor_id: "",
        service_id: "",
        appointment_date: new Date().toISOString().slice(0, 10),
        appointment_time: "09:00",
        status: "confirmed",
        payment_status: "0",
        transaction_type: "cash",
        description: "",
      });
      setPatientFilter("");
      onClose();
      onCreated?.();
      router.refresh();
    } catch {
      toast.error("Error saving appointment.");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <>
      <div className="react-offcanvas-backdrop" style={{ zIndex: 1085 }} onClick={onClose} />
      <div className="offcanvas offcanvas-end show" style={{ width: 520, maxWidth: "100vw", zIndex: 1090 }}>
        <div className="offcanvas-header border-bottom">
          <div>
            <h5 className="offcanvas-title fw-semibold mb-0">New Appointment</h5>
            <small className="text-muted">Book appointment on behalf of a patient</small>
          </div>
          <button type="button" className="btn-close" onClick={onClose} aria-label="Close" />
        </div>

        <form onSubmit={handleSubmit} className="offcanvas-body d-flex flex-column gap-3">
          {loadError && (
            <div className="alert alert-warning d-flex justify-content-between align-items-center py-2 mb-0 small">
              <span>{loadError}</span>
              <button type="button" onClick={fetchFormOptions} className="btn btn-sm btn-outline-dark">
                Retry
              </button>
            </div>
          )}

          <div>
            <div className="d-flex justify-content-between align-items-center mb-1">
              <label className="form-label mb-0 fw-semibold small">
                Select Patient <span className="text-danger">*</span>
              </label>
              <span className="text-muted" style={{ fontSize: 11 }}>
                {loadingOpts ? "Loading..." : `${patients.length} patients`}
              </span>
            </div>
            {patients.length > 5 && (
              <input
                type="search"
                className="form-control form-control-sm mb-2"
                placeholder="Filter patient by name, email or phone..."
                value={patientFilter}
                onChange={(e) => setPatientFilter(e.target.value)}
              />
            )}
            <select
              className="form-select"
              required
              disabled={loadingOpts}
              value={form.user_id}
              onChange={(e) => setForm({ ...form, user_id: e.target.value })}
            >
              <option value="">
                {loadingOpts
                  ? "Loading patients..."
                  : filteredPatients.length === 0
                  ? "No matching patients found"
                  : "Choose Patient"}
              </option>
              {filteredPatients.map((p) => (
                <option key={Number(p.id)} value={String(p.id)}>
                  {String(p.first_name || "")} {String(p.last_name || "")} — {String(p.email || "")}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label fw-semibold small">
              Select Clinic / Hospital <span className="text-danger">*</span>
            </label>
            <select
              className="form-select"
              required
              disabled={loadingOpts}
              value={form.clinic_id}
              onChange={(e) => setForm({ ...form, clinic_id: e.target.value })}
            >
              <option value="">{loadingOpts ? "Loading clinics..." : "Choose Clinic"}</option>
              {clinics.map((c) => (
                <option key={Number(c.id)} value={String(c.id)}>
                  {String(c.name || "")}{c.address ? ` — ${String(c.address)}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label fw-semibold small">
              Select Doctor <span className="text-danger">*</span>
            </label>
            <select
              className="form-select"
              required
              disabled={loadingOpts}
              value={form.doctor_id}
              onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
            >
              <option value="">{loadingOpts ? "Loading doctors..." : "Choose Doctor"}</option>
              {doctors.map((d) => (
                <option key={Number(d.id)} value={String(d.id)}>
                  Dr. {String(d.first_name || "")} {String(d.last_name || "")} ({String(d.email || "")})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label fw-semibold small">
              Select Service <span className="text-danger">*</span>
            </label>
            <select
              className="form-select"
              required
              disabled={loadingOpts}
              value={form.service_id}
              onChange={(e) => setForm({ ...form, service_id: e.target.value })}
            >
              <option value="">{loadingOpts ? "Loading services..." : "Choose Service"}</option>
              {services.map((s) => (
                <option key={Number(s.id)} value={String(s.id)}>
                  {String(s.name || "")} ({formatCurrency(Number(s.charges || 0))})
                </option>
              ))}
            </select>
          </div>

          {selectedService && (
            <div className="bg-primary-subtle rounded px-3 py-2 d-flex justify-content-between align-items-center small">
              <span className="fw-semibold text-primary">
                Estimated Fee ({Number(selectedService.duration_min || 30)} min)
              </span>
              <strong className="text-primary">{formatCurrency(Number(selectedService.charges || 0))}</strong>
            </div>
          )}

          <div className="row g-2">
            <div className="col-6">
              <label className="form-label fw-semibold small">Date *</label>
              <input
                type="date"
                className="form-control"
                required
                value={form.appointment_date}
                onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
              />
            </div>
            <div className="col-6">
              <label className="form-label fw-semibold small">Time Slot *</label>
              {loadingSlots ? (
                <select className="form-select" disabled>
                  <option>Loading slots...</option>
                </select>
              ) : slots.length > 0 ? (
                <select
                  className="form-select"
                  required
                  value={form.appointment_time}
                  onChange={(e) => setForm({ ...form, appointment_time: e.target.value })}
                >
                  {slots.map((sl) => (
                    <option key={sl} value={sl}>{formatSlot12h(sl)}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="time"
                  className="form-control"
                  required
                  value={form.appointment_time}
                  onChange={(e) => setForm({ ...form, appointment_time: e.target.value })}
                />
              )}
            </div>
          </div>

          <div className="row g-2">
            <div className="col-6">
              <label className="form-label fw-semibold small">Status</label>
              <select
                className="form-select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="check_in">Check In</option>
                <option value="checkout">Checkout</option>
              </select>
            </div>
            <div className="col-6">
              <label className="form-label fw-semibold small">Payment Status</label>
              <select
                className="form-select"
                value={form.payment_status}
                onChange={(e) => setForm({ ...form, payment_status: e.target.value })}
              >
                <option value="0">Pending</option>
                <option value="1">Paid</option>
              </select>
            </div>
          </div>

          <div>
            <label className="form-label fw-semibold small">Clinical Notes</label>
            <textarea
              className="form-control"
              rows={2}
              placeholder="Optional symptoms or appointment instructions..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="mt-auto pt-3 border-top d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-light" onClick={onClose}>Close</button>
            <button type="submit" disabled={saving || loadingOpts} className="btn btn-primary px-4">
              {saving ? "Saving..." : "Save Appointment"}
            </button>
          </div>
        </form>
      </div>
    </>,
    document.body
  );
}

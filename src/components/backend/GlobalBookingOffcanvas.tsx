"use client";

import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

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
  const [patients, setPatients] = useState<Array<Record<string, unknown>>>([]);
  const [clinics, setClinics] = useState<Array<Record<string, unknown>>>([]);
  const [doctors, setDoctors] = useState<Array<Record<string, unknown>>>([]);
  const [services, setServices] = useState<Array<Record<string, unknown>>>([]);
  const [slots, setSlots] = useState<string[]>([]);

  const [form, setForm] = useState({
    user_id: "",
    clinic_id: "",
    doctor_id: "",
    service_id: "",
    appointment_date: new Date().toISOString().slice(0, 10),
    appointment_time: "",
    status: "confirmed",
    payment_status: "0",
    transaction_type: "cash",
    description: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    Promise.all([
      fetch("/api/backend/crud/customers?limit=100").then((r) => r.json()),
      fetch("/api/backend/crud/clinics?limit=100").then((r) => r.json()),
      fetch("/api/backend/crud/doctors?limit=100").then((r) => r.json()),
      fetch("/api/backend/crud/services?limit=100").then((r) => r.json()),
    ]).then(([p, c, d, s]) => {
      setPatients(p.data || []);
      setClinics(c.data || []);
      setDoctors(d.data || []);
      setServices(s.data || []);
    });
  }, [open]);

  useEffect(() => {
    if (!form.clinic_id || !form.doctor_id || !form.appointment_date) return;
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
        setSlots(d.rawSlots || []);
        if (d.rawSlots?.length) {
          setForm((prev) => ({ ...prev, appointment_time: prev.appointment_time || d.rawSlots[0] }));
        }
      });
  }, [form.clinic_id, form.doctor_id, form.service_id, form.appointment_date]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/backend/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
      onClose();
      onCreated?.();
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="react-offcanvas-backdrop" onClick={onClose} />
      <div className="offcanvas offcanvas-end show" style={{ width: 520 }}>
        <div className="offcanvas-header border-bottom">
          <h5 className="offcanvas-title fw-semibold">New Appointment</h5>
          <button type="button" className="btn-close" onClick={onClose} />
        </div>
        <form onSubmit={handleSubmit} className="offcanvas-body d-flex flex-column gap-3">
          <div>
            <label className="form-label">Select Patient *</label>
            <select
              className="form-select"
              required
              value={form.user_id}
              onChange={(e) => setForm({ ...form, user_id: e.target.value })}
            >
              <option value="">Choose Patient</option>
              {patients.map((p) => (
                <option key={Number(p.id)} value={String(p.id)}>
                  {String(p.first_name)} {String(p.last_name)} ({String(p.email)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Select Clinic *</label>
            <select
              className="form-select"
              required
              value={form.clinic_id}
              onChange={(e) => setForm({ ...form, clinic_id: e.target.value })}
            >
              <option value="">Choose Clinic</option>
              {clinics.map((c) => (
                <option key={Number(c.id)} value={String(c.id)}>{String(c.name)}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Select Doctor *</label>
            <select
              className="form-select"
              required
              value={form.doctor_id}
              onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
            >
              <option value="">Choose Doctor</option>
              {doctors.map((d) => (
                <option key={Number(d.id)} value={String(d.id)}>
                  Dr. {String(d.first_name)} {String(d.last_name)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Select Service *</label>
            <select
              className="form-select"
              required
              value={form.service_id}
              onChange={(e) => setForm({ ...form, service_id: e.target.value })}
            >
              <option value="">Choose Service</option>
              {services.map((s) => (
                <option key={Number(s.id)} value={String(s.id)}>{String(s.name)}</option>
              ))}
            </select>
          </div>

          <div className="row g-2">
            <div className="col-6">
              <label className="form-label">Date *</label>
              <input
                type="date"
                className="form-control"
                required
                value={form.appointment_date}
                onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
              />
            </div>
            <div className="col-6">
              <label className="form-label">Time Slot *</label>
              {slots.length > 0 ? (
                <select
                  className="form-select"
                  required
                  value={form.appointment_time}
                  onChange={(e) => setForm({ ...form, appointment_time: e.target.value })}
                >
                  {slots.map((sl) => (
                    <option key={sl} value={sl}>{sl}</option>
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
              <label className="form-label">Status</label>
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
              <label className="form-label">Payment Status</label>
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
            <label className="form-label">Notes</label>
            <textarea
              className="form-control"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="mt-auto pt-3 border-top d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-light" onClick={onClose}>Close</button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? "Saving..." : "Save Appointment"}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

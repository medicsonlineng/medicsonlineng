"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { clearSwrClientCache, fetchCachedSelectResources } from "@/lib/client-select-cache";

interface SelectCustomer {
  id: number;
  first_name?: string;
  last_name?: string;
  email?: string;
  mobile?: string;
}

interface SelectClinic {
  id: number;
  name?: string;
  address?: string;
}

interface SelectDoctor {
  id: number;
  first_name?: string;
  last_name?: string;
  email?: string;
}

interface SelectService {
  id: number;
  name?: string;
  charges?: number;
  duration_min?: number;
}

interface PaymentMethodOption {
  method_id: string;
  label: string;
  description?: string;
  icon?: string;
}

interface OtherPatientOpt {
  id: number;
  first_name?: string;
  last_name?: string;
  relation?: string;
}

interface PricingPreview {
  service_price: number;
  discount_amount: number;
  service_amount: number;
  total_inclusive_tax: number;
  inclusive_tax_data: Array<{ title: string; type: string; value: number; amount: number }>;
  total_exclusive_tax: number;
  exclusive_tax_data: Array<{ title: string; type: string; value: number; amount: number }>;
  total_amount: number;
}

function formatSlot12h(timeStr: string): string {
  const clean = String(timeStr || "").slice(0, 5);
  const parts = clean.split(":");
  if (parts.length < 2) return timeStr;
  const h = Number(parts[0]);
  const m = parts[1];
  if (!Number.isFinite(h)) return timeStr;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m} ${period}`;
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
  const { user, formatCurrency } = useApp();
  const [mounted, setMounted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);

  const [customers, setCustomers] = useState<SelectCustomer[]>([]);
  const [clinics, setClinics] = useState<SelectClinic[]>([]);
  const [doctors, setDoctors] = useState<SelectDoctor[]>([]);
  const [services, setServices] = useState<SelectService[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodOption[]>([]);
  const [otherPatients, setOtherPatients] = useState<OtherPatientOpt[]>([]);

  const [bookForOther, setBookForOther] = useState(false);
  const [otherPatientId, setOtherPatientId] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [pricing, setPricing] = useState<PricingPreview | null>(null);
  const [showTaxes, setShowTaxes] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const isDoctorOnly =
    roles.includes("doctor") &&
    !roles.includes("admin") &&
    !roles.includes("demo_admin") &&
    !roles.includes("vendor");

  const [form, setForm] = useState({
    user_id: "",
    clinic_id: "",
    doctor_id: "",
    service_id: "",
    appointment_date: today,
    appointment_time: "09:00",
    status: "confirmed",
    payment_status: "0",
    transaction_type: "",
    description: "",
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setLoadingOptions(true);
    fetchCachedSelectResources(
      ["customers", "clinics", "doctors", "services", "payment_methods"],
      user?.id || "anon"
    )
      .then((dataByRes) => {
        const custs = (dataByRes.customers || []) as unknown as SelectCustomer[];
        const clins = (dataByRes.clinics || []) as unknown as SelectClinic[];
        const docs = (dataByRes.doctors || []) as unknown as SelectDoctor[];
        const svcs = (dataByRes.services || []) as unknown as SelectService[];
        const rawPms = (dataByRes.payment_methods || []) as Array<{
          method_id?: string;
          label?: string;
          description?: string;
          icon?: string;
        }>;
        const pms: PaymentMethodOption[] = rawPms.map((g) => ({
          method_id: String(g.method_id || "").toLowerCase(),
          label: String(g.label || g.method_id || ""),
          description: g.description,
          icon: g.icon,
        }));

        setCustomers(custs);
        setClinics(clins);
        setDoctors(docs);
        setServices(svcs);
        setPaymentMethods(pms);

        setForm((prev) => ({
          ...prev,
          clinic_id: prev.clinic_id || (clins.length === 1 ? String(clins[0].id) : ""),
          doctor_id:
            isDoctorOnly && user?.id
              ? String(user.id)
              : prev.doctor_id || "",
          transaction_type:
            pms.some((p) => p.method_id === prev.transaction_type.toLowerCase())
              ? prev.transaction_type
              : pms[0]?.method_id || "",
        }));
      })
      .finally(() => setLoadingOptions(false));
  }, [open, isDoctorOnly, user?.id]);

  // Fetch other patients when customer is chosen
  useEffect(() => {
    if (!open || !form.user_id) {
      setOtherPatients([]);
      setOtherPatientId("");
      setBookForOther(false);
      return;
    }
    fetch(`/api/backend/appointments?other_patients_for=${form.user_id}`, {
      credentials: "include",
    })
      .then((r) => r.json())
      .then((d) => {
        setOtherPatients(Array.isArray(d?.data) ? d.data : []);
      })
      .catch(() => setOtherPatients([]));
  }, [open, form.user_id]);

  // Fetch available slots whenever clinic + doctor + date selected
  useEffect(() => {
    if (!open || !form.clinic_id || !form.appointment_date) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    fetch("/api/frontend/slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clinic_id: Number(form.clinic_id),
        doctor_id: form.doctor_id ? Number(form.doctor_id) : 0,
        service_id: form.service_id ? Number(form.service_id) : undefined,
        appointment_date: form.appointment_date,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        const raw: string[] = Array.isArray(d?.rawSlots) ? d.rawSlots : [];
        setSlots(raw);
        if (raw.length > 0 && (!form.appointment_time || !raw.includes(form.appointment_time))) {
          setForm((prev) => ({ ...prev, appointment_time: raw[0] }));
        }
      })
      .catch(() => setSlots([]))
      .finally(() => setLoadingSlots(false));
  }, [open, form.clinic_id, form.doctor_id, form.service_id, form.appointment_date]);

  // Fetch live PHP-exact service pricing + tax breakdown
  useEffect(() => {
    if (!open || !form.service_id) {
      setPricing(null);
      return;
    }
    fetch("/api/frontend/pricing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: Number(form.service_id),
        ...(form.clinic_id ? { clinic_id: Number(form.clinic_id) } : {}),
        ...(form.doctor_id ? { doctor_id: Number(form.doctor_id) } : {}),
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d?.status) {
          setPricing(d);
        } else {
          setPricing(null);
        }
      })
      .catch(() => setPricing(null));
  }, [open, form.service_id, form.clinic_id, form.doctor_id]);

  if (!open || !mounted) return null;

  const selectedPatient = customers.find((c) => String(c.id) === String(form.user_id));
  const selectedSvc = services.find((s) => String(s.id) === String(form.service_id));
  const servicePrice = pricing ? pricing.service_price : Number(selectedSvc?.charges || 0);
  const discountAmt = pricing ? pricing.discount_amount : 0;
  const subtotalAmt = pricing ? pricing.service_amount : Math.max(0, servicePrice - discountAmt);
  const exclusiveTaxAmt = pricing ? pricing.total_exclusive_tax : 0;
  const totalAmt = pricing ? pricing.total_amount : subtotalAmt + exclusiveTaxAmt;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.user_id || !form.clinic_id || !form.doctor_id || !form.service_id) {
      toast.error("Please select patient, clinic, doctor, and service.");
      return;
    }
    if (!form.transaction_type) {
      toast.error("No active payment option is configured by administrator.");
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
          otherpatient_id: bookForOther && otherPatientId ? Number(otherPatientId) : null,
          user_id: Number(form.user_id),
          clinic_id: Number(form.clinic_id),
          doctor_id: Number(form.doctor_id),
          service_id: Number(form.service_id),
          payment_status: Number(form.payment_status),
        }),
      });
      const d = await res.json();
      if (!d.status) {
        toast.error(d.message || "Could not create appointment.");
        return;
      }
      toast.success("Appointment created successfully!");
      clearSwrClientCache();
      setForm({
        user_id: "",
        clinic_id: clinics.length === 1 ? String(clinics[0].id) : "",
        doctor_id: isDoctorOnly && user?.id ? String(user.id) : "",
        service_id: "",
        appointment_date: today,
        appointment_time: "09:00",
        status: "confirmed",
        payment_status: "0",
        transaction_type: paymentMethods[0]?.method_id || "",
        description: "",
      });
      setBookForOther(false);
      setOtherPatientId("");
      onClose();
      onCreated?.();
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <>
      <div className="react-offcanvas-backdrop" style={{ zIndex: 1085 }} onClick={onClose} />
      <div
        className="offcanvas offcanvas-end show"
        style={{ width: 640, maxWidth: "100vw", zIndex: 1090 }}
      >
        <div className="offcanvas-header border-bottom">
          <div>
            <h5 className="offcanvas-title fw-bold mb-0">Create New Appointment</h5>
            <small className="text-muted">Schedule consultation with live slots &amp; active payment option</small>
          </div>
          <button type="button" className="btn-close" onClick={onClose} aria-label="Close" />
        </div>

        <form onSubmit={handleSubmit} className="offcanvas-body d-flex flex-column p-0 overflow-hidden">
          <div className="p-4 overflow-y-auto flex-grow-1 d-flex flex-column gap-3">
            {/* Step 1: Select Patient (PHP new_appoitment.blade.php) */}
            <div>
              <label className="form-label small fw-semibold mb-1">
                Select Patient <span className="text-danger">*</span>
              </label>
              <select
                className="form-select"
                required
                value={form.user_id}
                onChange={(e) => setForm({ ...form, user_id: e.target.value })}
              >
                <option value="">Choose patient...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {`${c.first_name || ""} ${c.last_name || ""}`.trim() || `Patient #${c.id}`} ({c.email})
                  </option>
                ))}
              </select>
            </div>

            {/* PHP Patient Summary Card & Booking For Others */}
            {selectedPatient && (
              <div className="rounded-3 border bg-body-tertiary p-3 d-flex flex-column gap-3">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                  <div className="d-flex align-items-center gap-3">
                    <img
                      src="/img/avatar/avatar.webp"
                      alt="Patient"
                      width={48}
                      height={48}
                      className="rounded-pill object-fit-cover border"
                    />
                    <div>
                      <h6 className="mb-0 fw-bold">
                        {`${selectedPatient.first_name || ""} ${selectedPatient.last_name || ""}`.trim()}
                      </h6>
                      <div className="small text-muted">{selectedPatient.email || "--"}</div>
                    </div>
                  </div>
                  <div className="text-end small">
                    <div className="text-muted">Contact Number</div>
                    <div className="fw-semibold">{selectedPatient.mobile || "--"}</div>
                  </div>
                </div>

                <div className="pt-2 border-top d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <div className="form-check form-switch m-0">
                    <input
                      id="offcanvas_book_for_other"
                      type="checkbox"
                      className="form-check-input"
                      checked={bookForOther}
                      onChange={(e) => setBookForOther(e.target.checked)}
                    />
                    <label htmlFor="offcanvas_book_for_other" className="form-check-label small fw-semibold">
                      Booking For Others
                    </label>
                  </div>

                  {bookForOther && (
                    <div className="flex-grow-1" style={{ minWidth: 220 }}>
                      <select
                        className="form-select form-select-sm"
                        value={otherPatientId}
                        onChange={(e) => setOtherPatientId(e.target.value)}
                      >
                        <option value="">
                          {otherPatients.length ? "Choose dependent / family member..." : "No dependents found for patient"}
                        </option>
                        {otherPatients.map((op) => (
                          <option key={op.id} value={op.id}>
                            {`${op.first_name || ""} ${op.last_name || ""}`.trim()}
                            {op.relation ? ` (${op.relation})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 2: 2-Col Clinical Grid */}
            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold mb-1">
                  Clinic <span className="text-danger">*</span>
                </label>
                <select
                  className="form-select"
                  required
                  value={form.clinic_id}
                  onChange={(e) => setForm({ ...form, clinic_id: e.target.value })}
                >
                  <option value="">Select clinic...</option>
                  {clinics.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold mb-1">
                  Doctor <span className="text-danger">*</span>
                </label>
                <select
                  className="form-select"
                  required
                  disabled={isDoctorOnly}
                  value={form.doctor_id}
                  onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
                >
                  <option value="">Select doctor...</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {`Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim()}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold mb-1">
                  Service <span className="text-danger">*</span>
                </label>
                <select
                  className="form-select"
                  required
                  value={form.service_id}
                  onChange={(e) => setForm({ ...form, service_id: e.target.value })}
                >
                  <option value="">Select service...</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatCurrency(Number(s.charges || 0))})
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold mb-1">
                  Appointment Date <span className="text-danger">*</span>
                </label>
                <input
                  type="date"
                  className="form-control"
                  required
                  min={today}
                  value={form.appointment_date}
                  onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
                />
              </div>
            </div>

            {/* Available Time Slots Grid (PHP parity) */}
            <div>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <label className="form-label small fw-semibold mb-0">
                  Available Slots <span className="text-danger">*</span>
                </label>
                <span className="small text-muted">Selected: {formatSlot12h(form.appointment_time)}</span>
              </div>
              {loadingSlots ? (
                <div className="p-3 border rounded text-center small text-muted bg-body-tertiary">
                  Loading available time slots...
                </div>
              ) : slots.length > 0 ? (
                <div
                  className="p-2 border rounded bg-body-tertiary d-flex flex-wrap gap-2"
                  style={{ maxHeight: 150, overflowY: "auto" }}
                >
                  {slots.map((sl) => (
                    <button
                      key={sl}
                      type="button"
                      onClick={() => setForm({ ...form, appointment_time: sl })}
                      className={`btn btn-sm ${
                        form.appointment_time === sl ? "btn-primary" : "btn-outline-secondary"
                      }`}
                    >
                      {formatSlot12h(sl)}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="d-flex flex-wrap align-items-center gap-2 p-2 border rounded bg-body-tertiary">
                  <small className="text-muted flex-grow-1">
                    No pre-configured slot found for date; pick exact time:
                  </small>
                  <input
                    type="time"
                    className="form-control form-control-sm"
                    style={{ width: 140 }}
                    required
                    value={form.appointment_time}
                    onChange={(e) => setForm({ ...form, appointment_time: e.target.value })}
                  />
                </div>
              )}
            </div>

            {/* Active Payment Option + Initial Status */}
            <div className="row g-3">
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">
                  Active Payment Option <span className="text-danger">*</span>
                </label>
                {loadingOptions ? (
                  <select className="form-select" disabled value="">
                    <option value="">Loading...</option>
                  </select>
                ) : paymentMethods.length === 0 ? (
                  <div className="form-control form-control-sm text-danger small">
                    None enabled
                  </div>
                ) : (
                  <select
                    className="form-select"
                    required
                    value={form.transaction_type}
                    onChange={(e) => setForm({ ...form, transaction_type: e.target.value })}
                  >
                    {paymentMethods.map((pm) => (
                      <option key={pm.method_id} value={pm.method_id}>
                        {pm.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Initial Status</label>
                <select
                  className="form-select"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="pending">Pending</option>
                  <option value="check_in">Check In (Start Encounter)</option>
                </select>
              </div>

              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Payment Status</label>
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
              <label className="form-label small fw-semibold mb-1">Medical History / Reason for Visit</label>
              <textarea
                rows={2}
                className="form-control"
                placeholder="Symptoms, vital history, or special instructions..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            {!loadingOptions && paymentMethods.length === 0 && (
              <div className="alert alert-warning small mb-0">
                <i className="ph ph-warning-circle me-1" />
                No active payment method is enabled in Settings → Payment Methods. Enable at least one payment option before booking.
              </div>
            )}
          </div>

          {/* PHP Bottom Pricing Breakdown Footer */}
          <div className="border-top bg-body-tertiary px-4 py-3">
            {form.service_id && (
              <div className="mb-3 pb-2 border-bottom small">
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Service Price</span>
                  <span className="fw-semibold">{formatCurrency(servicePrice)}</span>
                </div>
                {discountAmt > 0 && (
                  <div className="d-flex justify-content-between mb-1 text-danger">
                    <span>Discount</span>
                    <span>- {formatCurrency(discountAmt)}</span>
                  </div>
                )}
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Subtotal</span>
                  <span>{formatCurrency(subtotalAmt)}</span>
                </div>
                {(exclusiveTaxAmt > 0 || (pricing?.inclusive_tax_data?.length ?? 0) > 0) && (
                  <div className="mb-1">
                    <div className="d-flex justify-content-between align-items-center">
                      <button
                        type="button"
                        onClick={() => setShowTaxes((v) => !v)}
                        className="btn btn-link btn-sm p-0 text-decoration-none text-muted"
                      >
                        Tax Breakdown <i className={`ph ph-caret-${showTaxes ? "up" : "down"} ms-1`} />
                      </button>
                      <span>{formatCurrency(exclusiveTaxAmt)}</span>
                    </div>
                    {showTaxes && pricing && (
                      <div className="ps-3 mt-1 border-start d-flex flex-column gap-1 text-muted">
                        {pricing.inclusive_tax_data.map((t, i) => (
                          <div key={`inc-${i}`} className="d-flex justify-content-between">
                            <span>{t.title} (Incl.)</span>
                            <span>{formatCurrency(t.amount)}</span>
                          </div>
                        ))}
                        {pricing.exclusive_tax_data.map((t, i) => (
                          <div key={`exc-${i}`} className="d-flex justify-content-between">
                            <span>{t.title} ({t.type === "percent" ? `${t.value}%` : formatCurrency(t.value)})</span>
                            <span>{formatCurrency(t.amount)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <div className="d-flex justify-content-between fw-bold fs-6 pt-1 border-top">
                  <span>Total Amount</span>
                  <span className="text-primary">{formatCurrency(totalAmt)}</span>
                </div>
              </div>
            )}

            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-light" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || paymentMethods.length === 0 || !form.transaction_type}
                className="btn btn-primary px-4"
              >
                {saving ? "Saving..." : "Save Appointment"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </>,
    document.body
  );
}

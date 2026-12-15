"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { getGatewayDisplayLabel, getGatewayIconUrl } from "@/lib/payment-gateways";
import {
  computeSlotsFromBundle,
  formatLocalDateYMD,
  type ClinicDoctorScheduleBundle,
} from "@/lib/slots-engine";

interface QuickPaymentOption {
  id: string;
  label: string;
  description?: string;
  icon?: string;
}

export default function QuickBookingWidgetPage() {
  const { branding, theme, formatCurrency } = useApp();
  const [step, setStep] = useState(1);
  const [services, setServices] = useState<Array<Record<string, unknown>>>([]);
  const [clinics, setClinics] = useState<Array<Record<string, unknown>>>([]);
  const [doctors, setDoctors] = useState<Array<Record<string, unknown>>>([]);
  const [slots, setSlots] = useState<string[]>([]);

  const todayStr = formatLocalDateYMD(new Date());
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [clinicId, setClinicId] = useState<number | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [date, setDate] = useState(todayStr);
  const [slot, setSlot] = useState("");
  const [slotBundles, setSlotBundles] = useState<Record<string, ClinicDoctorScheduleBundle>>({});
  const verifiedSlotKeysRef = useRef<Set<string>>(new Set());
  const [customer, setCustomer] = useState({
    first_name: "",
    last_name: "",
    email: "",
    mobile: "",
    gender: "male",
    note: "",
  });
  const [confirmed, setConfirmed] = useState<{ appointment_id: number; total_amount: number; payment_method?: string } | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<QuickPaymentOption[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const payStatus = sp.get("payment");
    const retApptId = Number(sp.get("appointment_id") || 0);
    if (payStatus === "success" && retApptId > 0) {
      setConfirmed({ appointment_id: retApptId, total_amount: 0 });
      setStep(6);
      toast.success("Payment verified and appointment confirmed!");
      window.history.replaceState({}, "", "/quick-booking");
    } else if (payStatus === "failed" || payStatus === "cancelled") {
      toast.error(sp.get("reason") || "Payment was cancelled or could not be verified.");
      window.history.replaceState({}, "", "/quick-booking");
    }

    const preClinicId = Number(sp.get("clinic_id") || 0);
    const preServiceId = Number(sp.get("service_id") || 0);
    if (preClinicId > 0) setClinicId(preClinicId);
    if (preServiceId > 0) setServiceId(preServiceId);

    const svcUrl =
      preClinicId > 0
        ? `/api/quick-booking?step=services&clinic_id=${preClinicId}`
        : "/api/quick-booking?step=services";
    fetch(svcUrl)
      .then((r) => r.json())
      .then((d) => {
        setServices(d.data || []);
        const methods: QuickPaymentOption[] = Array.isArray(d.payment_methods) ? d.payment_methods : [];
        setPaymentMethods(methods);
        if (methods.length > 0) setPaymentMethod(methods[0].id);
      });
  }, []);

  useEffect(() => {
    if (!serviceId) return;
    fetch(`/api/quick-booking?step=clinics&service_id=${serviceId}`)
      .then((r) => r.json())
      .then((d) => setClinics(d.data || []));
  }, [serviceId]);

  useEffect(() => {
    if (!clinicId || !serviceId) return;
    fetch(`/api/quick-booking?step=doctors&clinic_id=${clinicId}&service_id=${serviceId}`)
      .then((r) => r.json())
      .then((d) => setDoctors(d.data || []));
  }, [clinicId, serviceId]);

  useEffect(() => {
    if (!clinicId || !doctorId || !date) return;
    const bundleKey = `${clinicId}:${doctorId}:${serviceId || 0}`;
    const dateKey = `${bundleKey}:${date}`;
    const cachedBundle = slotBundles[bundleKey];
    if (cachedBundle) {
      const instant = computeSlotsFromBundle(cachedBundle, date);
      setSlots(instant.rawSlots);
      setSlot((prev) => (prev && instant.rawSlots.includes(prev) ? prev : instant.rawSlots[0] || ""));
      if (verifiedSlotKeysRef.current.has(dateKey)) {
        return;
      }
    }
    const controller = new AbortController();
    fetch(
      `/api/quick-booking?step=slots&clinic_id=${clinicId}&doctor_id=${doctorId}&service_id=${serviceId || ""}&date=${date}${
        !cachedBundle ? "&include_bundle=1" : ""
      }`,
      { signal: controller.signal }
    )
      .then((r) => r.json())
      .then((d) => {
        if (controller.signal.aborted) return;
        verifiedSlotKeysRef.current.add(dateKey);
        if (d.data?.bundle) {
          setSlotBundles((prev) => ({ ...prev, [bundleKey]: d.data.bundle }));
        }
        const raw: string[] = Array.isArray(d.data?.rawSlots) ? d.data.rawSlots : [];
        setSlots(raw);
        setSlot((prev) => (prev && raw.includes(prev) ? prev : raw[0] || ""));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [clinicId, doctorId, serviceId, date, slotBundles]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentMethod) {
      toast.error("Please select an active payment method.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/quick-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: serviceId,
          clinic_id: clinicId,
          doctor_id: doctorId,
          appointment_date: date,
          appointment_time: slot,
          payment_method: paymentMethod,
          ...customer,
        }),
      });
      const data = await res.json();
      if (!data.status) {
        toast.error(data.message || "Quick booking failed.");
        return;
      }
      if (data.payment?.redirectUrl) {
        toast.info(data.message || "Redirecting to payment gateway...");
        window.location.href = data.payment.redirectUrl;
        return;
      }
      setConfirmed({
        appointment_id: data.appointment_id,
        total_amount: data.total_amount,
        payment_method: data.payment_method,
      });
      setStep(6);
      toast.success(data.message || "Appointment confirmed!");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <link rel="stylesheet" href="/css/libs.min.css" />
      <link rel="stylesheet" href="/css/backend.css" />
      <div className="min-vh-100 py-5" style={{ background: "var(--bs-body-bg)" }}>
        <div className="container" style={{ maxWidth: 920 }}>
          <div className="text-center mb-4">
            <Link href="/">
              <img src={theme === "dark" ? branding.dark_logo : branding.logo} height={42} alt={branding.app_name} />
            </Link>
            <h4 className="mt-2 fw-bold">Quick Appointment Booking</h4>
          </div>

          <div className="card shadow-sm border-0">
            <div className="row g-0">
              <div className="col-md-4 bg-primary text-white p-4 rounded-start">
                <h6 className="text-white text-uppercase small fw-semibold mb-4">Booking Steps</h6>
                {[
                  "1. Select Service",
                  "2. Select Clinic",
                  "3. Select Doctor",
                  "4. Date & Time",
                  "5. Patient Details",
                  "6. Confirmation",
                ].map((lbl, idx) => (
                  <div
                    key={lbl}
                    className={`py-2 px-3 rounded mb-2 small ${
                      step === idx + 1 ? "bg-white text-primary fw-bold" : "text-white-50"
                    }`}
                  >
                    {lbl}
                  </div>
                ))}
              </div>

              <div className="col-md-8 p-4">
                {step === 1 && (
                  <div>
                    <h5 className="fw-semibold mb-3">Choose a Service</h5>
                    <div className="row g-2" style={{ maxHeight: 380, overflowY: "auto" }}>
                      {services.map((s) => (
                        <div key={Number(s.id)} className="col-sm-6">
                          <div
                            onClick={() => {
                              setServiceId(Number(s.id));
                              setStep(2);
                            }}
                            className={`p-3 border rounded cursor-pointer ${
                              serviceId === Number(s.id) ? "border-primary bg-primary-subtle" : ""
                            }`}
                          >
                            <div className="fw-semibold">{String(s.name)}</div>
                            <small className="text-primary fw-bold">
                              {formatCurrency(Number(s.payable_amount || s.charges))} · {String(s.duration_min)} min
                            </small>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div>
                    <h5 className="fw-semibold mb-3">Choose a Clinic</h5>
                    <div className="d-flex flex-column gap-2">
                      {clinics.map((c) => (
                        <div
                          key={Number(c.id)}
                          onClick={() => {
                            setClinicId(Number(c.id));
                            setStep(3);
                          }}
                          className={`p-3 border rounded cursor-pointer ${
                            clinicId === Number(c.id) ? "border-primary bg-primary-subtle" : ""
                          }`}
                        >
                          <div className="fw-semibold">{String(c.name)}</div>
                          <small className="text-muted">{String(c.address || "")}</small>
                        </div>
                      ))}
                    </div>
                    <button type="button" className="btn btn-light mt-3" onClick={() => setStep(1)}>Back</button>
                  </div>
                )}

                {step === 3 && (
                  <div>
                    <h5 className="fw-semibold mb-3">Choose a Doctor</h5>
                    <div className="d-flex flex-column gap-2">
                      {doctors.map((d) => (
                        <div
                          key={Number(d.id)}
                          onClick={() => {
                            setDoctorId(Number(d.doctor_id));
                            setStep(4);
                          }}
                          className={`p-3 border rounded cursor-pointer d-flex align-items-center gap-3 ${
                            doctorId === Number(d.doctor_id) ? "border-primary bg-primary-subtle" : ""
                          }`}
                        >
                          <img
                            src={String(d.profile_image || "/img/avatar/avatar.webp")}
                            alt={String(d.full_name)}
                            width={46}
                            height={46}
                            className="rounded-circle object-fit-cover"
                          />
                          <div>
                            <div className="fw-semibold">{String(d.full_name)}</div>
                            <small className="text-muted">{String(d.expert || "")}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                    <button type="button" className="btn btn-light mt-3" onClick={() => setStep(2)}>Back</button>
                  </div>
                )}

                {step === 4 && (
                  <div>
                    <h5 className="fw-semibold mb-3">Pick Date &amp; Time</h5>
                    <input
                      type="date"
                      className="form-control mb-3"
                      min={todayStr}
                      value={date}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                          setDate(val < todayStr ? todayStr : val);
                        }
                      }}
                    />
                    <div className="d-flex flex-wrap gap-2 mb-4">
                      {slots.map((sl) => (
                        <button
                          key={sl}
                          type="button"
                          onClick={() => setSlot(sl)}
                          className={`btn btn-sm ${slot === sl ? "btn-primary" : "btn-outline-primary"}`}
                        >
                          {sl}
                        </button>
                      ))}
                      {slots.length === 0 && <span className="text-muted small">No open slots on this date.</span>}
                    </div>
                    <div className="d-flex justify-content-between">
                      <button type="button" className="btn btn-light" onClick={() => setStep(3)}>Back</button>
                      <button type="button" className="btn btn-primary" disabled={!slot} onClick={() => setStep(5)}>
                        Next
                      </button>
                    </div>
                  </div>
                )}

                {step === 5 && (
                  <form onSubmit={handleSubmit}>
                    <h5 className="fw-semibold mb-3">Patient Information</h5>
                    <div className="row g-3">
                      <div className="col-sm-6">
                        <input className="form-control" placeholder="First Name *" required value={customer.first_name} onChange={(e) => setCustomer({ ...customer, first_name: e.target.value })} />
                      </div>
                      <div className="col-sm-6">
                        <input className="form-control" placeholder="Last Name *" required value={customer.last_name} onChange={(e) => setCustomer({ ...customer, last_name: e.target.value })} />
                      </div>
                      <div className="col-sm-6">
                        <input type="email" className="form-control" placeholder="Email *" required value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} />
                      </div>
                      <div className="col-sm-6">
                        <input className="form-control" placeholder="Mobile *" required value={customer.mobile} onChange={(e) => setCustomer({ ...customer, mobile: e.target.value })} />
                      </div>
                      <div className="col-12">
                        <textarea className="form-control" rows={2} placeholder="Notes (optional)" value={customer.note} onChange={(e) => setCustomer({ ...customer, note: e.target.value })} />
                      </div>
                      <div className="col-12">
                        <label className="form-label fw-semibold small mb-2">
                          Active Payment Option <span className="text-danger">*</span>
                        </label>
                        {paymentMethods.length === 0 ? (
                          <div className="alert alert-warning small mb-0">
                            No active payment option is currently enabled by the administrator.
                          </div>
                        ) : (
                          <div className="d-flex flex-column gap-2">
                            {paymentMethods.map((m) => (
                              <label
                                key={m.id}
                                className={`d-flex align-items-center justify-content-between p-2 px-3 border rounded cursor-pointer ${
                                  paymentMethod === m.id ? "border-primary border-2 bg-primary-subtle bg-opacity-25" : ""
                                }`}
                              >
                                <span className="d-flex align-items-center gap-2">
                                  <img
                                    src={m.icon || getGatewayIconUrl(m.id)}
                                    width={22}
                                    height={22}
                                    alt={m.label || getGatewayDisplayLabel(m.id)}
                                  />
                                  <span className="fw-semibold small">
                                    {m.label || getGatewayDisplayLabel(m.id)}
                                  </span>
                                </span>
                                <input
                                  type="radio"
                                  className="form-check-input"
                                  name="quick_booking_payment"
                                  checked={paymentMethod === m.id}
                                  onChange={() => setPaymentMethod(m.id)}
                                />
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="d-flex justify-content-between mt-4">
                      <button type="button" className="btn btn-light" onClick={() => setStep(4)}>Back</button>
                      <button type="submit" disabled={busy || paymentMethods.length === 0 || !paymentMethod} className="btn btn-primary">
                        {busy ? "Processing..." : "Confirm & Pay"}
                      </button>
                    </div>
                  </form>
                )}

                {step === 6 && confirmed && (
                  <div className="text-center py-4">
                    <i className="ph-fill ph-check-circle text-success" style={{ fontSize: 64 }} />
                    <h4 className="fw-bold mt-3">Appointment Confirmed!</h4>
                    <p className="text-muted">
                      Booking Reference <strong>#{confirmed.appointment_id}</strong> on <strong>{date}</strong> at{" "}
                      <strong>{slot}</strong>.
                    </p>
                    {confirmed.total_amount > 0 && (
                      <p className="fw-semibold text-primary fs-5">
                        Total: {formatCurrency(confirmed.total_amount)}
                      </p>
                    )}
                    <div className="d-flex justify-content-center gap-2 mt-4">
                      <button type="button" className="btn btn-primary" onClick={() => { setStep(1); setConfirmed(null); }}>
                        Book Another
                      </button>
                      <Link href="/" className="btn btn-light">Back to Home</Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { EnrichedClinic, EnrichedService } from "@/lib/frontend-data";
import { useApp } from "@/components/providers/AppProvider";

export function HomeBannerClient({
  sliders,
  section1,
  services,
  clinics,
  paymentMethods,
}: {
  sliders: Array<{ id: number; name: string; image: string; link: string }>;
  section1: Record<string, unknown>;
  services: EnrichedService[];
  clinics: EnrichedClinic[];
  paymentMethods: string[];
}) {
  const router = useRouter();
  const { user } = useApp();
  const [slideIdx, setSlideIdx] = useState(0);
  const [searchQ, setSearchQ] = useState("");

  // Hero Quick Booking bar state
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [selectedClinicId, setSelectedClinicId] = useState("");
  const [appointmentDate, setAppointmentDate] = useState(new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [payMethod, setPayMethod] = useState("cash");
  const [bookingBusy, setBookingBusy] = useState(false);

  const slides =
    sliders.length > 0
      ? sliders
      : [{ id: 1, name: "MedicsOnline", image: "/img/frontend/service-detail-img.jpeg", link: "/services" }];

  useEffect(() => {
    if (slides.length <= 1) return;
    const t = setInterval(() => setSlideIdx((i) => (i + 1) % slides.length), 5000);
    return () => clearInterval(t);
  }, [slides.length]);

  const matchingClinics = selectedServiceId
    ? clinics.filter((c) => {
        const svc = services.find((s) => String(s.id) === selectedServiceId);
        return !svc || svc.clinic_ids.length === 0 || svc.clinic_ids.includes(c.id);
      })
    : clinics;

  useEffect(() => {
    if (!selectedServiceId || !selectedClinicId || !appointmentDate) {
      setSlots([]);
      setSelectedSlot("");
      return;
    }
    setLoadingSlots(true);
    fetch("/api/frontend/slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: Number(selectedServiceId),
        clinic_id: Number(selectedClinicId),
        appointment_date: appointmentDate,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        setSlots(d.rawSlots || []);
        setSelectedSlot((d.rawSlots || [])[0] || "");
      })
      .finally(() => setLoadingSlots(false));
  }, [selectedServiceId, selectedClinicId, appointmentDate]);

  const handleQuickBookSubmit = async () => {
    if (!user) {
      router.push(`/login?redirect=/booking/${selectedServiceId}`);
      return;
    }
    setBookingBusy(true);
    try {
      const res = await fetch("/api/frontend/appointments/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: Number(selectedServiceId),
          clinic_id: Number(selectedClinicId),
          appointment_date: appointmentDate,
          appointment_time: selectedSlot,
          payment_method: payMethod,
        }),
      });
      const data = await res.json();
      if (!data.status) {
        toast.error(data.message || "Booking failed");
        return;
      }
      setShowPayModal(false);
      if (data.payment?.redirectUrl) {
        window.location.href = data.payment.redirectUrl;
        return;
      }
      toast.success("Appointment booked successfully!");
      router.push(`/appointment-details/${data.appointment_id}`);
    } finally {
      setBookingBusy(false);
    }
  };

  const instantLinks = Array.isArray(section1.instant_link)
    ? (section1.instant_link as string[])
    : ["doctors", "clinics", "services"];

  const linkMeta: Record<string, { href: string; icon: string; label: string }> = {
    clinics: { href: "/clinics", icon: "ph-hospital", label: "Clinics" },
    services: { href: "/services", icon: "ph-first-aid-kit", label: "Services" },
    doctors: { href: "/doctors", icon: "ph-stethoscope", label: "Doctors" },
  };

  return (
    <>
      <div className="banner-section-wrapper position-relative">
        <div className="main-banner position-relative overflow-hidden" style={{ minHeight: 480 }}>
          <img
            className="main-banner-image w-100"
            src={slides[slideIdx]?.image}
            alt={slides[slideIdx]?.name || "MedicsOnline"}
            style={{ height: 520, objectFit: "cover", filter: "brightness(0.65)" }}
          />
          {slides.length > 1 && (
            <div className="position-absolute bottom-0 end-0 m-4 d-flex gap-2" style={{ zIndex: 5 }}>
              {slides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`btn btn-sm rounded-pill ${i === slideIdx ? "btn-primary" : "btn-light opacity-75"}`}
                  style={{ width: 12, height: 12, padding: 0 }}
                  aria-label={`Slide ${i + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="banner-content">
          <div className="container">
            <div className="row">
              <div className="col-lg-8">
                <div className="banner-content-wrapper">
                  <h2 className="banner-content-title mb-4 text-white">
                    {String(section1.title || "Your Health, Our Priority - Book An Appointment Today!")}
                  </h2>

                  {section1.enable_search !== "off" && (
                    <div className="banner-content-search-box">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (searchQ.trim()) {
                            router.push(`/search?query=${encodeURIComponent(searchQ.trim())}`);
                          }
                        }}
                      >
                        <div className="d-flex align-items-center p-2 rounded section-bg shadow">
                          <div className="icon ps-2">
                            <i className="ph ph-magnifying-glass align-middle" />
                          </div>
                          <input
                            type="text"
                            className="form-control border-0 bg-transparent px-2 py-2 h-auto"
                            placeholder="Search doctors, clinics, services..."
                            value={searchQ}
                            onChange={(e) => setSearchQ(e.target.value)}
                          />
                          <button type="submit" className="btn btn-primary">
                            Search
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {instantLinks.length > 0 && (
                    <div className="mt-4">
                      <div className="d-flex flex-wrap align-items-center gap-3 instant-link">
                        <h6 className="mb-0 font-size-14 instant-link-title text-white">
                          Instant link:
                        </h6>
                        <ul className="list-inline m-0 p-0 d-flex flex-wrap align-items-center gap-2">
                          {instantLinks.map((lnk) => {
                            const meta = linkMeta[lnk.toLowerCase()];
                            if (!meta) return null;
                            return (
                              <li key={lnk}>
                                <Link href={meta.href} className="btn btn-secondary rounded-pill btn-sm px-3 py-2">
                                  <span className="d-flex align-items-center gap-2">
                                    <i className={`ph ${meta.icon}`} />
                                    {meta.label}
                                  </span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Appointment Booking Bar right below Hero (Exact KiviCare banner.blade.php L87-143) */}
      <div className="container" style={{ marginTop: -36, position: "relative", zIndex: 10 }}>
        <div className="book-appointment-box section-bg rounded px-4 py-4 shadow">
          <h5 className="mb-3 fw-semibold">Quickly Book Your Appointment Now</h5>
          <div className="row g-3 align-items-center">
            <div className="col-md-3">
              <select
                className="form-select bg-body border-0"
                value={selectedServiceId}
                onChange={(e) => {
                  setSelectedServiceId(e.target.value);
                  setSelectedClinicId("");
                }}
              >
                <option value="">Select Service</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="col-md-3">
              <select
                className="form-select bg-body border-0"
                value={selectedClinicId}
                onChange={(e) => setSelectedClinicId(e.target.value)}
                disabled={!selectedServiceId}
              >
                <option value="">Select Clinic</option>
                {matchingClinics.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="col-md-2">
              <input
                type="date"
                className="form-control bg-body border-0"
                min={new Date().toISOString().slice(0, 10)}
                value={appointmentDate}
                onChange={(e) => setAppointmentDate(e.target.value)}
              />
            </div>
            <div className="col-md-2">
              <select
                className="form-select bg-body border-0"
                value={selectedSlot}
                onChange={(e) => setSelectedSlot(e.target.value)}
                disabled={loadingSlots || slots.length === 0}
              >
                <option value="">
                  {loadingSlots ? "Loading..." : slots.length ? "Select Time" : "No slots"}
                </option>
                {slots.map((sl) => (
                  <option key={sl} value={sl}>{sl}</option>
                ))}
              </select>
            </div>
            <div className="col-md-2">
              <button
                type="button"
                className="btn btn-secondary w-100"
                disabled={!selectedServiceId || !selectedClinicId || !selectedSlot}
                onClick={() => {
                  if (!user) {
                    router.push(`/booking/${selectedServiceId}?clinic_id=${selectedClinicId}&date=${appointmentDate}`);
                  } else {
                    setShowPayModal(true);
                  }
                }}
              >
                Book Now
              </button>
            </div>
          </div>
        </div>
      </div>

      {showPayModal && (
        <>
          <div className="react-modal-backdrop" onClick={() => setShowPayModal(false)} />
          <div className="modal fade show d-block" tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Choose Payment Method</h5>
                  <button type="button" className="btn-close" onClick={() => setShowPayModal(false)} />
                </div>
                <div className="modal-body">
                  <div className="d-flex flex-column gap-2">
                    {paymentMethods.map((m) => (
                      <label
                        key={m}
                        className="d-flex align-items-center justify-content-between p-2 border rounded cursor-pointer"
                      >
                        <span className="d-flex align-items-center gap-2">
                          <img
                            src={`/dummy-images/payment_icons/${m.toLowerCase()}.svg`}
                            width={22}
                            height={22}
                            alt={m}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = "none";
                            }}
                          />
                          <span className="fw-semibold text-capitalize">{m}</span>
                        </span>
                        <input
                          type="radio"
                          className="form-check-input"
                          name="quick_pay"
                          checked={payMethod === m}
                          onChange={() => setPayMethod(m)}
                        />
                      </label>
                    ))}
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-light" onClick={() => setShowPayModal(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={bookingBusy}
                    onClick={handleQuickBookSubmit}
                  >
                    {bookingBusy ? "Booking..." : "Confirm & Pay"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

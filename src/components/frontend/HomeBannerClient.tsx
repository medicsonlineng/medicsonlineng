"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { EnrichedClinic, EnrichedService } from "@/lib/frontend-data";
import { sortClinicsByDistance } from "@/lib/location";
import { resolveCurrentClientLocation } from "@/lib/client-geolocation";
import { readUserGeoClient, USER_GEO_EVENT, type UserGeoLocation } from "@/lib/geo-cookie";
import { useApp } from "@/components/providers/AppProvider";
import { getGatewayDisplayLabel, getGatewayIconUrl } from "@/lib/payment-gateways";
import { appendRedirectParam } from "@/lib/redirect";
import {
  computeSlotsFromBundle,
  formatLocalDateYMD,
  type ClinicDoctorScheduleBundle,
} from "@/lib/slots-engine";

function formatSlot12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

const GATEWAY_LABELS: Record<string, string> = {
  cash: "Cash / Pay at Clinic",
  wallet: "Patient Wallet",
  paystack: "Paystack (Card / Bank / USSD)",
  flutterwave: "Flutterwave",
  stripe: "Stripe",
  razor: "Razorpay",
  razorpay: "Razorpay",
  paypal: "PayPal",
  airtel: "Airtel Money",
  phonepay: "PhonePe",
  midtrans: "Midtrans",
  cinet: "CinetPay",
  sadad: "Sadad",
};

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
  const { user, walletBalance, formatCurrency, refreshAuth } = useApp();
  const [mounted, setMounted] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [searchQ, setSearchQ] = useState("");

  const todayStr = formatLocalDateYMD(new Date());
  const tomorrowStr = formatLocalDateYMD(new Date(Date.now() + 86400000));

  // Hero Quick Booking bar state (matches KiviCare banner.blade.php L87-143)
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [selectedClinicId, setSelectedClinicId] = useState("");
  const [appointmentDate, setAppointmentDate] = useState(todayStr);
  const [didAutoAdvanceDate, setDidAutoAdvanceDate] = useState(false);
  const [quickBundles, setQuickBundles] = useState<Record<string, ClinicDoctorScheduleBundle>>({});
  const verifiedQuickKeysRef = useRef<Set<string>>(new Set());
  const [slots, setSlots] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [payMethod, setPayMethod] = useState(paymentMethods[0] || "");
  const [bookingBusy, setBookingBusy] = useState(false);

  useEffect(() => {
    if (paymentMethods.length > 0 && !paymentMethods.some((m) => m.toLowerCase() === payMethod.toLowerCase())) {
      setPayMethod(paymentMethods[0]);
    } else if (paymentMethods.length === 0 && payMethod) {
      setPayMethod("");
    }
  }, [paymentMethods, payMethod]);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [userAddressLabel, setUserAddressLabel] = useState("");
  const [showLocationLabel, setShowLocationLabel] = useState(false);
  const [locatingNearest, setLocatingNearest] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    const existing = readUserGeoClient();
    if (existing) {
      setUserCoords({ lat: existing.lat, lng: existing.lng });
      if (existing.label) setUserAddressLabel(existing.label);
    }
    const onGeoUpdate = (e: Event) => {
      const detail = (e as CustomEvent<UserGeoLocation | null>).detail;
      if (detail) {
        setUserCoords({ lat: detail.lat, lng: detail.lng });
        if (detail.label) setUserAddressLabel(detail.label);
      } else {
        setUserCoords(null);
        setUserAddressLabel("");
        setShowLocationLabel(false);
      }
    };
    window.addEventListener(USER_GEO_EVENT, onGeoUpdate);
    return () => window.removeEventListener(USER_GEO_EVENT, onGeoUpdate);
  }, []);

  const slides =
    sliders.length > 0
      ? sliders
      : [{ id: 1, name: "MedicsOnline Nigeria", image: "/img/frontend/banner.jpg", link: "/services" }];

  useEffect(() => {
    if (slides.length <= 1) return;
    const t = setInterval(() => setSlideIdx((i) => (i + 1) % slides.length), 5000);
    return () => clearInterval(t);
  }, [slides.length]);

  const matchingServices = selectedClinicId
    ? services.filter((s) => s.clinic_ids.length === 0 || s.clinic_ids.includes(Number(selectedClinicId)))
    : services;

  const baseMatchingClinics = selectedServiceId
    ? clinics.filter((c) => {
        const svc = services.find((s) => String(s.id) === selectedServiceId);
        return !svc || svc.clinic_ids.length === 0 || svc.clinic_ids.includes(c.id);
      })
    : clinics;

  const matchingClinics: Array<EnrichedClinic & { distance_km?: number }> = userCoords
    ? sortClinicsByDistance(baseMatchingClinics, userCoords.lat, userCoords.lng)
    : baseMatchingClinics;

  const handleFindNearestClinic = async () => {
    setLocatingNearest(true);
    try {
      const loc = await resolveCurrentClientLocation();
      if (!loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
        toast.info(loc.message || "Enable browser location to auto-pick the closest hospital.");
        return;
      }

      const addrLabel =
        (loc.formatted_address || "").trim() ||
        [loc.city_name, loc.state_name, loc.country_name].filter(Boolean).join(", ");

      const coords = { lat: loc.latitude, lng: loc.longitude };
      setUserCoords(coords);
      setUserAddressLabel(addrLabel);
      setShowLocationLabel(true);

      let sorted = sortClinicsByDistance(baseMatchingClinics, coords.lat, coords.lng);
      if (sorted.length === 0 && clinics.length > 0) {
        sorted = sortClinicsByDistance(clinics, coords.lat, coords.lng);
        setSelectedServiceId("");
      }
      if (sorted[0]) {
        setSelectedClinicId(String(sorted[0].id));
      }
      toast.success(
        sorted[0]?.distance_km !== undefined
          ? `Nearest hospital selected: ${sorted[0].name} (${sorted[0].distance_km.toFixed(1)} km)`
          : "Clinics sorted by proximity!"
      );
    } finally {
      setLocatingNearest(false);
    }
  };

  useEffect(() => {
    if (!selectedServiceId || !selectedClinicId || !appointmentDate) {
      setSlots([]);
      setSelectedSlot("");
      return;
    }
    const pairKey = `${selectedServiceId}:${selectedClinicId}`;
    const dateKey = `${pairKey}:${appointmentDate}`;
    const cachedBundle = quickBundles[pairKey];
    if (cachedBundle) {
      const instant = computeSlotsFromBundle(cachedBundle, appointmentDate);
      if (instant.rawSlots.length === 0 && appointmentDate === todayStr && !didAutoAdvanceDate) {
        setDidAutoAdvanceDate(true);
        setAppointmentDate(tomorrowStr);
        return;
      }
      setSlots(instant.rawSlots);
      setSelectedSlot((prev) => (prev && instant.rawSlots.includes(prev) ? prev : instant.rawSlots[0] || ""));
      setLoadingSlots(false);
      if (verifiedQuickKeysRef.current.has(dateKey)) {
        return;
      }
    } else {
      setLoadingSlots(true);
    }

    const controller = new AbortController();
    fetch("/api/frontend/slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        service_id: Number(selectedServiceId),
        clinic_id: Number(selectedClinicId),
        appointment_date: appointmentDate,
        include_bundle: !cachedBundle,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (controller.signal.aborted) return;
        verifiedQuickKeysRef.current.add(dateKey);
        if (d.bundle) {
          setQuickBundles((prev) => ({ ...prev, [pairKey]: d.bundle }));
        }
        const raw: string[] = Array.isArray(d.rawSlots) ? d.rawSlots : [];
        if (raw.length === 0 && appointmentDate === todayStr && !didAutoAdvanceDate) {
          setDidAutoAdvanceDate(true);
          setAppointmentDate(tomorrowStr);
          return;
        }
        setSlots(raw);
        setSelectedSlot((prev) => (prev && raw.includes(prev) ? prev : raw[0] || ""));
      })
      .catch(() => {
        if (!controller.signal.aborted && !cachedBundle) {
          setSlots([]);
          setSelectedSlot("");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSlots(false);
      });

    return () => controller.abort();
  }, [selectedServiceId, selectedClinicId, appointmentDate, todayStr, tomorrowStr, didAutoAdvanceDate, quickBundles]);

  const buildQuickBookingTarget = () => {
    const qs = new URLSearchParams();
    if (selectedClinicId) qs.set("clinic_id", selectedClinicId);
    if (appointmentDate) qs.set("date", appointmentDate);
    if (selectedSlot) qs.set("slot", selectedSlot);
    const q = qs.toString();
    return q ? `/booking/${selectedServiceId}?${q}` : `/booking/${selectedServiceId}`;
  };

  const handleQuickBookSubmit = async () => {
    if (!user) {
      router.push(appendRedirectParam("/login", buildQuickBookingTarget()));
      return;
    }
    if (!payMethod) {
      toast.error("No active payment method is currently enabled by administrator.");
      return;
    }
    const selectedSvc = services.find((s) => String(s.id) === selectedServiceId);
    const estPrice = Number(selectedSvc?.payable_amount || selectedSvc?.charges || 0);
    if (payMethod.toLowerCase() === "wallet" && walletBalance < estPrice) {
      toast.error(
        `Insufficient wallet balance (${formatCurrency(walletBalance)}). Please top up your wallet or pick another method.`
      );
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
      await refreshAuth();
      setShowPayModal(false);
      if (data.payment?.redirectUrl) {
        window.location.href = data.payment.redirectUrl;
        return;
      }
      toast.success("Appointment booked successfully!");
      router.push(`/appointment-details/${data.appointment_id}?payment=success`);
    } finally {
      setBookingBusy(false);
    }
  };

  const instantLinks = Array.isArray(section1.instant_link)
    ? (section1.instant_link as string[])
    : ["doctors", "clinics", "services"];

  const isBannerSwitchOn = (val: unknown) => {
    if (val === undefined || val === null) return true;
    if (Array.isArray(val)) return val.length > 0;
    return val !== "off" && val !== 0 && val !== "0" && val !== false;
  };
  const showHeroSearch = isBannerSwitchOn(section1.enable_search);
  const showQuickBooking = isBannerSwitchOn(section1.enable_quick_booking);

  const linkMeta: Record<string, { href: string; icon: string; label: string }> = {
    clinics: { href: "/clinics", icon: "ph-hospital", label: "Clinics" },
    services: { href: "/services", icon: "ph-first-aid-kit", label: "Services" },
    doctors: { href: "/doctors", icon: "ph-stethoscope", label: "Doctors" },
  };

  const payModalNode =
    showPayModal && mounted
      ? createPortal(
          <>
            <div
              className="react-modal-backdrop"
              style={{ zIndex: 2040 }}
              onClick={() => setShowPayModal(false)}
            />
            <div className="modal fade show d-block" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content section-bg">
                  <div className="modal-header border-bottom">
                    <h5 className="modal-title fw-semibold">Choose Payment Method</h5>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setShowPayModal(false)}
                      aria-label="Close"
                    />
                  </div>
                  <div className="modal-body">
                    {paymentMethods.length === 0 ? (
                      <div className="alert alert-warning mb-0 small">
                        <i className="ph ph-warning-circle me-1" />
                        No payment methods are currently enabled by the administrator.
                      </div>
                    ) : (
                      <div className="d-flex flex-column gap-2">
                        {paymentMethods.map((m) => {
                          const key = m.toLowerCase();
                          return (
                            <label
                              key={m}
                              className="d-flex align-items-center justify-content-between p-3 border rounded cursor-pointer"
                            >
                              <span className="d-flex align-items-center gap-2">
                                <img
                                  src={getGatewayIconUrl(m)}
                                  width={22}
                                  height={22}
                                  alt={getGatewayDisplayLabel(m)}
                                />
                                <span className="fw-semibold">
                                  {GATEWAY_LABELS[key] || getGatewayDisplayLabel(m)}
                                  {key === "wallet" && user && (
                                    <small className="text-success ms-2 fw-semibold">
                                      (Balance: {formatCurrency(walletBalance)})
                                    </small>
                                  )}
                                </span>
                              </span>
                              <input
                                type="radio"
                                className="form-check-input"
                                name="quick_pay"
                                checked={payMethod === m}
                                onChange={() => setPayMethod(m)}
                              />
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="modal-footer border-top">
                    <button type="button" className="btn btn-light" onClick={() => setShowPayModal(false)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary px-4"
                      disabled={bookingBusy || paymentMethods.length === 0 || !payMethod}
                      onClick={handleQuickBookSubmit}
                    >
                      {bookingBusy ? "Booking..." : "Confirm & Pay"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>,
          document.body
        )
      : null;

  return (
    <>
      <div
        className="banner-section-wrapper position-relative"
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current === null || slides.length <= 1) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
          const dx = endX - touchStartXRef.current;
          touchStartXRef.current = null;
          if (Math.abs(dx) > 40) {
            setSlideIdx((i) => (dx < 0 ? (i + 1) % slides.length : (i - 1 + slides.length) % slides.length));
          }
        }}
      >
        <div className="main-banner slick-slider position-relative">
          <div className="slick-item position-relative overflow-hidden">
            <img
              className="main-banner-image w-100 h-100"
              src={slides[slideIdx]?.image || "/img/frontend/banner.jpg"}
              alt={slides[slideIdx]?.name || "MedicsOnline Healthcare"}
              decoding="async"
              fetchPriority={slideIdx === 0 ? "high" : "auto"}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = "/img/frontend/banner.jpg";
              }}
            />
          </div>

          {slides.length > 1 && (
            <>
              <button
                type="button"
                className="slick-prev slick-arrow hero-slider-arrow"
                aria-label="Previous slide"
                onClick={() => setSlideIdx((i) => (i - 1 + slides.length) % slides.length)}
              >
                <i className="ph ph-caret-left" />
              </button>
              <button
                type="button"
                className="slick-next slick-arrow hero-slider-arrow"
                aria-label="Next slide"
                onClick={() => setSlideIdx((i) => (i + 1) % slides.length)}
              >
                <i className="ph ph-caret-right" />
              </button>
            </>
          )}
        </div>

        <div className="banner-content">
          <div className="container">
            <div className="row">
              <div className="col-lg-8">
                <div className="banner-content-wrapper">
                  <h2 className="banner-content-title mb-4 mb-md-5">
                    {String(section1.title || "Your Health, Our Priority - Book An Appointment Today!")}
                  </h2>

                  {showHeroSearch && (
                    <div className="banner-content-search-box">
                      <form
                        id="search-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (searchQ.trim()) {
                            router.push(`/search?query=${encodeURIComponent(searchQ.trim())}`);
                          }
                        }}
                      >
                        <div className="d-flex align-items-center p-2 rounded section-bg shadow-sm">
                          <div className="icon ps-2">
                            <i className="ph ph-magnifying-glass align-middle" />
                          </div>
                          <input
                            type="text"
                            className="form-control px-2 py-2 h-auto"
                            placeholder="Search doctors, clinics, services..."
                            value={searchQ}
                            onChange={(e) => setSearchQ(e.target.value)}
                          />
                          <button type="submit" className="btn btn-primary flex-shrink-0">
                            Search
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {instantLinks.length > 0 && (
                    <div className="mt-md-5 mt-4">
                      <div className="d-flex flex-wrap align-items-center gap-3 instant-link">
                        <h6 className="mb-0 font-size-14 instant-link-title">
                          Instant link:
                        </h6>
                        <ul className="list-inline m-0 p-0 d-flex flex-wrap align-items-center row-gap-2 column-gap-3">
                          {instantLinks.map((lnk) => {
                            const meta = linkMeta[lnk.toLowerCase()];
                            if (!meta) return null;
                            return (
                              <li key={lnk}>
                                <Link href={meta.href} className="btn btn-secondary rounded-pill">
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

      {/* Quick Appointment Booking Bar (Exact banner.blade.php L87-143 structure) */}
      {showQuickBooking && (
        <div className="container">
          <div className="row">
            <div className="col-lg-12">
              <div className="book-appointment-box section-bg rounded px-4 px-md-5 py-4 shadow-sm">
                <h5 className="mb-0 fw-semibold">Quickly Book Your Appointment Now</h5>

                <div className="row align-items-center book-appointment-content mt-4 g-3">
                  <div className="col-xl-5">
                    <div className="row align-items-center g-3">
                      <div className="col-md-6">
                        <select
                          aria-label="Select Service"
                          className="form-select bg-body border-0"
                          value={selectedServiceId}
                          onChange={(e) => {
                            const nextServiceId = e.target.value;
                            setSelectedServiceId(nextServiceId);
                            setSelectedSlot("");
                            if (nextServiceId && selectedClinicId) {
                              const nextSvc = services.find((s) => String(s.id) === nextServiceId);
                              if (nextSvc && nextSvc.clinic_ids.length > 0 && !nextSvc.clinic_ids.includes(Number(selectedClinicId))) {
                                setSelectedClinicId("");
                              }
                            }
                          }}
                        >
                          <option value="">
                            {selectedClinicId ? `Select Service (${matchingServices.length} at clinic)` : "Select Service"}
                          </option>
                          {matchingServices.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="col-md-6">
                        <div className="d-flex align-items-center gap-1">
                          <select
                            aria-label="Select Clinic"
                            className="form-select bg-body border-0"
                            value={selectedClinicId}
                            onChange={(e) => {
                              const nextClinicId = e.target.value;
                              setSelectedClinicId(nextClinicId);
                              setSelectedSlot("");
                              if (nextClinicId && selectedServiceId) {
                                const currentSvc = services.find((s) => String(s.id) === selectedServiceId);
                                if (currentSvc && currentSvc.clinic_ids.length > 0 && !currentSvc.clinic_ids.includes(Number(nextClinicId))) {
                                  setSelectedServiceId("");
                                }
                              }
                            }}
                          >
                            <option value="">
                              {selectedServiceId ? `Select Clinic (${matchingClinics.length} offering)` : "Select Clinic"}
                            </option>
                            {matchingClinics.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                                {typeof c.distance_km === "number"
                                  ? ` (${c.distance_km.toFixed(1)} km)`
                                  : c.city_name
                                  ? ` (${c.city_name})`
                                  : ""}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={handleFindNearestClinic}
                            disabled={locatingNearest}
                            className="btn btn-sm btn-outline-light text-primary bg-body border-0 flex-shrink-0"
                            title="Use My Location (Nearest Clinic)"
                          >
                            <i className={`ph ${locatingNearest ? "ph-spinner" : "ph-navigation-arrow"}`} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="col-xl-7">
                    <div className="row align-items-center g-3">
                      <div className="col-md-5 date-filter-input">
                        <div className="input-group custom-input-group position-relative">
                          <input
                            type="date"
                            aria-label="Choose your date"
                            className="form-control bg-body border-0 kivi-date-input"
                            min={todayStr}
                            value={appointmentDate}
                            onChange={(e) => {
                              setDidAutoAdvanceDate(true);
                              setAppointmentDate(e.target.value);
                            }}
                          />
                          <span className="input-group-text pointer-events-none">
                            <i className="ph ph-calendar" />
                          </span>
                        </div>
                      </div>

                      <div className="col-md-4">
                        <select
                          aria-label="Select Time"
                          className="form-select bg-body border-0"
                          value={selectedSlot}
                          onChange={(e) => setSelectedSlot(e.target.value)}
                          disabled={loadingSlots || slots.length === 0}
                        >
                          <option value="">
                            {loadingSlots ? "Loading..." : slots.length ? "Select Time" : "Select Time"}
                          </option>
                          {slots.map((sl) => (
                            <option key={sl} value={sl}>{formatSlot12h(sl)}</option>
                          ))}
                        </select>
                      </div>

                      <div className="col-md-3">
                        <button
                          type="button"
                          className="btn btn-secondary w-100"
                          disabled={!selectedServiceId || !selectedClinicId || !selectedSlot}
                          onClick={() => {
                            if (!user) {
                              router.push(appendRedirectParam("/login", buildQuickBookingTarget()));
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
                {showLocationLabel && userAddressLabel && (
                  <div className="mt-2 pt-2 border-top d-flex align-items-center gap-2 font-size-13 text-muted">
                    <i className="ph-fill ph-map-pin text-primary" />
                    <span>
                      Near: <strong className="text-body">{userAddressLabel}</strong>
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {payModalNode}
    </>
  );
}

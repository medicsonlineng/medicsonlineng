"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { EnrichedClinic, EnrichedDoctor, EnrichedService } from "@/lib/frontend-data";
import { sortClinicsByDistance } from "@/lib/location";
import { resolveCurrentClientLocation } from "@/lib/client-geolocation";
import { LocationPickerMap } from "@/components/common/LocationPickerMap";
import { useApp } from "@/components/providers/AppProvider";
import { getGatewayDisplayLabel, getGatewayIconUrl } from "@/lib/payment-gateways";
import { appendRedirectParam } from "@/lib/redirect";
import {
  computeSlotsFromBundle,
  findNextAvailableDateFromBundle,
  formatLocalDateYMD,
  type ClinicDoctorScheduleBundle,
} from "@/lib/slots-engine";

interface PricingState {
  service_price: number;
  service_amount: number;
  discount_amount: number;
  total_inclusive_tax: number;
  total_exclusive_tax: number;
  total_amount: number;
  is_enable_advance_payment: number;
  advance_payment_percentage: number;
  advance_payable_amount: number;
  exclusive_tax_data: Array<{ title: string; amount: number; value: number; type: string }>;
  payment_methods: string[];
  wallet_balance: number;
}

export function BookingWizardClient({
  service,
  clinics,
  doctors,
  initialClinicId,
  initialDoctorId,
  initialDate,
  initialSlot,
  initialStep,
  initialTodayStr,
  initialSlotBundles,
}: {
  service: EnrichedService;
  clinics: EnrichedClinic[];
  doctors: EnrichedDoctor[];
  initialClinicId?: number;
  initialDoctorId?: number;
  initialDate?: string;
  initialSlot?: string;
  initialStep?: number;
  initialTodayStr?: string;
  initialSlotBundles?: Record<string, ClinicDoctorScheduleBundle>;
}) {
  const router = useRouter();
  const { user, formatCurrency, refreshAuth } = useApp();

  const todayStr = initialTodayStr || formatLocalDateYMD(new Date());
  const matchedInitialDoctor = useMemo(
    () =>
      initialDoctorId
        ? doctors.find((d) => d.id === initialDoctorId || d.doctor_id === initialDoctorId) || null
        : null,
    [doctors, initialDoctorId]
  );
  const doctorLocked = Boolean(matchedInitialDoctor);
  const doctorScopedClinics = useMemo(() => {
    if (!matchedInitialDoctor || matchedInitialDoctor.clinic_ids.length === 0) return clinics;
    const filtered = clinics.filter((c) => matchedInitialDoctor.clinic_ids.includes(c.id));
    return filtered.length > 0 ? filtered : clinics;
  }, [clinics, matchedInitialDoctor]);

  const initialClinicObj =
    (initialClinicId ? clinics.find((c) => c.id === initialClinicId) : null) ||
    doctorScopedClinics[0] ||
    clinics[0] ||
    null;

  const initialDoctorObj =
    matchedInitialDoctor ||
    (initialClinicObj
      ? doctors.find((d) => d.clinic_ids.length === 0 || d.clinic_ids.includes(initialClinicObj.id))
      : null) ||
    doctors[0] ||
    null;

  const initialClinicMatchedDoctors = initialClinicObj
    ? doctors.filter((d) => d.clinic_ids.length === 0 || d.clinic_ids.includes(initialClinicObj.id))
    : doctors;

  const computedDefaultStep =
    initialClinicId && (initialDoctorId || doctorLocked)
      ? 2
      : doctorLocked && doctorScopedClinics.length === 1
      ? 2
      : initialClinicId && initialClinicMatchedDoctors.length === 1 && Boolean(initialSlot)
      ? 2
      : initialClinicId
      ? 1
      : 0;
  const startStep =
    typeof initialStep === "number" &&
    Number.isInteger(initialStep) &&
    initialStep >= 0 &&
    initialStep <= 3
      ? initialStep
      : computedDefaultStep;

  const validInitialDate =
    initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate) && initialDate >= todayStr
      ? initialDate
      : todayStr;
  const cleanInitialSlot = typeof initialSlot === "string" ? initialSlot.trim() : "";

  const steps = ["Choose Clinic", "Choose Doctor", "Choose Date & Time", "Review & Pay"];
  const [step, setStep] = useState<number>(startStep);

  const [selectedClinic, setSelectedClinic] = useState<EnrichedClinic | null>(initialClinicObj);
  const [selectedDoctor, setSelectedDoctor] = useState<EnrichedDoctor | null>(initialDoctorObj);
  const [appointmentDate, setAppointmentDate] = useState<string>(validInitialDate);
  const [slotBundles, setSlotBundles] = useState<Record<string, ClinicDoctorScheduleBundle>>(
    () => initialSlotBundles || {}
  );
  const [liveOverrides, setLiveOverrides] = useState<
    Record<string, { rawSlots: string[]; formattedSlots: string[] }>
  >({});
  const verifiedKeysRef = useRef<Set<string>>(new Set());
  const didApplyInitialSlotRef = useRef<boolean>(false);
  const didRestoreDraftRef = useRef<boolean>(false);
  const [selectedSlot, setSelectedSlot] = useState<string>(cleanInitialSlot);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [bookForOthers, setBookForOthers] = useState(false);
  const [otherPatients, setOtherPatients] = useState<Array<Record<string, unknown>>>([]);
  const [selectedOtherId, setSelectedOtherId] = useState<number | null>(null);
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [newMember, setNewMember] = useState({
    first_name: "",
    last_name: "",
    contactNumber: "",
    dob: "",
    gender: "male",
    relation: "Parents",
  });

  const [medicalHistory, setMedicalHistory] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [pricing, setPricing] = useState<PricingState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [userAddressLabel, setUserAddressLabel] = useState("");
  const [locatingClinic, setLocatingClinic] = useState(false);

  const orderedClinics: Array<EnrichedClinic & { distance_km?: number }> = userCoords
    ? sortClinicsByDistance(doctorScopedClinics, userCoords.lat, userCoords.lng)
    : doctorScopedClinics;

  const handleSortNearest = async () => {
    setLocatingClinic(true);
    try {
      const loc = await resolveCurrentClientLocation();
      if (!loc.ok || loc.latitude === undefined || loc.longitude === undefined) {
        toast.info(loc.message || "Location access declined.");
        return;
      }
      const addrLabel =
        (loc.formatted_address || "").trim() ||
        [loc.city_name, loc.state_name, loc.country_name].filter(Boolean).join(", ");

      const coords = { lat: loc.latitude, lng: loc.longitude };
      setUserCoords(coords);
      setUserAddressLabel(addrLabel);
      const sorted = sortClinicsByDistance(clinics, coords.lat, coords.lng);
      if (sorted[0]) setSelectedClinic(sorted[0]);
      toast.success(
        sorted[0]?.distance_km !== undefined
          ? `Closest hospital selected: ${sorted[0].name} (${sorted[0].distance_km.toFixed(1)} km away)`
          : "Hospitals sorted nearest to you!"
      );
    } finally {
      setLocatingClinic(false);
    }
  };

  const clinicMatchedDoctors = selectedClinic
    ? doctors.filter((d) => d.clinic_ids.length === 0 || d.clinic_ids.includes(selectedClinic.id))
    : doctors;
  const filteredDoctors = clinicMatchedDoctors.length > 0 ? clinicMatchedDoctors : doctors;

  // Keep a valid doctor selected whenever clinic changes
  useEffect(() => {
    if (doctorLocked && matchedInitialDoctor) {
      if (
        !selectedDoctor ||
        (selectedDoctor.id !== matchedInitialDoctor.id &&
          (matchedInitialDoctor.clinic_ids.length === 0 ||
            !selectedClinic ||
            matchedInitialDoctor.clinic_ids.includes(selectedClinic.id)))
      ) {
        setSelectedDoctor(matchedInitialDoctor);
        return;
      }
    }
    if (filteredDoctors.length > 0 && (!selectedDoctor || !filteredDoctors.some((d) => d.id === selectedDoctor.id))) {
      setSelectedDoctor(filteredDoctors[0]);
    }
  }, [selectedClinic?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadOtherPatients = useCallback(async () => {
    const res = await fetch("/api/frontend/patient?section=other_patients");
    if (res.ok) {
      const d = await res.json();
      setOtherPatients(d.data || []);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadOtherPatients();
    } else {
      setOtherPatients([]);
    }
  }, [user, loadOtherPatients]);

  const draftStorageKey = `medics_booking_draft_${service.id}`;

  useEffect(() => {
    if (!user || didRestoreDraftRef.current || typeof window === "undefined") return;
    didRestoreDraftRef.current = true;
    try {
      const raw = window.sessionStorage.getItem(draftStorageKey);
      if (!raw) return;
      window.sessionStorage.removeItem(draftStorageKey);
      const draft = JSON.parse(raw) as {
        clinicId?: number;
        doctorId?: number;
        appointmentDate?: string;
        selectedSlot?: string;
        bookForOthers?: boolean;
        selectedOtherId?: number | null;
        medicalHistory?: string;
        paymentMethod?: string;
        step?: number;
        savedAt?: number;
      };
      if (draft.savedAt && Date.now() - draft.savedAt > 30 * 60 * 1000) return;
      if (draft.clinicId) {
        const matchedClinic = clinics.find((c) => c.id === Number(draft.clinicId));
        if (matchedClinic) setSelectedClinic(matchedClinic);
      }
      if (draft.doctorId) {
        const matchedDoc = doctors.find(
          (d) => d.doctor_id === Number(draft.doctorId) || d.id === Number(draft.doctorId)
        );
        if (matchedDoc) setSelectedDoctor(matchedDoc);
      }
      if (
        draft.appointmentDate &&
        /^\d{4}-\d{2}-\d{2}$/.test(draft.appointmentDate) &&
        draft.appointmentDate >= todayStr
      ) {
        setAppointmentDate(draft.appointmentDate);
      }
      if (draft.selectedSlot) setSelectedSlot(draft.selectedSlot);
      if (typeof draft.bookForOthers === "boolean") setBookForOthers(draft.bookForOthers);
      if (draft.selectedOtherId !== undefined) setSelectedOtherId(draft.selectedOtherId);
      if (typeof draft.medicalHistory === "string") setMedicalHistory(draft.medicalHistory);
      if (typeof draft.paymentMethod === "string" && draft.paymentMethod) {
        setPaymentMethod(draft.paymentMethod);
      }
      if (
        typeof draft.step === "number" &&
        Number.isInteger(draft.step) &&
        draft.step >= 0 &&
        draft.step <= 3
      ) {
        setStep(draft.step);
      }
    } catch {
      // ignore storage errors
    }
  }, [user, draftStorageKey, clinics, doctors, todayStr]);

  // Recalculate pricing whenever clinic or doctor changes
  useEffect(() => {
    fetch("/api/frontend/pricing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service_id: service.id,
        clinic_id: selectedClinic?.id,
        doctor_id: selectedDoctor?.doctor_id || selectedDoctor?.id,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.status) {
          setPricing(d);
          setPaymentMethod((prev) =>
            d.payment_methods?.length
              ? prev && d.payment_methods.includes(prev)
                ? prev
                : d.payment_methods[0]
              : ""
          );
        }
      });
  }, [service.id, selectedClinic?.id, selectedDoctor?.id, selectedDoctor?.doctor_id]);

  const activeBundleKey =
    selectedClinic && selectedDoctor
      ? `${selectedClinic.id}:${selectedDoctor.doctor_id}`
      : "";
  const activeBundle = activeBundleKey ? slotBundles[activeBundleKey] : undefined;
  const activeDateKey =
    activeBundleKey && appointmentDate ? `${activeBundleKey}:${appointmentDate}` : "";

  const instantBundleSlots = useMemo(() => {
    if (!activeBundle || !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) return null;
    return computeSlotsFromBundle(activeBundle, appointmentDate);
  }, [activeBundle, appointmentDate]);

  const activeSlotsData = useMemo(() => {
    if (activeDateKey && liveOverrides[activeDateKey]) {
      return liveOverrides[activeDateKey];
    }
    if (instantBundleSlots) {
      return instantBundleSlots;
    }
    return { rawSlots: [] as string[], formattedSlots: [] as string[] };
  }, [activeDateKey, liveOverrides, instantBundleSlots]);

  const slots = activeSlotsData.rawSlots;
  const formattedSlots = activeSlotsData.formattedSlots;

  const nextAvailableDate = useMemo(() => {
    if (!activeBundle || slots.length > 0 || loadingSlots || !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
      return null;
    }
    return findNextAvailableDateFromBundle(activeBundle, appointmentDate, 14);
  }, [activeBundle, slots.length, loadingSlots, appointmentDate]);

  // Keep selectedSlot valid whenever slots change
  useEffect(() => {
    if (slots.length === 0) {
      if (!loadingSlots && selectedSlot !== "") setSelectedSlot("");
      return;
    }
    if (cleanInitialSlot && !didApplyInitialSlotRef.current) {
      didApplyInitialSlotRef.current = true;
      if (slots.includes(cleanInitialSlot)) {
        setSelectedSlot(cleanInitialSlot);
        return;
      }
    }
    if (!selectedSlot || !slots.includes(selectedSlot)) {
      setSelectedSlot(slots[0]);
    }
  }, [slots, selectedSlot, loadingSlots, cleanInitialSlot]);

  // Background live verification (or fetch + cache bundle when preloaded bundle is missing)
  useEffect(() => {
    if (!selectedClinic || !selectedDoctor || !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) return;
    const bundleKey = `${selectedClinic.id}:${selectedDoctor.doctor_id}`;
    const cacheKey = `${bundleKey}:${appointmentDate}`;
    const hasBundle = Boolean(slotBundles[bundleKey]);
    if (hasBundle && verifiedKeysRef.current.has(cacheKey)) {
      setLoadingSlots(false);
      return;
    }

    const controller = new AbortController();
    if (!hasBundle) {
      setLoadingSlots(true);
    }

    fetch("/api/frontend/slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        service_id: service.id,
        clinic_id: selectedClinic.id,
        doctor_id: selectedDoctor.doctor_id,
        appointment_date: appointmentDate,
        include_bundle: !hasBundle,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (controller.signal.aborted || !d?.status) return;
        verifiedKeysRef.current.add(cacheKey);
        if (d.bundle) {
          setSlotBundles((prev) => ({ ...prev, [bundleKey]: d.bundle }));
        }
        const liveRaw: string[] = Array.isArray(d.rawSlots) ? d.rawSlots : [];
        const liveFormatted: string[] = Array.isArray(d.formattedSlots) ? d.formattedSlots : [];
        const localRaw = instantBundleSlots?.rawSlots || [];
        const changed =
          !hasBundle ||
          liveRaw.length !== localRaw.length ||
          liveRaw.some((v, idx) => v !== localRaw[idx]);
        if (changed) {
          setLiveOverrides((prev) => ({
            ...prev,
            [cacheKey]: { rawSlots: liveRaw, formattedSlots: liveFormatted },
          }));
        }
      })
      .catch(() => {
        // Ignore aborts / transient background errors when bundle slots are already displayed
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingSlots(false);
        }
      });

    return () => controller.abort();
  }, [service.id, selectedClinic, selectedDoctor, appointmentDate, slotBundles, instantBundleSlots]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/frontend/patient", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_other_patient", ...newMember }),
    });
    const d = await res.json();
    if (d.status) {
      toast.success("Family member added.");
      setShowAddPatient(false);
      setNewMember({ first_name: "", last_name: "", contactNumber: "", dob: "", gender: "male", relation: "Parents" });
      await loadOtherPatients();
      if (d.data?.id) setSelectedOtherId(Number(d.data.id));
    } else {
      toast.error(d.message);
    }
  };

  const buildBookingRedirectTarget = () => {
    const qs = new URLSearchParams();
    if (selectedClinic?.id) qs.set("clinic_id", String(selectedClinic.id));
    if (selectedDoctor?.doctor_id) qs.set("doctor_id", String(selectedDoctor.doctor_id));
    if (appointmentDate) qs.set("date", appointmentDate);
    if (selectedSlot) qs.set("slot", selectedSlot);
    qs.set("step", String(step));
    return `/booking/${service.id}?${qs.toString()}`;
  };

  const loginRedirectUrl = appendRedirectParam("/login", buildBookingRedirectTarget());

  const saveBookingDraftForLogin = () => {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          clinicId: selectedClinic?.id,
          doctorId: selectedDoctor?.doctor_id,
          appointmentDate,
          selectedSlot,
          bookForOthers,
          selectedOtherId,
          medicalHistory,
          paymentMethod,
          step,
          savedAt: Date.now(),
        })
      );
    } catch {
      // ignore storage errors
    }
  };

  const handleConfirmBooking = async () => {
    if (!user) {
      saveBookingDraftForLogin();
      toast.info("Please sign in to complete your appointment booking.");
      router.push(loginRedirectUrl);
      return;
    }
    if (!selectedClinic || !selectedDoctor || !selectedSlot) {
      toast.error("Please select clinic, doctor, and an available time slot.");
      return;
    }
    if (!paymentMethod) {
      toast.error("No active payment option is currently enabled by administrator.");
      return;
    }
    if (paymentMethod.toLowerCase() === "wallet" && pricing && pricing.wallet_balance < payableNow) {
      toast.error(
        `Insufficient wallet balance (${formatCurrency(pricing.wallet_balance)}). Please select another active payment option or top up your wallet.`
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/frontend/appointments/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: service.id,
          clinic_id: selectedClinic.id,
          doctor_id: selectedDoctor.doctor_id,
          appointment_date: appointmentDate,
          appointment_time: selectedSlot,
          otherpatient_id: bookForOthers ? selectedOtherId : null,
          description: medicalHistory,
          payment_method: paymentMethod,
        }),
      });
      const data = await res.json();
      if (!data.status) {
        toast.error(data.message || "Booking failed.");
        return;
      }

      // Upload attached medical reports privately to Cloudflare R2
      if (data.appointment_id && uploadedFiles.length > 0) {
        for (const file of uploadedFiles) {
          const fd = new FormData();
          fd.append("file", file);
          fd.append("folder", "appointment-reports");
          fd.append("is_private", "1");
          fd.append("model_type", "Modules\\Appointment\\Models\\Appointment");
          fd.append("model_id", String(data.appointment_id));
          fd.append("collection_name", "file_url");
          await fetch("/api/media/upload", { method: "POST", body: fd });
        }
      }

      await refreshAuth();

      if (data.payment?.redirectUrl) {
        window.location.href = data.payment.redirectUrl;
        return;
      }

      toast.success(data.message || "Appointment confirmed!");
      router.push(`/appointment-details/${data.appointment_id}?payment=success`);
    } finally {
      setSubmitting(false);
    }
  };

  const payableNow =
    pricing && pricing.is_enable_advance_payment === 1 && pricing.advance_payable_amount > 0
      ? pricing.advance_payable_amount
      : pricing?.total_amount ?? service.payable_amount;

  return (
    <div className="list-page section-spacing px-0">
      <div className="container">
        {/* Exact KiviCare Steps Indicator */}
        <div className="mb-5 pb-2">
          <ul className="appointments-steps-list">
            {steps.map((label, idx) => (
              <li
                key={label}
                className={`appointments-steps-item ${idx < step ? "complete" : ""} ${idx === step ? "active" : ""}`}
              >
                <div className="appointments-step d-flex align-items-center gap-3">
                  <span className="flex-shrink-0">
                    <button
                      type="button"
                      className="appointments-step-inner btn btn-link text-decoration-none p-0"
                      onClick={() => idx <= step && setStep(idx)}
                    >
                      <span className="d-flex align-items-center gap-2">
                        <span className="step-counter">{idx + 1}</span>
                        <span className={`step-text mb-0 ms-2 ${idx === step ? "text-primary fw-semibold" : "text-body"}`}>
                          {label}
                        </span>
                      </span>
                    </button>
                  </span>
                  {idx < steps.length - 1 && (
                    <span className="flex-grow-1 separator">
                      <span className="line" />
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="row g-4">
          <div className="col-lg-8">
            {/* Selected summary pills */}
            <div className="row gy-3 mb-4">
              <div className="col-md-4">
                <div className="bg-primary-subtle service-box-wizard rounded p-3">
                  <p className="font-size-13 text-muted mb-1">Service</p>
                  <h6 className="font-size-14 fw-semibold mb-0">{service.name}</h6>
                </div>
              </div>
              {selectedClinic && (
                <div className="col-md-4">
                  <div className="bg-primary-subtle clinic-box-wizard rounded p-3 position-relative">
                    <button
                      type="button"
                      onClick={() => setStep(0)}
                      className="btn btn-link p-0 position-absolute top-0 end-0 m-2 text-muted"
                    >
                      <i className="ph ph-pencil-simple" />
                    </button>
                    <p className="font-size-13 text-muted mb-1">Clinic</p>
                    <h6 className="font-size-14 fw-semibold mb-0">{selectedClinic.name}</h6>
                  </div>
                </div>
              )}
              {selectedDoctor && (
                <div className="col-md-4">
                  <div className="bg-primary-subtle doctor-box-wizard rounded p-3 position-relative">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="btn btn-link p-0 position-absolute top-0 end-0 m-2 text-muted"
                    >
                      <i className="ph ph-pencil-simple" />
                    </button>
                    <p className="font-size-13 text-muted mb-1">Doctor</p>
                    <h6 className="font-size-14 fw-semibold mb-0">{selectedDoctor.full_name}</h6>
                  </div>
                </div>
              )}
            </div>

            {/* Step 0: Choose Clinic */}
            {step === 0 && (
              <div>
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                  <h5 className="fw-semibold mb-0">Select Clinic</h5>
                  <button
                    type="button"
                    disabled={locatingClinic}
                    onClick={handleSortNearest}
                    className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                  >
                    <i className="ph ph-navigation-arrow" />
                  {locatingClinic ? "Finding Nearest..." : userCoords ? "Refresh Nearest Hospital" : "Use My Location (Nearest)"}
                  </button>
                </div>
                {userAddressLabel && (
                  <p className="font-size-13 text-primary fw-medium mb-3">
                    <i className="ph-fill ph-map-pin me-1" />
                    Sorted nearest to: {userAddressLabel}
                  </p>
                )}
                <div className="row row-cols-1 row-cols-md-2 g-3">
                  {orderedClinics.map((c) => {
                    const active = selectedClinic?.id === c.id;
                    return (
                      <div key={c.id} className="col">
                        <div
                          onClick={() => setSelectedClinic(c)}
                          className={`section-bg rounded p-3 cursor-pointer border ${
                            active ? "border-primary border-2" : "border-transparent"
                          }`}
                        >
                          <div className="d-flex gap-3 align-items-center">
                            <img
                              src={c.file_url}
                              alt={c.name}
                              width={68}
                              height={68}
                              className="rounded object-fit-cover"
                            />
                            <div>
                              <h6 className="fw-semibold mb-1">{c.name}</h6>
                              <p className="font-size-13 text-muted mb-1 line-count-1">
                                <i className="ph ph-map-pin-line me-1" />
                                {[c.address, c.city_name].filter(Boolean).join(", ")}
                              </p>
                              <div className="d-flex flex-wrap gap-1 align-items-center">
                                <span className="badge bg-success-subtle text-success">Open</span>
                                {typeof c.distance_km === "number" && (
                                  <span className="badge bg-primary-subtle text-primary">
                                    {c.distance_km.toFixed(1)} km away
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {(selectedClinic || userCoords) && (
                  <div className="row g-3 mt-2">
                    {selectedClinic && (
                      <div className={userCoords ? "col-lg-6" : "col-12"}>
                        <div className="kivi-map-panel">
                          <div className="d-flex align-items-center justify-content-between px-1 pb-2">
                            <span className="badge bg-primary-subtle text-primary px-2 py-1 d-inline-flex align-items-center gap-1 fw-semibold">
                              <i className="ph-fill ph-hospital" />
                              Hospital Exact Location
                            </span>
                            {userCoords &&
                              selectedClinic.latitude &&
                              selectedClinic.longitude && (
                                <a
                                  href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
                                    `${userCoords.lat},${userCoords.lng}`
                                  )}&destination=${encodeURIComponent(
                                    `${selectedClinic.latitude},${selectedClinic.longitude}`
                                  )}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="small text-primary text-decoration-none fw-medium"
                                >
                                  Route <i className="ph ph-arrow-square-out align-middle" />
                                </a>
                              )}
                          </div>
                          <LocationPickerMap
                            readOnly
                            height={190}
                            preferExactCoords={!selectedClinic.address}
                            address={selectedClinic.address || ""}
                            cityName={selectedClinic.city_name || ""}
                            stateName={selectedClinic.state_name || ""}
                            countryName={selectedClinic.country_name || "Nigeria"}
                            latitude={selectedClinic.latitude}
                            longitude={selectedClinic.longitude}
                          />
                        </div>
                      </div>
                    )}
                    {userCoords && (
                      <div className={selectedClinic ? "col-lg-6" : "col-12"}>
                        <div className="kivi-map-panel">
                          <div className="d-flex align-items-center justify-content-between px-1 pb-2">
                            <span className="badge bg-success-subtle text-success px-2 py-1 d-inline-flex align-items-center gap-1 fw-semibold">
                              <i className="ph-fill ph-crosshair" />
                              My Exact Location
                            </span>
                            <span className="small text-muted">GPS Lock</span>
                          </div>
                          <LocationPickerMap
                            readOnly
                            height={190}
                            preferExactCoords
                            address={userAddressLabel || `${userCoords.lat.toFixed(5)}, ${userCoords.lng.toFixed(5)}`}
                            latitude={userCoords.lat}
                            longitude={userCoords.lng}
                            countryName="Nigeria"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Step 1: Choose Doctor */}
            {step === 1 && (
              <div>
                <h5 className="fw-semibold mb-3">Select Doctor</h5>
                <div className="row row-cols-1 row-cols-md-2 g-3">
                  {filteredDoctors.map((d) => {
                    const active = selectedDoctor?.id === d.id;
                    return (
                      <div key={d.id} className="col">
                        <div
                          onClick={() => setSelectedDoctor(d)}
                          className={`section-bg rounded p-3 cursor-pointer border ${
                            active ? "border-primary border-2" : "border-transparent"
                          }`}
                        >
                          <div className="d-flex gap-3 align-items-center">
                            <img
                              src={d.profile_image}
                              alt={d.full_name}
                              width={64}
                              height={64}
                              className="rounded-circle object-fit-cover"
                            />
                            <div>
                              <h6 className="fw-semibold mb-1">{d.full_name}</h6>
                              <p className="font-size-13 text-primary mb-1">{d.expert}</p>
                              <small className="text-muted">
                                <i className="ph-fill ph-star text-warning me-1" />
                                {d.average_rating} · {d.total_appointment} Patients
                              </small>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 2: Choose Date, Slot, Other Patient, Medical History & Reports */}
            {step === 2 && (
              <div className="d-flex flex-column gap-4">
                <div>
                  <h6 className="fw-semibold mb-2">Choose Date</h6>
                  <input
                    type="date"
                    className="form-control"
                    min={todayStr}
                    value={appointmentDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                        setAppointmentDate(val < todayStr ? todayStr : val);
                      }
                    }}
                  />
                </div>

                <div className="section-bg rounded p-3">
                  <h6 className="fw-semibold mb-3">Available Time Slots</h6>
                  {loadingSlots && slots.length === 0 ? (
                    <div className="text-muted font-size-14">Checking doctor availability...</div>
                  ) : slots.length === 0 ? (
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                      <span className="text-danger font-size-14">
                        No slots available for this date. Please pick another date.
                      </span>
                      {nextAvailableDate && (
                        <button
                          type="button"
                          onClick={() => setAppointmentDate(nextAvailableDate)}
                          className="btn btn-sm btn-outline-primary"
                        >
                          Jump to Next Available ({nextAvailableDate})
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="d-flex flex-wrap gap-2">
                      {slots.map((raw, i) => (
                        <button
                          key={raw}
                          type="button"
                          onClick={() => setSelectedSlot(raw)}
                          className={`btn btn-sm ${
                            selectedSlot === raw ? "btn-primary" : "btn-outline-primary"
                          }`}
                        >
                          {formattedSlots[i] || raw}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Book for Others */}
                <div className="section-bg rounded p-3">
                  <div className="d-flex align-items-center justify-content-between">
                    <h6 className="mb-0 fw-semibold">Booking for Someone Else?</h6>
                    <div className="form-check form-switch">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        checked={bookForOthers}
                        onChange={(e) => setBookForOthers(e.target.checked)}
                      />
                    </div>
                  </div>
                  {bookForOthers && (
                    <div className="mt-3 pt-3 border-top">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="font-size-14 fw-medium">Select Family Member</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          onClick={() => setShowAddPatient(true)}
                        >
                          + Add Patient
                        </button>
                      </div>
                      <div className="d-flex flex-wrap gap-2">
                        {otherPatients.map((p) => (
                          <button
                            key={Number(p.id)}
                            type="button"
                            onClick={() => setSelectedOtherId(Number(p.id))}
                            className={`btn btn-sm ${
                              selectedOtherId === Number(p.id) ? "btn-primary" : "btn-light"
                            }`}
                          >
                            {String(p.first_name)} {String(p.last_name)} ({String(p.relation)})
                          </button>
                        ))}
                        {otherPatients.length === 0 && (
                          <span className="text-muted font-size-13">No family members added yet.</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Medical History & Report Upload */}
                <div>
                  <h6 className="fw-semibold mb-2">Medical History / Symptoms</h6>
                  <textarea
                    className="form-control"
                    rows={3}
                    placeholder="Enter any symptoms, allergies, or relevant medical history..."
                    value={medicalHistory}
                    onChange={(e) => setMedicalHistory(e.target.value)}
                  />
                </div>

                <div>
                  <h6 className="fw-semibold mb-2">Upload Medical Reports (Optional)</h6>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    className="form-control"
                    onChange={(e) => setUploadedFiles(Array.from(e.target.files || []))}
                  />
                  {uploadedFiles.length > 0 && (
                    <div className="mt-2 font-size-13 text-primary">
                      {uploadedFiles.length} file(s) ready to upload securely to R2.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 3: Payment Method Selection */}
            {step === 3 && (
              <div>
                <h5 className="fw-semibold mb-3">Choose Payment Method</h5>
                {!user && (
                  <div className="alert alert-info d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                    <span className="font-size-14">
                      <i className="ph ph-info me-1" /> Sign in to your MedicsOnline account to confirm and pay for this booking.
                    </span>
                    <Link
                      href={loginRedirectUrl}
                      onClick={saveBookingDraftForLogin}
                      className="btn btn-sm btn-primary"
                    >
                      Sign In Now
                    </Link>
                  </div>
                )}
                <div className="section-bg rounded p-3 d-flex flex-column gap-2">
                  {!pricing ? (
                    <div className="text-muted small py-2">Loading active payment options...</div>
                  ) : pricing.payment_methods.length === 0 ? (
                    <div className="alert alert-warning small mb-0">
                      <i className="ph ph-warning-circle me-1" />
                      No active payment methods are currently enabled by the administrator.
                    </div>
                  ) : (
                    pricing.payment_methods.map(
                      (method) => (
                        <label
                          key={method}
                          className={`d-flex align-items-center justify-content-between p-3 rounded bg-body border cursor-pointer ${
                            paymentMethod === method ? "border-primary border-2" : ""
                          }`}
                        >
                          <span className="d-flex align-items-center gap-3">
                            <img
                              src={getGatewayIconUrl(method)}
                              width={24}
                              height={24}
                              alt={getGatewayDisplayLabel(method)}
                            />
                            <span className="fw-semibold">
                              {getGatewayDisplayLabel(method)}
                              {method.toLowerCase() === "wallet" && pricing && (
                                <small className="text-success ms-2">
                                  (Balance: {formatCurrency(pricing.wallet_balance)})
                                </small>
                              )}
                            </span>
                          </span>
                          <input
                            type="radio"
                            className="form-check-input"
                            name="booking_payment_method"
                            checked={paymentMethod === method}
                            onChange={() => setPaymentMethod(method)}
                          />
                        </label>
                      )
                    )
                  )}
                </div>
              </div>
            )}

            {/* Wizard Navigation Buttons */}
            <div className="d-flex justify-content-between mt-4 pt-3 border-top">
              <button
                type="button"
                className="btn btn-light"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                <i className="ph ph-caret-left me-1" /> Previous Step
              </button>

              {step < 3 ? (
                <button
                  type="button"
                  className="btn btn-secondary px-4"
                  onClick={() => {
                    if (step === 0) {
                      if (!selectedClinic) return toast.error("Select a clinic first.");
                      if (doctorLocked && selectedDoctor) {
                        setStep(2);
                        return;
                      }
                    }
                    if (step === 1 && !selectedDoctor) return toast.error("Select a doctor first.");
                    if (step === 2 && !selectedSlot) return toast.error("Select an available time slot.");
                    setStep((s) => s + 1);
                  }}
                >
                  Next <i className="ph ph-caret-right ms-1" />
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary px-5"
                  disabled={submitting || !pricing?.payment_methods?.length || !paymentMethod}
                  onClick={handleConfirmBooking}
                >
                  {submitting ? "Processing..." : `Pay ${formatCurrency(payableNow)} & Confirm`}
                </button>
              )}
            </div>
          </div>

          {/* Sticky Payment Summary Card */}
          <div className="col-lg-4">
            <div className="section-bg rounded p-4 position-sticky" style={{ top: 100 }}>
              <h5 className="fw-semibold mb-3 pb-2 border-bottom">Payment Summary</h5>
              <div className="d-flex flex-column gap-2 font-size-14">
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Service Price</span>
                  <span className="fw-semibold">
                    {formatCurrency(pricing?.service_price ?? service.charges)}
                  </span>
                </div>
                {(pricing?.total_inclusive_tax ?? 0) > 0 && (
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Inclusive Tax</span>
                    <span>{formatCurrency(pricing?.total_inclusive_tax)}</span>
                  </div>
                )}
                {(pricing?.discount_amount ?? 0) > 0 && (
                  <div className="d-flex justify-content-between text-success">
                    <span>Discount</span>
                    <span>-{formatCurrency(pricing?.discount_amount)}</span>
                  </div>
                )}
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Subtotal</span>
                  <span>{formatCurrency(pricing?.service_amount ?? service.payable_amount)}</span>
                </div>
                {(pricing?.exclusive_tax_data || []).map((t, idx) => (
                  <div key={idx} className="d-flex justify-content-between font-size-13">
                    <span className="text-muted">
                      {t.title} ({t.type === "percent" ? `${t.value}%` : formatCurrency(t.value)})
                    </span>
                    <span>{formatCurrency(t.amount)}</span>
                  </div>
                ))}
                <hr className="my-2" />
                <div className="d-flex justify-content-between fs-6 fw-bold">
                  <span>Total Amount</span>
                  <span className="text-primary">
                    {formatCurrency(pricing?.total_amount ?? service.payable_amount)}
                  </span>
                </div>
                {pricing?.is_enable_advance_payment === 1 && pricing.advance_payable_amount > 0 && (
                  <div className="alert alert-warning py-2 mt-2 mb-0 font-size-13">
                    <strong>Advance Payable Now ({pricing.advance_payment_percentage}%):</strong>{" "}
                    {formatCurrency(pricing.advance_payable_amount)}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add Other Patient Modal */}
      {showAddPatient && (
        <>
          <div className="react-modal-backdrop" onClick={() => setShowAddPatient(false)} />
          <div className="modal fade show d-block" tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered modal-lg">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">Add Family Member</h5>
                  <button type="button" className="btn-close" onClick={() => setShowAddPatient(false)} />
                </div>
                <form onSubmit={handleAddMember}>
                  <div className="modal-body">
                    <div className="row g-3">
                      <div className="col-md-6">
                        <label className="form-label">First Name *</label>
                        <input
                          className="form-control"
                          value={newMember.first_name}
                          onChange={(e) => setNewMember({ ...newMember, first_name: e.target.value })}
                          required
                        />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label">Last Name *</label>
                        <input
                          className="form-control"
                          value={newMember.last_name}
                          onChange={(e) => setNewMember({ ...newMember, last_name: e.target.value })}
                          required
                        />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label">Phone Number *</label>
                        <input
                          className="form-control"
                          value={newMember.contactNumber}
                          onChange={(e) => setNewMember({ ...newMember, contactNumber: e.target.value })}
                          required
                        />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label">Date of Birth *</label>
                        <input
                          type="date"
                          className="form-control"
                          value={newMember.dob}
                          onChange={(e) => setNewMember({ ...newMember, dob: e.target.value })}
                          required
                        />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label">Gender</label>
                        <select
                          className="form-select"
                          value={newMember.gender}
                          onChange={(e) => setNewMember({ ...newMember, gender: e.target.value })}
                        >
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div className="col-md-6">
                        <label className="form-label">Relation</label>
                        <select
                          className="form-select"
                          value={newMember.relation}
                          onChange={(e) => setNewMember({ ...newMember, relation: e.target.value })}
                        >
                          <option value="Parents">Parents</option>
                          <option value="Siblings">Siblings</option>
                          <option value="Spouse">Spouse</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-light" onClick={() => setShowAddPatient(false)}>
                      Close
                    </button>
                    <button type="submit" className="btn btn-primary">Save Member</button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

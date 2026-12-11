"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useApp } from "@/components/providers/AppProvider";
import { SortableTh, useClientTableSort } from "@/components/backend/SortableTh";
import {
  DashboardAppointmentCalendar,
  type CalendarAppointmentEvent,
} from "@/components/backend/DashboardAppointmentCalendar";

interface DashboardPayload {
  role: string;
  telemed_status?: {
    google_meet_enabled: boolean;
    doctor_google_connected: boolean;
    doctor_google_scope_missing?: boolean;
  };
  kpis: Record<string, number>;
  charts: {
    appointment_status: Record<string, number>;
    revenue_months: string[];
    revenue_values: number[];
    booking_counts: number[];
    age_groups: { child: number; adult: number; old: number };
  };
  upcoming_appointments: Array<Record<string, unknown>>;
  payment_history: Array<Record<string, unknown>>;
  calendar_events?: CalendarAppointmentEvent[];
  top_clinics?: Array<Record<string, unknown>>;
  recent_vendors: Array<Record<string, unknown>>;
  latest_prescriptions?: Array<Record<string, unknown>>;
  top_suppliers?: Array<Record<string, unknown>>;
  low_stock_alerts?: Array<Record<string, unknown>>;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good Morning";
  if (h < 17) return "Good Afternoon";
  return "Good Evening";
}

function formatPaymentMethod(key: string): string {
  const map: Record<string, string> = {
    razor_payment_method: "Razorpay",
    str_payment_method: "Stripe",
    paystack_payment_method: "Paystack",
    paypal_payment_method: "PayPal",
    flutterwave_payment_method: "Flutterwave",
    airtel_payment_method: "Airtel",
    phonepay_payment_method: "PhonePe",
    midtrans_payment_method: "Midtrans",
    cinet_payment_method: "CinetPay",
    sadad_payment_method: "Sadad",
    wallet: "Wallet",
    cash: "Cash",
  };
  return map[key] || key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function DashboardView({
  roleOverride,
  heading,
}: {
  roleOverride?: string;
  heading?: string;
}) {
  const { user, theme, flags, formatCurrency } = useApp();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusPeriod, setStatusPeriod] = useState<"year" | "month" | "week">("year");
  const [revenuePeriod, setRevenuePeriod] = useState<"year" | "month" | "week">("year");
  const [loading, setLoading] = useState(true);
  const [verifyingVendorId, setVerifyingVendorId] = useState<number | null>(null);

  const revChartRef = useRef<HTMLDivElement>(null);
  const statusChartRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (
      from = dateFrom,
      to = dateTo,
      sPeriod = statusPeriod,
      rPeriod = revenuePeriod
    ) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (roleOverride) qs.set("role", roleOverride);
        if (from && to) {
          qs.set("from", from);
          qs.set("to", to);
        }
        qs.set("status_period", sPeriod);
        qs.set("revenue_period", rPeriod);
        const res = await fetch(`/api/backend/dashboard?${qs.toString()}`, {
          credentials: "include",
          cache: "no-store",
        });
        const json = await res.json();
        if (json.status) setData(json);
      } finally {
        setLoading(false);
      }
    },
    [dateFrom, dateTo, statusPeriod, revenuePeriod, roleOverride]
  );

  const handleVerifyVendor = async (vendorId: number) => {
    setVerifyingVendorId(vendorId);
    try {
      const res = await fetch("/api/backend/crud/multivendors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _action: "verify_user", id: vendorId }),
      });
      const d = await res.json();
      if (d.status) {
        toast.success(d.message || "Partner verified and clinics activated.");
        window.dispatchEvent(new Event("medics:notifications-updated"));
        await load();
      } else {
        toast.error(d.message || "Failed to verify clinic admin.");
      }
    } catch {
      toast.error("Verification failed.");
    } finally {
      setVerifyingVendorId(null);
    }
  };

  useEffect(() => {
    load(dateFrom, dateTo, statusPeriod, revenuePeriod);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleOverride, statusPeriod, revenuePeriod]);

  // Mount ApexCharts cleanly on client matching KiviCare colors
  useEffect(() => {
    if (!data?.charts) return;
    let cancelled = false;
    let revChart: { destroy: () => void } | null = null;
    let statusChart: { destroy: () => void } | null = null;

    const isDark = theme === "dark";
    const chartTextColor = isDark ? "#E4E7EE" : "#3F4552";
    const chartGridColor = isDark ? "#323442" : "#E5E7EB";

    import("apexcharts")
      .then(({ default: ApexCharts }) => {
        if (cancelled) return;
        if (revChartRef.current) {
          revChartRef.current.innerHTML = "";
          const chart = new ApexCharts(revChartRef.current, {
            chart: {
              type: "area",
              height: 310,
              toolbar: { show: false },
              foreColor: chartTextColor,
              background: "transparent",
            },
            theme: { mode: isDark ? "dark" : "light" },
            colors: ["#5670CC", "#F67E7D"],
            dataLabels: { enabled: false },
            stroke: { curve: "smooth", width: 2.5 },
            grid: { borderColor: chartGridColor, strokeDashArray: 4 },
            series: [
              { name: "Total Revenue", data: data.charts.revenue_values || [] },
              { name: "Appointments", data: data.charts.booking_counts || [] },
            ],
            xaxis: { categories: data.charts.revenue_months || [] },
            fill: { type: "gradient", gradient: { opacityFrom: 0.35, opacityTo: 0.04 } },
          });
          chart.render();
          revChart = chart;
        }

        if (statusChartRef.current) {
          statusChartRef.current.innerHTML = "";
          const st = data.charts.appointment_status || {};
          const isPharmaChart = (roleOverride || data?.role) === "pharma";
          const chart = new ApexCharts(statusChartRef.current, {
            chart: {
              type: "donut",
              height: 300,
              foreColor: chartTextColor,
              background: "transparent",
            },
            theme: { mode: isDark ? "dark" : "light" },
            labels: isPharmaChart
              ? ["In Stock", "Low Stock", "Expiring Soon", "Prescriptions", "Expired"]
              : ["Pending", "Confirmed", "Check In", "Checkout", "Cancelled"],
            colors: isPharmaChart
              ? ["#3ABA61", "#e5a900", "#5670CC", "#D68AF1", "#F67E7D"]
              : ["#e5a900", "#5670CC", "#D68AF1", "#3ABA61", "#F67E7D"],
            series: [
              st.pending || 0,
              st.confirmed || 0,
              st.check_in || 0,
              st.checkout || 0,
              st.cancelled || 0,
            ],
            legend: { position: "bottom", labels: { colors: chartTextColor } },
            plotOptions: {
              pie: {
                donut: {
                  size: "66%",
                },
              },
            },
          });
          chart.render();
          statusChart = chart;
        }
      })
      .catch((err) => console.error("[DashboardView ApexCharts]", err));

    return () => {
      cancelled = true;
      try {
        revChart?.destroy();
      } catch {}
      try {
        statusChart?.destroy();
      } catch {}
    };
  }, [data, theme]);

  const role = roleOverride || data?.role || "admin";
  const k = data?.kpis || {};
  const isAdmin = role === "admin" || role === "demo_admin";
  const isVendor = role === "vendor";
  const isDoctor = role === "doctor";
  const isReceptionist = role === "receptionist";
  const isPharma = role === "pharma";

  const suppliersSort = useClientTableSort(data?.top_suppliers || []);
  const lowStockSort = useClientTableSort(data?.low_stock_alerts || []);
  const topClinicsSort = useClientTableSort(data?.top_clinics || []);
  const paymentHistorySort = useClientTableSort(data?.payment_history || []);

  const kpiCards: Array<{
    title: string;
    value: string | number;
    img: string;
    href?: string;
    bgCls?: string;
  }> = isPharma
    ? [
        { title: "TOTAL MEDICINE", value: k.total_medicines ?? 0, img: "/img/dashboard/medicine.png", href: "/app/medicine" },
        { title: "AVAILABLE MEDICINE", value: k.available_medicines ?? 0, img: "/img/dashboard/services.png", href: "/app/medicine", bgCls: "bg-success-subtle" },
        { title: "LOW STOCK MEDICINE", value: k.low_stock_medicines ?? 0, img: "/img/dashboard/product.png", href: "/app/medicine", bgCls: "bg-danger-subtle" },
        { title: "EXPIRED MEDICINE", value: k.expired_medicines ?? 0, img: "/img/dashboard/expired-medicine.png", href: "/app/expired-medicine", bgCls: "bg-warning-subtle" },
        { title: "EXPIRING SOON", value: k.expiring_soon_medicines ?? 0, img: "/img/dashboard/clender.png", href: "/app/medicine", bgCls: "bg-info-subtle" },
        { title: "TOTAL PRESCRIPTIONS", value: k.total_prescriptions ?? 0, img: "/img/dashboard/appointment.png", href: "/app/prescription" },
        { title: "PURCHASED ORDERS", value: k.total_orders ?? 0, img: "/img/dashboard/product-sale.png", href: "/app/order-medicine" },
        { title: "TOTAL SUPPLIER", value: k.total_suppliers ?? 0, img: "/img/dashboard/supplier.png", href: "/app/suppliers" },
        { title: "PHARMA EARNING", value: formatCurrency(k.pharma_earning ?? k.total_revenue ?? 0), img: "/img/dashboard/revenue.png", href: "/app/earning", bgCls: "bg-success-subtle" },
      ]
    : isVendor
    ? [
        { title: "TOTAL CLINICS", value: k.total_clinics ?? 0, img: "/img/dashboard/location.png", href: "/app/clinics" },
        { title: "TOTAL ACTIVE SERVICE", value: k.total_services ?? 0, img: "/img/dashboard/services.png", href: "/app/services" },
        { title: "TOTAL APPOINTMENTS", value: k.total_appointments ?? 0, img: "/img/dashboard/appointment.png", href: "/app/appointments" },
        { title: "TOTAL DOCTORS", value: k.total_doctors ?? 0, img: "/img/dashboard/total_doctor.png", href: "/app/doctor" },
        { title: "TOTAL PATIENTS", value: k.total_users ?? 0, img: "/img/dashboard/users.png", href: "/app/customers" },
        { title: "TOTAL REVENUE", value: formatCurrency(k.total_revenue ?? 0), img: "/img/dashboard/revenue.png", href: "/app/billing-record" },
      ]
    : isDoctor
    ? [
        { title: "TOTAL APPOINTMENTS", value: k.total_appointments ?? 0, img: "/img/dashboard/appointment.png", href: "/app/appointments" },
        { title: "TOTAL PATIENTS", value: k.total_users ?? 0, img: "/img/dashboard/users.png", href: "/app/customers" },
        { title: "TOTAL SERVICES", value: k.total_services ?? 0, img: "/img/dashboard/services.png", href: "/app/services" },
        { title: "DOCTOR EARNING", value: formatCurrency(k.doctor_earning ?? 0), img: "/img/dashboard/revenue.png", href: "/app/earnings" },
      ]
    : isReceptionist
    ? [
        { title: "TOTAL APPOINTMENTS", value: k.total_appointments ?? 0, img: "/img/dashboard/appointment.png", href: "/app/appointments" },
        { title: "TOTAL PATIENTS", value: k.total_users ?? 0, img: "/img/dashboard/users.png", href: "/app/customers" },
        { title: "TOTAL DOCTORS", value: k.total_doctors ?? 0, img: "/img/dashboard/active-vendor.png", href: "/app/doctor" },
      ]
    : [
        // Exact Laravel Admin Dashboard (index.blade.php) cards
        { title: "TOTAL APPOINTMENTS", value: k.total_appointments ?? 0, img: "/img/dashboard/clender.png", href: "/app/appointments" },
        { title: "TOTAL ACTIVE SERVICE", value: k.total_services ?? 0, img: "/img/dashboard/services.png", href: "/app/services" },
        ...(flags.multiVendor
          ? [{ title: "TOTAL ACTIVE CLINIC ADMIN", value: k.total_vendors ?? 0, img: "/img/dashboard/active-vendor.png", href: "/app/multivendors" }]
          : []),
        { title: "TOTAL CLINICS", value: k.total_clinics ?? 0, img: "/img/dashboard/product-sale.png", href: "/app/clinics" },
        { title: "TOTAL PATIENTS", value: k.total_users ?? 0, img: "/img/dashboard/users.png", href: "/app/customers" },
        {
          title: flags.pharmaActive ? "TOTAL PHARMA" : "TOTAL RECEPTIONIST",
          value: flags.pharmaActive ? k.total_pharma ?? 0 : k.total_receptionists ?? 0,
          img: "/img/dashboard/total_pharma.png",
          href: flags.pharmaActive ? "/app/pharma" : "/app/receptionist",
        },
        { title: "TOTAL DOCTORS", value: k.total_doctors ?? 0, img: "/img/dashboard/total_doctor.png", href: "/app/doctor" },
        {
          title: flags.pharmaActive ? "TOTAL MEDICINE" : "ADMIN EARNING",
          value: flags.pharmaActive ? k.total_medicines ?? 0 : formatCurrency(k.admin_earning ?? 0),
          img: flags.pharmaActive ? "/img/dashboard/total_medicine.png" : "/img/dashboard/total-revenue.png",
          href: flags.pharmaActive ? "/app/medicine" : "/app/commission-revenue",
        },
        {
          title: flags.pharmaActive ? "TOTAL SUPPLIER" : "DOCTOR EARNING",
          value: flags.pharmaActive ? k.total_suppliers ?? 0 : formatCurrency(k.doctor_earning ?? 0),
          img: flags.pharmaActive ? "/img/dashboard/supplier.png" : "/img/dashboard/withdrawal.png",
          href: flags.pharmaActive ? "/app/suppliers" : "/app/earnings",
        },
        { title: "CLINIC EARNING", value: formatCurrency(k.clinic_earning ?? 0), img: "/img/dashboard/profit.png", href: "/app/vendor-earnings" },
        { title: "TOTAL REVENUE", value: formatCurrency(k.total_revenue ?? 0), img: "/img/dashboard/revenue.png", href: "/app/billing-record" },
      ];

  return (
    <div>
      {/* Exact Laravel KiviCare Greeting */}
      <div className="user-info mb-4 pb-2">
        <h1 className="fs-37 fw-bold">
          <span className="left-text text-capitalize fw-light">{getGreeting()} </span>
          <span className="right-text text-capitalize">
            {heading ? heading.replace(/Dashboard/i, "").trim() || user?.full_name : user?.full_name || "Admin"}
          </span>
        </h1>
      </div>

      {/* Doctor Google Calendar & Meet Sync Prompt */}
      {isDoctor &&
        data?.telemed_status?.google_meet_enabled &&
        !data?.telemed_status?.doctor_google_connected && (
          <div className={`alert ${data.telemed_status.doctor_google_scope_missing ? "alert-danger" : "alert-warning"} d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4`}>
            <div className="d-flex align-items-center gap-2">
              <i className="ph ph-google-logo fs-4 text-primary" />
              <div>
                <div className="fw-semibold">
                  {data.telemed_status.doctor_google_scope_missing
                    ? "Reconnect Google & Grant Calendar Permission"
                    : "Connect Google Calendar for Google Meet"}
                </div>
                <small className="text-muted">
                  {data.telemed_status.doctor_google_scope_missing
                    ? "Your connected Google account lacks calendar.events permission. Reconnect and tick the Google Calendar permission checkbox on Google's screen."
                    : "Google Meet telemed is enabled. Sync your Google account once to auto-generate Google Meet links for your online consultations."}
                </small>
              </div>
            </div>
            <Link href="/app/my-profile?tab=google" className="btn btn-sm btn-primary">
              <i className="ph ph-plugs-connected me-1" />{" "}
              {data.telemed_status.doctor_google_scope_missing ? "Reconnect & Grant Calendar" : "Connect Google Calendar"}
            </Link>
          </div>
        )}

      {/* Performance Header + Date Filter (Matches index.blade.php L17-42) */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <h3 className="mb-0 fw-semibold">{isPharma ? "Insights" : "Performance"}</h3>
        <form
          className="d-flex flex-wrap align-items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            load(dateFrom, dateTo, statusPeriod, revenuePeriod);
          }}
        >
          <input
            type="date"
            aria-label="From Date"
            className="form-control form-control-sm"
            style={{ width: 150 }}
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <input
            type="date"
            aria-label="To Date"
            className="form-control form-control-sm"
            style={{ width: 150 }}
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-sm btn-primary"
            title="Reset Date Filter"
            onClick={() => {
              setDateFrom("");
              setDateTo("");
              load("", "", statusPeriod, revenuePeriod);
            }}
          >
            <i className="ph ph-arrow-counter-clockwise" />
          </button>
          <button
            type="submit"
            className="btn btn-sm btn-secondary px-3"
            disabled={!dateFrom || !dateTo}
          >
            Submit
          </button>
        </form>
      </div>

      {loading && !data ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" />
        </div>
      ) : (
        <>
          {((isAdmin && ((k.pending_clinics || 0) > 0 || (k.pending_vendors || 0) > 0)) ||
            (isVendor && (k.pending_clinics || 0) > 0)) && (
            <div className="alert alert-warning d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4 border-0 shadow-sm">
              <div className="d-flex align-items-center gap-2 small">
                <i className="ph ph-clock-countdown fs-5 flex-shrink-0" />
                {isAdmin ? (
                  <span>
                    <strong>Pending Review:</strong>{" "}
                    {k.pending_vendors || 0} unverified partner{(k.pending_vendors || 0) === 1 ? "" : "s"} &bull;{" "}
                    {k.pending_clinics || 0} pending clinic approval{(k.pending_clinics || 0) === 1 ? "" : "s"}.
                  </span>
                ) : (
                  <span>
                    You have <strong>{k.pending_clinics || 0}</strong> clinic{(k.pending_clinics || 0) === 1 ? "" : "s"} awaiting Super Admin approval before appearing publicly.
                  </span>
                )}
              </div>
              {isAdmin && (
                <div className="d-flex gap-2">
                  {(k.pending_vendors || 0) > 0 && (
                    <Link href="/app/multivendors" className="btn btn-sm btn-warning fw-semibold">
                      Review Partners
                    </Link>
                  )}
                  {(k.pending_clinics || 0) > 0 && (
                    <Link href="/app/clinics" className="btn btn-sm btn-outline-dark fw-semibold">
                      Review Clinics
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Row 1: KPI Cards (col-lg-8) + Distribution/Age Chart (col-lg-4) */}
          <div className="row g-4 mb-4">
            <div className={isDoctor || isReceptionist ? "col-12" : "col-lg-8"}>
              <div className={`row g-3 g-md-4 ${isDoctor ? "row-cols-1 row-cols-sm-2 row-cols-xl-4" : isReceptionist ? "row-cols-1 row-cols-md-3" : ""}`}>
                {kpiCards.map((card) => (
                  <div
                    key={card.title}
                    className={isDoctor || isReceptionist ? "col" : "col-sm-6 col-lg-4"}
                  >
                    <div className="card dashboard-card border-0 shadow-sm position-relative h-100 mb-0">
                      {card.href && <Link href={card.href} className="stretched-link" aria-label={card.title} />}
                      <div className="card-body p-4">
                        <div className="d-flex justify-content-between align-items-start gap-2">
                          <div className="min-w-0">
                            <h6 className="text-muted text-uppercase font-size-12 fw-semibold mb-2">
                              {card.title}
                            </h6>
                            <h2 className="mb-0 fw-bold fs-4 text-truncate">{card.value}</h2>
                          </div>
                          <div className={`card-icon ${card.bgCls || "bg-primary-subtle"} p-3 rounded-3 flex-shrink-0`}>
                            <img
                              src={card.img}
                              alt={card.title}
                              width={40}
                              height={40}
                              className="object-fit-contain"
                              style={{ width: 40, height: 40, objectFit: "contain" }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {!isDoctor && !isReceptionist && (
              <div className="col-lg-4">
                <div className="card border-0 shadow-sm h-100">
                  <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                    <h5 className="card-title mb-0 fw-semibold">
                      {isVendor
                        ? "Visited Patients"
                        : isPharma
                        ? "Inventory & Rx Overview"
                        : "Appointment Status Distribution"}
                    </h5>
                    {!isVendor && !isPharma && (
                      <select
                        aria-label="Status period"
                        className="form-select form-select-sm w-auto"
                        value={statusPeriod}
                        onChange={(e) => setStatusPeriod(e.target.value as "year" | "month" | "week")}
                      >
                        <option value="year">Year</option>
                        <option value="month">Month</option>
                        <option value="week">Week</option>
                      </select>
                    )}
                  </div>
                  <div className="card-body d-flex align-items-center justify-content-center">
                    {isVendor ? (
                      <div className="d-flex align-items-end justify-content-around w-100 py-3">
                        {[
                          { label: "0-25 age", val: data?.charts.age_groups?.child ?? 0, img: "/img/dashboard/girl-and-boy-age-0-20.png" },
                          { label: "26-50 age", val: data?.charts.age_groups?.adult ?? 0, img: "/img/dashboard/girl-and-boy-age-20-40.png" },
                          { label: "50+ age", val: data?.charts.age_groups?.old ?? 0, img: "/img/dashboard/girl-and-boy-age-40-80.png" },
                        ].map((g) => (
                          <div key={g.label} className="text-center px-2 flex-grow-1">
                            <img src={g.img} alt={g.label} className="img-fluid" style={{ maxHeight: 110, objectFit: "contain" }} />
                            <h6 className="mb-0 mt-2 fw-normal small">{g.label}</h6>
                            <div className="mt-3 pt-2 border-top">
                              <h5 className="mb-0 fw-bold">{g.val}</h5>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div ref={statusChartRef} className="w-100" />
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Row 2: Calendar (Doctor/Receptionist) or Revenue Chart (Admin/Vendor/Pharma) + Upcoming Appointments / Latest Prescriptions */}
          <div className="row g-4 mb-4">
            <div className="col-xxl-8 col-lg-7">
              {isDoctor || isReceptionist ? (
                <DashboardAppointmentCalendar
                  events={data?.calendar_events || []}
                  title={isDoctor ? "My Appointment Schedule Calendar" : "Clinic Appointment Schedule Calendar"}
                />
              ) : (
                <div className="card border-0 shadow-sm h-100">
                  <div className="card-header bg-transparent border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2 py-3">
                    <h5 className="card-title mb-0 fw-semibold">
                      {isPharma ? "Pharmacy Revenue & Prescriptions" : "Total Revenue"}
                    </h5>
                    <select
                      aria-label="Revenue period"
                      className="form-select form-select-sm w-auto"
                      value={revenuePeriod}
                      onChange={(e) => setRevenuePeriod(e.target.value as "year" | "month" | "week")}
                    >
                      <option value="year">Year</option>
                      <option value="month">Month</option>
                      <option value="week">Week</option>
                    </select>
                  </div>
                  <div className="card-body">
                    <div ref={revChartRef} />
                  </div>
                </div>
              )}
            </div>

            <div className="col-xxl-4 col-lg-5">
              {isPharma ? (
                <div className="card border-0 shadow-sm h-100">
                  <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                    <h5 className="card-title mb-0 fw-semibold">Latest Prescriptions</h5>
                    <Link href="/app/prescription" className="text-secondary small fw-semibold text-decoration-none">
                      View All
                    </Link>
                  </div>
                  <div className="card-body">
                    <ul className="list-unstyled m-0 p-0 d-flex flex-column gap-3">
                      {(data?.latest_prescriptions || []).map((rx) => (
                        <li key={Number(rx.encounter_id)} className="bg-body p-3 rounded-3 border">
                          <div className="d-flex justify-content-between align-items-center gap-2">
                            <div className="min-w-0">
                              <h6 className="mb-1 fw-semibold text-truncate">{String(rx.patient_name)}</h6>
                              <small className="text-muted d-block">
                                Enc #{String(rx.encounter_id)} • {String(rx.doctor_name)} ({Number(rx.item_count || 0)} items)
                              </small>
                            </div>
                            <div className="text-end flex-shrink-0">
                              <div className="fw-bold text-primary">{formatCurrency(Number(rx.total_amount || 0))}</div>
                              <span
                                className={`badge ${
                                  Number(rx.payment_status) === 1 ? "bg-success-subtle text-success" : "bg-warning-subtle text-warning"
                                }`}
                              >
                                {Number(rx.payment_status) === 1 ? "Paid" : "Pending"}
                              </span>
                            </div>
                          </div>
                        </li>
                      ))}
                      {(data?.latest_prescriptions || []).length === 0 && (
                        <li className="text-center py-4 text-muted small">No prescriptions in your pharmacy queue yet.</li>
                      )}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="card border-0 shadow-sm h-100">
                  <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                    <h5 className="card-title mb-0 fw-semibold">Upcoming Appointments</h5>
                    <Link href="/app/appointments" className="text-secondary small fw-semibold text-decoration-none">
                      View All
                    </Link>
                  </div>
                  <div className="card-body">
                    <ul className="list-unstyled m-0 p-0 d-flex flex-column gap-3">
                      {(data?.upcoming_appointments || []).map((a) => (
                        <li key={Number(a.id)} className="bg-body p-3 rounded-3 border">
                          <div className="row align-items-center g-2">
                            <div className="col-4">
                              <p className="mb-0 text-primary fw-semibold small">{String(a.appointment_date)}</p>
                              <span className="mb-0 text-primary font-size-12">{String(a.appointment_time)}</span>
                            </div>
                            <div className="col-7">
                              <div className="border-start ps-3">
                                <h6 className="mb-1 fw-semibold line-count-1">{String(a.patient_name)}</h6>
                                <p className="mb-1 small text-muted line-count-1">
                                  Clinic: {String(a.clinic_name)}
                                </p>
                                <span className="font-size-12 d-block line-count-1">
                                  {String(a.service_name)} By <b>{String(a.doctor_name)}</b>
                                </span>
                              </div>
                            </div>
                            <div className="col-1 text-end px-0">
                              <Link
                                href={`/app/appointments/clinicAppointmentDetail/${a.id}`}
                                className="text-body"
                                title="View Appointment"
                              >
                                <i className="ph ph-caret-right" />
                              </Link>
                            </div>
                          </div>
                        </li>
                      ))}
                      {(data?.upcoming_appointments || []).length === 0 && (
                        <li className="text-center py-4 text-muted small">No upcoming appointments available.</li>
                      )}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Row 2B (Doctor only): Revenue & Bookings Trend below Calendar */}
          {isDoctor && (
            <div className="row g-4 mb-4">
              <div className="col-12">
                <div className="card border-0 shadow-sm">
                  <div className="card-header bg-transparent border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2 py-3">
                    <h5 className="card-title mb-0 fw-semibold">My Revenue &amp; Consultation Trend</h5>
                    <select
                      aria-label="Revenue period"
                      className="form-select form-select-sm w-auto"
                      value={revenuePeriod}
                      onChange={(e) => setRevenuePeriod(e.target.value as "year" | "month" | "week")}
                    >
                      <option value="year">Year</option>
                      <option value="month">Month</option>
                      <option value="week">Week</option>
                    </select>
                  </div>
                  <div className="card-body">
                    <div ref={revChartRef} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Row 3: Role-specific Bottom Grid (Admin Vendors & Top Clinics / Vendor Top Clinics / Pharma Suppliers & Alerts + Payment History) */}
          <div className="row g-4">
            {isPharma ? (
              <>
                <div className="col-xxl-5 col-lg-6">
                  <div className="card border-0 shadow-sm h-100">
                    <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                      <h5 className="card-title mb-0 fw-semibold">Top Suppliers</h5>
                      <Link href="/app/suppliers" className="text-secondary small fw-semibold text-decoration-none">
                        View All
                      </Link>
                    </div>
                    <div className="table-responsive">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <SortableTh label="Supplier" sortKey="name" sortBy={suppliersSort.sortBy} sortDir={suppliersSort.sortDir} onSort={suppliersSort.handleSort} />
                            <SortableTh label="Email" sortKey="email" sortBy={suppliersSort.sortBy} sortDir={suppliersSort.sortDir} onSort={suppliersSort.handleSort} />
                            <SortableTh label="Phone" sortKey="contact_number" sortBy={suppliersSort.sortBy} sortDir={suppliersSort.sortDir} onSort={suppliersSort.handleSort} />
                            <SortableTh label="Status" sortKey="status" sortBy={suppliersSort.sortBy} sortDir={suppliersSort.sortDir} onSort={suppliersSort.handleSort} />
                          </tr>
                        </thead>
                        <tbody>
                          {suppliersSort.sortedRows.map((s) => (
                            <tr key={Number(s.id)}>
                              <td className="fw-semibold">{String(s.name)}</td>
                              <td className="small text-muted">{String(s.email || "-")}</td>
                              <td className="small">{String(s.contact_number || "-")}</td>
                              <td>
                                <span className={`badge ${Number(s.status) === 1 ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary"}`}>
                                  {Number(s.status) === 1 ? "Active" : "Inactive"}
                                </span>
                              </td>
                            </tr>
                          ))}
                          {suppliersSort.sortedRows.length === 0 && (
                            <tr>
                              <td colSpan={4} className="text-center py-4 text-muted small">
                                No suppliers added yet.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
                <div className="col-xxl-7 col-lg-6">
                  <div className="card border-0 shadow-sm h-100">
                    <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                      <h5 className="card-title mb-0 fw-semibold">Low Stock &amp; Expiry Alerts</h5>
                      <Link href="/app/medicine" className="text-secondary small fw-semibold text-decoration-none">
                        Manage Inventory
                      </Link>
                    </div>
                    <div className="table-responsive">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <SortableTh label="Medicine" sortKey="name" sortBy={lowStockSort.sortBy} sortDir={lowStockSort.sortDir} onSort={lowStockSort.handleSort} />
                            <SortableTh label="In Stock" sortKey="quntity" sortBy={lowStockSort.sortBy} sortDir={lowStockSort.sortDir} onSort={lowStockSort.handleSort} />
                            <SortableTh label="Reorder Level" sortKey="re_order_level" sortBy={lowStockSort.sortBy} sortDir={lowStockSort.sortDir} onSort={lowStockSort.handleSort} />
                            <SortableTh label="Expiry Date" sortKey="expiry_date" sortBy={lowStockSort.sortBy} sortDir={lowStockSort.sortDir} onSort={lowStockSort.handleSort} />
                          </tr>
                        </thead>
                        <tbody>
                          {lowStockSort.sortedRows.map((m) => (
                            <tr key={Number(m.id)}>
                              <td className="fw-semibold">{String(m.name)}</td>
                              <td><span className="badge bg-warning-subtle text-warning">{Number(m.quntity || 0)}</span></td>
                              <td className="small text-muted">{Number(m.re_order_level || 0)}</td>
                              <td className="small">{String(m.expiry_date || "-")}</td>
                            </tr>
                          ))}
                          {lowStockSort.sortedRows.length === 0 && (
                            <tr>
                              <td colSpan={4} className="text-center py-4 text-muted small">
                                All stocked medicines are healthy.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
            {isAdmin && flags.multiVendor && (
              <div className="col-xxl-4 col-lg-5">
                <div className="card border-0 shadow-sm h-100">
                  <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                    <h5 className="card-title mb-0 fw-semibold">Register Clinic Admins</h5>
                    <Link href="/app/multivendors" className="text-secondary small fw-semibold text-decoration-none">
                      View All
                    </Link>
                  </div>
                  <div className="card-body">
                    <ul className="list-unstyled m-0 p-0 d-flex flex-column gap-3">
                      {(data?.recent_vendors || []).map((v) => (
                        <li
                          key={Number(v.id)}
                          className="bg-body d-flex align-items-center justify-content-between p-3 rounded-3 border gap-2"
                        >
                          <div className="d-flex align-items-center gap-3 min-w-0">
                            <img
                              src={String(v.profile_image || "/img/avatar/avatar.webp")}
                              width={46}
                              height={46}
                              className="rounded-circle object-fit-cover flex-shrink-0"
                              alt={String(v.full_name)}
                            />
                            <div className="min-w-0">
                              <h6 className="mb-0 fw-semibold text-truncate">{String(v.full_name)}</h6>
                              <small className="text-muted text-truncate d-block" style={{ fontSize: 12 }}>
                                {String(v.email || "")}
                              </small>
                            </div>
                          </div>
                          {v.verified ? (
                            <span className="badge flex-shrink-0 p-2 bg-success-subtle text-success">
                              Verified
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={verifyingVendorId === Number(v.id)}
                              onClick={() => handleVerifyVendor(Number(v.id))}
                              className="btn btn-sm btn-warning fw-semibold flex-shrink-0 px-2 py-1"
                              title="Verify clinic admin and activate pending clinics"
                            >
                              {verifyingVendorId === Number(v.id) ? "Verifying..." : "Verify"}
                            </button>
                          )}
                        </li>
                      ))}
                      {(data?.recent_vendors || []).length === 0 && (
                        <li className="text-center py-4 text-muted small">No clinic admins registered yet.</li>
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {(isVendor || (isAdmin && !flags.multiVendor)) && (
              <div className="col-xxl-4 col-lg-5">
                <div className="card border-0 shadow-sm h-100">
                  <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                    <h5 className="card-title mb-0 fw-semibold">Top Clinics</h5>
                    <Link href="/app/clinics" className="text-secondary small fw-semibold text-decoration-none">
                      View All
                    </Link>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th>Image</th>
                          <SortableTh label="Clinic Name" sortKey="clinic_name" sortBy={topClinicsSort.sortBy} sortDir={topClinicsSort.sortDir} onSort={topClinicsSort.handleSort} />
                          <SortableTh label="Appointments" sortKey="appointment_count" sortBy={topClinicsSort.sortBy} sortDir={topClinicsSort.sortDir} onSort={topClinicsSort.handleSort} />
                          <SortableTh label="Amount" sortKey="total_amount" sortBy={topClinicsSort.sortBy} sortDir={topClinicsSort.sortDir} onSort={topClinicsSort.handleSort} />
                        </tr>
                      </thead>
                      <tbody>
                        {topClinicsSort.sortedRows.map((tc) => (
                          <tr key={Number(tc.clinic_id)}>
                            <td>
                              <img
                                src={String(tc.clinic_image || "/img/frontend/clinic-img.jpeg")}
                                width={36}
                                height={36}
                                className="rounded object-fit-cover"
                                alt={String(tc.clinic_name || "Clinic")}
                              />
                            </td>
                            <td className="small fw-semibold">{String(tc.clinic_name)}</td>
                            <td className="small">{Number(tc.appointment_count || 0)}</td>
                            <td className="fw-semibold">{formatCurrency(Number(tc.total_amount || 0))}</td>
                          </tr>
                        ))}
                        {topClinicsSort.sortedRows.length === 0 && (
                          <tr>
                            <td colSpan={4} className="text-center py-4 text-muted small">
                              No assigned clinics available yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            <div className={(isAdmin && flags.multiVendor) || isVendor || (isAdmin && !flags.multiVendor) ? "col-xxl-8 col-lg-7" : "col-12"}>
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                  <h5 className="card-title mb-0 fw-semibold">Payment History</h5>
                  <Link href="/app/appointments" className="text-secondary small fw-semibold text-decoration-none">
                    View All
                  </Link>
                </div>
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <SortableTh label="Patient" sortKey="patient_name" sortBy={paymentHistorySort.sortBy} sortDir={paymentHistorySort.sortDir} onSort={paymentHistorySort.handleSort} />
                        <SortableTh label="Date & Time" sortKey="appointment_date" sortBy={paymentHistorySort.sortBy} sortDir={paymentHistorySort.sortDir} onSort={paymentHistorySort.handleSort} />
                        <SortableTh label="Clinic" sortKey="clinic_name" sortBy={paymentHistorySort.sortBy} sortDir={paymentHistorySort.sortDir} onSort={paymentHistorySort.handleSort} />
                        <SortableTh label="Service" sortKey="service_name" sortBy={paymentHistorySort.sortBy} sortDir={paymentHistorySort.sortDir} onSort={paymentHistorySort.handleSort} />
                        <SortableTh label="Price" sortKey="total_amount" sortBy={paymentHistorySort.sortBy} sortDir={paymentHistorySort.sortDir} onSort={paymentHistorySort.handleSort} />
                        <SortableTh label="Payment Method" sortKey="payment_method" sortBy={paymentHistorySort.sortBy} sortDir={paymentHistorySort.sortDir} onSort={paymentHistorySort.handleSort} />
                        <SortableTh label="Payment Status" sortKey="payment_status" sortBy={paymentHistorySort.sortBy} sortDir={paymentHistorySort.sortDir} onSort={paymentHistorySort.handleSort} />
                      </tr>
                    </thead>
                    <tbody>
                      {paymentHistorySort.sortedRows.map((p) => (
                        <tr key={Number(p.id)}>
                          <td className="fw-semibold">{String(p.patient_name)}</td>
                          <td className="small">
                            {String(p.appointment_date)} {String(p.appointment_time)}
                          </td>
                          <td className="small">{String(p.clinic_name)}</td>
                          <td className="small">{String(p.service_name)}</td>
                          <td className="fw-semibold">{formatCurrency(Number(p.total_amount || 0))}</td>
                          <td className="small">{formatPaymentMethod(String(p.payment_method || "cash"))}</td>
                          <td>
                            <span
                              className={`badge ${
                                Number(p.payment_status) === 1
                                  ? "bg-success-subtle text-success"
                                  : Number(p.advance_payment_status) === 1
                                  ? "bg-info-subtle text-info"
                                  : "bg-warning-subtle text-warning"
                              }`}
                            >
                              {Number(p.payment_status) === 1
                                ? "Paid"
                                : Number(p.advance_payment_status) === 1
                                ? "Advance Paid"
                                : "Pending"}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {paymentHistorySort.sortedRows.length === 0 && (
                        <tr>
                          <td colSpan={7} className="text-center py-4 text-muted">
                            Payment history is not available.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {isAdmin && flags.multiVendor && (data?.top_clinics || []).length > 0 && (
              <>
                <div className="col-xxl-4 col-lg-5">
                  <div className="card border-0 shadow-sm h-100">
                    <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                      <h5 className="card-title mb-0 fw-semibold">Visited Patients</h5>
                      <Link href="/app/customers" className="text-secondary small fw-semibold text-decoration-none">
                        View All
                      </Link>
                    </div>
                    <div className="card-body d-flex align-items-end justify-content-around py-3">
                      {[
                        { label: "0-25 age", val: data?.charts.age_groups?.child ?? 0, img: "/img/dashboard/girl-and-boy-age-0-20.png" },
                        { label: "26-50 age", val: data?.charts.age_groups?.adult ?? 0, img: "/img/dashboard/girl-and-boy-age-20-40.png" },
                        { label: "50+ age", val: data?.charts.age_groups?.old ?? 0, img: "/img/dashboard/girl-and-boy-age-40-80.png" },
                      ].map((g) => (
                        <div key={g.label} className="text-center px-2 flex-grow-1">
                          <img src={g.img} alt={g.label} className="img-fluid" style={{ maxHeight: 100, objectFit: "contain" }} />
                          <h6 className="mb-0 mt-2 fw-normal small">{g.label}</h6>
                          <div className="mt-2 pt-2 border-top">
                            <h5 className="mb-0 fw-bold">{g.val}</h5>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="col-xxl-8 col-lg-7">
                  <div className="card border-0 shadow-sm h-100">
                    <div className="card-header bg-transparent border-bottom d-flex justify-content-between align-items-center py-3">
                      <h5 className="card-title mb-0 fw-semibold">Top Clinics Performance</h5>
                      <Link href="/app/clinics" className="text-secondary small fw-semibold text-decoration-none">
                        View All
                      </Link>
                    </div>
                    <div className="table-responsive">
                      <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Image</th>
                            <SortableTh label="Clinic Name" sortKey="clinic_name" sortBy={topClinicsSort.sortBy} sortDir={topClinicsSort.sortDir} onSort={topClinicsSort.handleSort} />
                            <SortableTh label="Appointments" sortKey="appointment_count" sortBy={topClinicsSort.sortBy} sortDir={topClinicsSort.sortDir} onSort={topClinicsSort.handleSort} />
                            <SortableTh label="Revenue" sortKey="total_amount" sortBy={topClinicsSort.sortBy} sortDir={topClinicsSort.sortDir} onSort={topClinicsSort.handleSort} />
                          </tr>
                        </thead>
                        <tbody>
                          {topClinicsSort.sortedRows.map((tc) => (
                            <tr key={Number(tc.clinic_id)}>
                              <td>
                                <img
                                  src={String(tc.clinic_image || "/img/frontend/clinic-img.jpeg")}
                                  width={36}
                                  height={36}
                                  className="rounded object-fit-cover"
                                  alt={String(tc.clinic_name || "Clinic")}
                                />
                              </td>
                              <td className="small fw-semibold">{String(tc.clinic_name)}</td>
                              <td className="small">{Number(tc.appointment_count || 0)}</td>
                              <td className="fw-semibold">{formatCurrency(Number(tc.total_amount || 0))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </>
            )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

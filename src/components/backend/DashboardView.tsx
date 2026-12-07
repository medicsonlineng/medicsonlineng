"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useApp } from "@/components/providers/AppProvider";

interface DashboardPayload {
  role: string;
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
  recent_vendors: Array<Record<string, unknown>>;
}

export function DashboardView({
  roleOverride,
  heading,
}: {
  roleOverride?: string;
  heading?: string;
}) {
  const { user, theme, formatCurrency } = useApp();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);

  const revChartRef = useRef<HTMLDivElement>(null);
  const statusChartRef = useRef<HTMLDivElement>(null);

  const load = async (from = dateFrom, to = dateTo) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (roleOverride) qs.set("role", roleOverride);
      if (from && to) {
        qs.set("from", from);
        qs.set("to", to);
      }
      const res = await fetch(`/api/backend/dashboard?${qs.toString()}`);
      const json = await res.json();
      if (json.status) setData(json);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleOverride]);

  // Mount ApexCharts cleanly on client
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
            chart: { type: "area", height: 290, toolbar: { show: false }, foreColor: chartTextColor, background: "transparent" },
            theme: { mode: isDark ? "dark" : "light" },
            colors: ["#5670CC", "#F67E7D"],
            dataLabels: { enabled: false },
            stroke: { curve: "smooth", width: 2.5 },
            grid: { borderColor: chartGridColor },
            series: [
              { name: "Revenue", data: data.charts.revenue_values || [] },
              { name: "Appointments", data: data.charts.booking_counts || [] },
            ],
            xaxis: { categories: data.charts.revenue_months || [] },
            fill: { type: "gradient", gradient: { opacityFrom: 0.35, opacityTo: 0.05 } },
          });
          chart.render();
          revChart = chart;
        }

        if (statusChartRef.current) {
          statusChartRef.current.innerHTML = "";
          const st = data.charts.appointment_status || {};
          const chart = new ApexCharts(statusChartRef.current, {
            chart: { type: "donut", height: 290, foreColor: chartTextColor, background: "transparent" },
            theme: { mode: isDark ? "dark" : "light" },
            labels: ["Pending", "Confirmed", "Check In", "Checkout", "Cancelled"],
            colors: ["#e5a900", "#6E6EEF", "#D68AF1", "#3ABA61", "#9CA3AF"],
            series: [st.pending || 0, st.confirmed || 0, st.check_in || 0, st.checkout || 0, st.cancelled || 0],
            legend: { position: "bottom", labels: { colors: chartTextColor } },
          });
          chart.render();
          statusChart = chart;
        }
      })
      .catch((err) => console.error("[DashboardView ApexCharts]", err));

    return () => {
      cancelled = true;
      try { revChart?.destroy(); } catch {}
      try { statusChart?.destroy(); } catch {}
    };
  }, [data, theme]);

  const role = roleOverride || data?.role || "admin";
  const k = data?.kpis || {};

  const kpiCards =
    role === "pharma"
      ? [
          { title: "Total Medicines", value: k.total_medicines ?? 0, icon: "ph-pill", color: "primary" },
          { title: "Low Stock", value: k.low_stock_medicines ?? 0, icon: "ph-warning", color: "warning" },
          { title: "Expired Medicines", value: k.expired_medicines ?? 0, icon: "ph-clock-countdown", color: "danger" },
          { title: "Prescriptions", value: k.total_prescriptions ?? 0, icon: "ph-notepad", color: "info" },
          { title: "Total Suppliers", value: k.total_suppliers ?? 0, icon: "ph-handshake", color: "secondary" },
          { title: "Pharma Earnings", value: formatCurrency(k.pharma_earning ?? 0), icon: "ph-money", color: "success" },
        ]
      : [
          { title: "Total Appointments", value: k.total_appointments ?? 0, icon: "ph-calendar-check", color: "primary" },
          { title: "Total Revenue", value: formatCurrency(k.total_revenue ?? 0), icon: "ph-money", color: "success" },
          { title: "Total Patients", value: k.total_users ?? 0, icon: "ph-users", color: "info" },
          { title: "Total Doctors", value: k.total_doctors ?? 0, icon: "ph-stethoscope", color: "secondary" },
          { title: "Total Clinics", value: k.total_clinics ?? 0, icon: "ph-hospital", color: "warning" },
          { title: "Total Services", value: k.total_services ?? 0, icon: "ph-first-aid-kit", color: "primary" },
          { title: "Admin Earning", value: formatCurrency(k.admin_earning ?? 0), icon: "ph-chart-line-up", color: "success" },
          { title: "Doctor Earning", value: formatCurrency(k.doctor_earning ?? 0), icon: "ph-hand-coins", color: "info" },
        ];

  return (
    <div>
      {/* Welcome & Date-Range Header */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div>
          <h4 className="fw-bold mb-1">
            {heading || `Welcome back, ${user?.full_name || "Admin"}!`}
          </h4>
          <p className="text-muted small mb-0">
            Real-time operational overview for your {role.replace("_", " ")} portal.
          </p>
        </div>
        <div className="d-flex flex-wrap align-items-center gap-2">
          <input
            type="date"
            className="form-control form-control-sm"
            style={{ width: 150 }}
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <input
            type="date"
            className="form-control form-control-sm"
            style={{ width: 150 }}
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
          <button type="button" className="btn btn-sm btn-primary" onClick={() => load()}>
            Apply
          </button>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              className="btn btn-sm btn-light"
              onClick={() => {
                setDateFrom("");
                setDateTo("");
                load("", "");
              }}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="text-center py-5"><div className="spinner-border text-primary" /></div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3 mb-4">
            {kpiCards.map((card) => (
              <div key={card.title} className="col">
                <div className="card border-0 shadow-sm h-100">
                  <div className="card-body d-flex align-items-center justify-content-between">
                    <div>
                      <span className="text-muted small d-block mb-1">{card.title}</span>
                      <h4 className="fw-bold mb-0">{card.value}</h4>
                    </div>
                    <div className={`bg-${card.color}-subtle text-${card.color} rounded-circle p-3`}>
                      <i className={`ph ${card.icon} fs-4`} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Charts Row */}
          <div className="row g-4 mb-4">
            <div className="col-lg-8">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header bg-transparent border-bottom py-3">
                  <h6 className="fw-semibold mb-0">Total Revenue &amp; Bookings Trend</h6>
                </div>
                <div className="card-body">
                  <div ref={revChartRef} />
                </div>
              </div>
            </div>
            <div className="col-lg-4">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header bg-transparent border-bottom py-3">
                  <h6 className="fw-semibold mb-0">Appointment Status Distribution</h6>
                </div>
                <div className="card-body">
                  <div ref={statusChartRef} />
                </div>
              </div>
            </div>
          </div>

          {/* Tables Row */}
          <div className="row g-4">
            <div className="col-lg-6">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header bg-transparent border-bottom py-3 d-flex justify-content-between align-items-center">
                  <h6 className="fw-semibold mb-0">Upcoming Appointments</h6>
                  <Link href="/app/appointments" className="small text-primary">View All</Link>
                </div>
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead className="table-light">
                      <tr><th>ID</th><th>Patient</th><th>Doctor</th><th>Date</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {(data?.upcoming_appointments || []).map((a) => (
                        <tr key={Number(a.id)}>
                          <td><Link href={`/app/appointments/clinicAppointmentDetail/${a.id}`}>#{String(a.id)}</Link></td>
                          <td>{String(a.patient_name)}</td>
                          <td>{String(a.doctor_name)}</td>
                          <td className="small">{String(a.appointment_date)} {String(a.appointment_time)}</td>
                          <td><span className="badge bg-primary-subtle text-primary text-capitalize">{String(a.status)}</span></td>
                        </tr>
                      ))}
                      {(data?.upcoming_appointments || []).length === 0 && (
                        <tr><td colSpan={5} className="text-center py-3 text-muted">No upcoming appointments.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="col-lg-6">
              <div className="card border-0 shadow-sm h-100">
                <div className="card-header bg-transparent border-bottom py-3 d-flex justify-content-between align-items-center">
                  <h6 className="fw-semibold mb-0">Recent Payment History</h6>
                  <Link href="/app/billing-record" className="small text-primary">Billing Records</Link>
                </div>
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead className="table-light">
                      <tr><th>ID</th><th>Patient</th><th>Service</th><th>Amount</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {(data?.payment_history || []).map((p) => (
                        <tr key={Number(p.id)}>
                          <td>#{String(p.id)}</td>
                          <td>{String(p.patient_name)}</td>
                          <td className="small">{String(p.service_name)}</td>
                          <td className="fw-semibold">{formatCurrency(Number(p.total_amount || 0))}</td>
                          <td>
                            <span className={`badge ${Number(p.payment_status) === 1 ? "bg-success" : "bg-warning text-dark"}`}>
                              {Number(p.payment_status) === 1 ? "Paid" : "Pending"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

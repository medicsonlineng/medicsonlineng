"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ApexChart from "@/components/shared/ApexChart";
import { getBookingStatusInfo } from "@/lib/constants";

function EasyPieRing({
  percent,
  color,
}: {
  percent: number;
  color: string;
}) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const offset = c - (clamped / 100) * c;
  return (
    <div style={{ width: "80px", height: "80px", position: "relative", flexShrink: 0 }}>
      <svg width="80" height="80" viewBox="0 0 80 80">
        <circle cx="40" cy="40" r={r} fill="none" stroke={`${color}35`} strokeWidth="5" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 40 40)"
        />
      </svg>
      <span
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 700,
          fontSize: "14px",
          color,
        }}
      >
        {clamped}%
      </span>
    </div>
  );
}

interface AdminDashData {
  currency?: { code?: string; symbol?: string };
  kpis: {
    users: { total: number; active: number; unverified: number; banned: number };
    hospitals?: { total: number; active: number; kycPending: number };
    doctors: { total: number; active: number; inactive: number };
    bookings: { total: number; confirmed: number; pending: number };
    homeServices?: { total: number; completed: number; pending: number; money: number };
    hospitalEarnings?: {
      onlineWalletTotal: number;
      offlineWalletTotal: number;
      onlineBookingsTotal: number;
      cashBookingsTotal: number;
      homeServiceTotal: number;
      withdrawalsApproved: number;
      withdrawalsPending: number;
      withdrawalFeeProfit: number;
    };
    blogCategories: { total: number; active: number; inactive: number };
    blogs: { total: number; active: number; inactive: number };
    tickets: { total: number; active: number; pending: number };
    money: { total: number; thisMonth: number; lastMonth: number };
    profit: {
      total: number;
      thisMonth: number;
      lastMonth: number;
      bookingProfitTotal?: number;
      withdrawalFeeProfit?: number;
    };
  };
  charts: {
    pendingMonthly: number[];
    completeMonthly: number[];
    monthDays?: string[];
    dailyCompleteData?: number[];
    dailyPendingData?: number[];
    userAnalytics: number[];
  };
  latestBookings: Array<{
    _id: string;
    trx_id: string;
    payable_price: number;
    payment_method: string;
    status: number;
    doctor_id?: { name?: string };
    hospital_id?: { hospital_name?: string };
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashData | null>(null);
  const [chartMode, setChartMode] = useState<"monthly" | "daily">("monthly");

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then((r) => r.json())
      .then((j) => j?.data && setData(j.data));
  }, []);

  const k = data?.kpis;
  const he = k?.hospitalEarnings;
  const sym = data?.currency?.symbol || "₦";
  const pct = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);

  const ringCards = [
    {
      title: "Total Users",
      value: k?.users.total ?? 0,
      b1: `Active ${k?.users.active ?? 0}`,
      b2: `Unverified ${k?.users.unverified ?? 0}`,
      pct: pct(k?.users.active ?? 0, k?.users.total ?? 0),
      color: "#f05050",
    },
    {
      title: "Total Hospitals",
      value: k?.hospitals?.total ?? 0,
      b1: `Active ${k?.hospitals?.active ?? 0}`,
      b2: `KYC Pending ${k?.hospitals?.kycPending ?? 0}`,
      pct: pct(k?.hospitals?.active ?? 0, k?.hospitals?.total ?? 0),
      color: "#28c76f",
    },
    {
      title: "Total Doctors",
      value: k?.doctors.total ?? 0,
      b1: `Active ${k?.doctors.active ?? 0}`,
      b2: `Inactive ${k?.doctors.inactive ?? 0}`,
      pct: pct(k?.doctors.active ?? 0, k?.doctors.total ?? 0),
      color: "#10c469",
    },
    {
      title: "Total Bookings",
      value: k?.bookings.total ?? 0,
      b1: `Confirmed ${k?.bookings.confirmed ?? 0}`,
      b2: `Pending ${k?.bookings.pending ?? 0}`,
      pct: pct(k?.bookings.confirmed ?? 0, k?.bookings.total ?? 0),
      color: "#ffbd4a",
    },
    {
      title: "Home Service Requests",
      value: k?.homeServices?.total ?? 0,
      b1: `Completed ${k?.homeServices?.completed ?? 0}`,
      b2: `Pending ${k?.homeServices?.pending ?? 0}`,
      pct: pct(k?.homeServices?.completed ?? 0, k?.homeServices?.total ?? 0),
      color: "#00cfe8",
    },
    {
      title: "Total Support Ticket",
      value: k?.tickets.total ?? 0,
      b1: `Active ${k?.tickets.active ?? 0}`,
      b2: `Pending ${k?.tickets.pending ?? 0}`,
      pct: pct(k?.tickets.active ?? 0, k?.tickets.total ?? 0),
      color: "#7367f0",
    },
    {
      title: "Total Blog Category",
      value: k?.blogCategories.total ?? 0,
      b1: `Active ${k?.blogCategories.active ?? 0}`,
      b2: `Inactive ${k?.blogCategories.inactive ?? 0}`,
      pct: pct(k?.blogCategories.active ?? 0, k?.blogCategories.total ?? 0),
      color: "#1e9ff2",
    },
    {
      title: "Total Blogs",
      value: k?.blogs.total ?? 0,
      b1: `Active ${k?.blogs.active ?? 0}`,
      b2: `Inactive ${k?.blogs.inactive ?? 0}`,
      pct: pct(k?.blogs.active ?? 0, k?.blogs.total ?? 0),
      color: "#5a5278",
    },
  ];

  const monthCategories = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dailyCategories = (data?.charts.monthDays || []).map((d) => d.slice(5));

  return (
    <>
      {/* KPI Metric Cards */}
      <div className="dashboard-area">
        <div className="dashboard-item-area">
          <div className="row mb-15-none">
            {ringCards.map((c) => (
              <div key={c.title} className="col-xxxl-4 col-xxl-3 col-xl-3 col-lg-6 col-md-6 col-sm-12 mb-15">
                <div className="dashbord-item h-100">
                  <div className="dashboard-content h-100">
                    <div className="left">
                      <h6 className="title">{c.title}</h6>
                      <div className="user-info">
                        <h2 className="user-count">{c.value}</h2>
                      </div>
                      <div className="user-badge">
                        <span className="badge badge--success">{c.b1}</span>
                        <span className="badge badge--warning">{c.b2}</span>
                      </div>
                    </div>
                    <div className="right">
                      <EasyPieRing percent={c.pct} color={c.color} />
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="col-xxxl-4 col-xxl-3 col-xl-3 col-lg-6 col-md-6 col-sm-12 mb-15">
              <div className="dashbord-item h-100">
                <div className="dashboard-content h-100">
                  <div className="left">
                    <h6 className="title">Total Booking Money</h6>
                    <div className="user-info">
                      <h2 className="user-count">{sym}{(k?.money.total ?? 0).toFixed(2)}</h2>
                    </div>
                    <div className="user-badge">
                      <span className="badge badge--info">This Month {sym}{(k?.money.thisMonth ?? 0).toFixed(2)}</span>
                      <span className="badge badge--warning">Last Month {sym}{(k?.money.lastMonth ?? 0).toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-xxxl-4 col-xxl-3 col-xl-3 col-lg-6 col-md-6 col-sm-12 mb-15">
              <div className="dashbord-item h-100">
                <div className="dashboard-content h-100">
                  <div className="left">
                    <h6 className="title">Platform Profit</h6>
                    <div className="user-info">
                      <h2 className="user-count">{sym}{(k?.profit.total ?? 0).toFixed(2)}</h2>
                    </div>
                    <div className="user-badge">
                      <span className="badge badge--info">This Month {sym}{(k?.profit.thisMonth ?? 0).toFixed(2)}</span>
                      <span className="badge badge--warning">Last Month {sym}{(k?.profit.lastMonth ?? 0).toFixed(2)}</span>
                    </div>
                    <div className="user-badge mt-1">
                      <span className="badge badge--primary">Bookings {sym}{(k?.profit.bookingProfitTotal ?? 0).toFixed(2)}</span>
                      <span className="badge badge--success">Withdraw Fees {sym}{(he?.withdrawalFeeProfit ?? 0).toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-xxxl-4 col-xxl-3 col-xl-3 col-lg-6 col-md-6 col-sm-12 mb-15">
              <div className="dashbord-item h-100">
                <div className="dashboard-content h-100">
                  <div className="left">
                    <h6 className="title">Hospital Wallets &amp; Payouts</h6>
                    <div className="user-info">
                      <h2 className="user-count">{sym}{((he?.onlineWalletTotal ?? 0) + (he?.offlineWalletTotal ?? 0)).toFixed(2)}</h2>
                    </div>
                    <div className="user-badge">
                      <span className="badge badge--primary">Online {sym}{(he?.onlineWalletTotal ?? 0).toFixed(2)}</span>
                      <span className="badge badge--success">Offline {sym}{(he?.offlineWalletTotal ?? 0).toFixed(2)}</span>
                    </div>
                    <div className="mt-2">
                      <Link href="/admin/hospitals?tab=earnings" className="small fw-semibold text-primary">
                        Track Per-Hospital Earnings <i className="las la-arrow-right" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-xxxl-4 col-xxl-3 col-xl-3 col-lg-6 col-md-6 col-sm-12 mb-15">
              <div className="dashbord-item h-100">
                <div className="dashboard-content h-100">
                  <div className="left">
                    <h6 className="title">Withdrawals &amp; Home Service</h6>
                    <div className="user-info">
                      <h2 className="user-count">{sym}{(he?.withdrawalsApproved ?? 0).toFixed(2)}</h2>
                    </div>
                    <div className="user-badge">
                      <span className="badge badge--warning">Pending Payout {sym}{(he?.withdrawalsPending ?? 0).toFixed(2)}</span>
                      <span className="badge badge--info">Home Svc {sym}{(he?.homeServiceTotal ?? 0).toFixed(2)}</span>
                    </div>
                    <div className="mt-2 d-flex gap-3">
                      <Link href="/admin/money-out" className="small fw-semibold text-primary">
                        Money Out
                      </Link>
                      <Link href="/admin/booking-log?type=home-service" className="small fw-semibold text-primary">
                        Home Service Logs
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2 Charts Row */}
      <div className="chart-area mt-15">
        <div className="row mb-15-none">
          <div className="col-xxl-6 col-xl-6 col-lg-6 mb-15">
            <div className="chart-wrapper h-100">
              <div className="chart-area-header d-flex justify-content-between align-items-center">
                <h5 className="title mb-0">Booking Analytics</h5>
                <div className="btn-group">
                  <button
                    type="button"
                    className={`btn btn-sm ${chartMode === "monthly" ? "btn--base text-white" : "btn-outline-secondary"}`}
                    onClick={() => setChartMode("monthly")}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${chartMode === "daily" ? "btn--base text-white" : "btn-outline-secondary"}`}
                    onClick={() => setChartMode("daily")}
                  >
                    This Month Daily
                  </button>
                </div>
              </div>
              <div className="chart-container">
                <ApexChart
                  id={`admin-chart1-${chartMode}`}
                  type="bar"
                  height={350}
                  series={
                    chartMode === "monthly"
                      ? [
                          { name: "Pending", data: data?.charts.pendingMonthly || Array(12).fill(0) },
                          { name: "Completed", data: data?.charts.completeMonthly || Array(12).fill(0) },
                        ]
                      : [
                          { name: "Pending", data: data?.charts.dailyPendingData || [] },
                          { name: "Completed", data: data?.charts.dailyCompleteData || [] },
                        ]
                  }
                  options={{
                    chart: { stacked: true, toolbar: { show: false } },
                    colors: ["#5A5278", "#6F6593"],
                    plotOptions: { bar: { borderRadius: 8, columnWidth: "45%" } },
                    xaxis: {
                      categories: chartMode === "monthly" ? monthCategories : dailyCategories,
                    },
                  }}
                />
              </div>
            </div>
          </div>

          <div className="col-xxl-6 col-xl-6 col-lg-6 mb-15">
            <div className="chart-wrapper h-100 d-flex flex-column justify-content-between">
              <div>
                <div className="chart-area-header">
                  <h5 className="title">User Analytics</h5>
                </div>
                <div className="chart-container d-flex justify-content-center">
                  <ApexChart
                    id="chart4"
                    type="pie"
                    width={350}
                    height={300}
                    series={data?.charts.userAnalytics || [1, 0, 0, 1]}
                    options={{
                      labels: ["Active", "Unverified", "Banned", "All"],
                      colors: ["#5A5278", "#6F6593", "#8075AA", "#A192D9"],
                      legend: { position: "bottom" },
                    }}
                  />
                </div>
              </div>
              <div className="chart-area-footer">
                <div className="chart-btn">
                  <Link href="/admin/users" className="btn--base w-100 text-center d-block">
                    View User
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Latest Bookings Table */}
      <div className="table-area mt-15">
        <div className="table-wrapper">
          <div className="table-header d-flex justify-content-between align-items-center">
            <h5 className="title mb-0">Latest Bookings</h5>
            <Link href="/admin/booking-log" className="btn--base" style={{ padding: "6px 14px", fontSize: "12px" }}>
              View All
            </Link>
          </div>
          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Booking ID</th>
                  <th>Hospital</th>
                  <th>Doctor Name</th>
                  <th>Price</th>
                  <th>P. Method</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {!data || data.latestBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4">No booking records yet.</td>
                  </tr>
                ) : (
                  data.latestBookings.map((b) => {
                    const badge = getBookingStatusInfo(b.status);
                    return (
                      <tr key={b._id}>
                        <td>{b.trx_id}</td>
                        <td>{b.hospital_id?.hospital_name || "N/A"}</td>
                        <td>{b.doctor_id?.name || "N/A"}</td>
                        <td>{sym}{Number(b.payable_price).toFixed(2)}</td>
                        <td className="text-capitalize">{b.payment_method}</td>
                        <td><span className={badge.class}>{badge.value}</span></td>
                        <td>
                          <Link
                            href={`/admin/booking-log?trx=${b.trx_id}`}
                            className="btn btn--base btn--primary btn-sm"
                          >
                            <i className="las la-info-circle" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}

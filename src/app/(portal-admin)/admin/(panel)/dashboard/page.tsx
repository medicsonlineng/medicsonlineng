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
    price?: number;
    payable_price: number;
    payment_method: string;
    status: number;
    doctor_id?: { name?: string };
    hospital_id?: { hospital_name?: string };
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminDashData | null>(null);

  useEffect(() => {
    fetch("/api/admin/dashboard")
      .then((r) => r.json())
      .then((j) => j?.data && setData(j.data));
  }, []);

  const k = data?.kpis;
  const sym = data?.currency?.symbol || "₦";
  const pct = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);

  const ringCards = [
    {
      title: "Total Users",
      value: k?.users.total ?? 0,
      b1: `Active ${k?.users.active ?? 0}`,
      b1Class: "badge badge--success",
      b2: `Unverified ${k?.users.unverified ?? 0}`,
      b2Class: "badge badge--info",
      pct: pct(k?.users.active ?? 0, k?.users.total ?? 0),
      color: "#f05050",
    },
    {
      title: "Total Doctors",
      value: k?.doctors.total ?? 0,
      b1: `Active ${k?.doctors.active ?? 0}`,
      b1Class: "badge badge--info",
      b2: `Inactive ${k?.doctors.inactive ?? 0}`,
      b2Class: "badge badge--warning",
      pct: pct(k?.doctors.active ?? 0, k?.doctors.total ?? 0),
      color: "#10c469",
    },
    {
      title: "Total Bookings",
      value: k?.bookings.total ?? 0,
      b1: `Confirmed ${k?.bookings.confirmed ?? 0}`,
      b1Class: "badge badge--info",
      b2: `Pending ${k?.bookings.pending ?? 0}`,
      b2Class: "badge badge--warning",
      pct: pct((k?.bookings.confirmed ?? 0) + (k?.bookings.pending ?? 0), k?.bookings.total ?? 0),
      color: "#ffbd4a",
    },
    {
      title: "Total Blog Category",
      value: k?.blogCategories.total ?? 0,
      b1: `Active ${k?.blogCategories.active ?? 0}`,
      b1Class: "badge badge--info",
      b2: `Inactive ${k?.blogCategories.inactive ?? 0}`,
      b2Class: "badge badge--warning",
      pct: pct(k?.blogCategories.active ?? 0, k?.blogCategories.total ?? 0),
      color: "#1e9ff2",
    },
    {
      title: "Total Blogs",
      value: k?.blogs.total ?? 0,
      b1: `Active ${k?.blogs.active ?? 0}`,
      b1Class: "badge badge--info",
      b2: `Inactive ${k?.blogs.inactive ?? 0}`,
      b2Class: "badge badge--warning",
      pct: pct(k?.blogs.active ?? 0, k?.blogs.total ?? 0),
      color: "#5a5278",
    },
    {
      title: "Total Support Ticket",
      value: k?.tickets.total ?? 0,
      b1: `Active ${k?.tickets.active ?? 0}`,
      b1Class: "badge badge--info",
      b2: `Pending ${k?.tickets.pending ?? 0}`,
      b2Class: "badge badge--warning",
      pct: pct(k?.tickets.active ?? 0, k?.tickets.total ?? 0),
      color: "#7367f0",
    },
  ];

  const dailyCategories = data?.charts.monthDays || [];

  return (
    <>
      <div className="dashboard-area">
        <div className="dashboard-item-area">
          <div className="row">
            {ringCards.map((c) => (
              <div key={c.title} className="col-xxxl-4 col-xxl-3 col-xl-3 col-lg-6 col-md-6 col-sm-12 mb-15">
                <div className="dashbord-item">
                  <div className="dashboard-content">
                    <div className="left">
                      <h6 className="title">{c.title}</h6>
                      <div className="user-info">
                        <h2 className="user-count">{c.value}</h2>
                      </div>
                      <div className="user-badge">
                        <span className={c.b1Class}>{c.b1}</span>
                        <span className={c.b2Class}>{c.b2}</span>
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
              <div className="dashbord-item">
                <div className="dashboard-content">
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
              <div className="dashbord-item">
                <div className="dashboard-content">
                  <div className="left">
                    <h6 className="title">Total Profit</h6>
                    <div className="user-info">
                      <h2 className="user-count">{sym}{(k?.profit.total ?? 0).toFixed(2)}</h2>
                    </div>
                    <div className="user-badge">
                      <span className="badge badge--info">This Month {sym}{(k?.profit.thisMonth ?? 0).toFixed(2)}</span>
                      <span className="badge badge--warning">Last Month {sym}{(k?.profit.lastMonth ?? 0).toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="chart-area mt-15">
        <div className="row mb-15-none">
          <div className="col-xxl-6 col-xl-6 col-lg-6 mb-15">
            <div className="chart-wrapper">
              <div className="chart-area-header">
                <h5 className="title">Booking Analytics</h5>
              </div>
              <div className="chart-container">
                <ApexChart
                  id="admin-chart1"
                  type="bar"
                  height={350}
                  series={[
                    { name: "Pending", data: data?.charts.dailyPendingData || [] },
                    { name: "Completed", data: data?.charts.dailyCompleteData || [] },
                  ]}
                  options={{
                    chart: { stacked: true, toolbar: { show: false } },
                    colors: ["#5A5278", "#6F6593"],
                    plotOptions: { bar: { horizontal: false, borderRadius: 10 } },
                    xaxis: {
                      categories: dailyCategories,
                    },
                    legend: { position: "bottom", offsetX: 40 },
                    fill: { opacity: 1 },
                  }}
                />
              </div>
            </div>
          </div>

          <div className="col-xxxl-6 col-xxl-3 col-xl-6 col-lg-6 mb-15">
            <div className="chart-wrapper">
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

      <div className="table-area mt-15">
        <div className="table-wrapper">
          <div className="table-header">
            <h5 className="title">Latest Bookings</h5>
          </div>
          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Booking ID</th>
                  <th>Doctor Name</th>
                  <th>Price</th>
                  <th>P. Method</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {!data || data.latestBookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4">No Record Found!</td>
                  </tr>
                ) : (
                  data.latestBookings.map((b) => {
                    const badge = getBookingStatusInfo(b.status);
                    return (
                      <tr key={b._id}>
                        <td>{b.trx_id}</td>
                        <td>{b.doctor_id?.name || "N/A"}</td>
                        <td>{sym}{Number(b.price ?? b.payable_price ?? 0).toFixed(2)}</td>
                        <td className="text-capitalize">{b.payment_method}</td>
                        <td><span className={badge.class}>{badge.value}</span></td>
                        <td>
                          <Link
                            href={`/admin/booking-log?trx=${b.trx_id}`}
                            className="btn btn--base btn--primary"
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

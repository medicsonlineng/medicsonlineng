"use client";

import { useEffect, useState } from "react";
import ApexChart from "@/components/shared/ApexChart";
import { getBookingStatusInfo } from "@/lib/constants";

interface DashboardPayload {
  currency?: { code?: string; symbol?: string };
  kpis: {
    totalTransactions: number;
    onlineCount: number;
    cashCount: number;
    totalAmount: number;
    serviceCount: number;
  };
  monthly: number[];
  recentBookings: Array<{
    _id: string;
    trx_id: string;
    date: string;
    price: number;
    total_charge: number;
    payable_price: number;
    status: number;
    booking_data?: { data?: { name?: string; email?: string } };
    doctor_id?: { name?: string; image?: string };
    schedule_id?: { from_time?: string; to_time?: string };
  }>;
}

export default function UserDashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/user/dashboard")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data) {
          setData(j.data);
          if (j.data.recentBookings?.[0]?._id) {
            setOpenId(j.data.recentBookings[0]._id);
          }
        }
      });
  }, []);

  const kpis = data?.kpis || {
    totalTransactions: 0,
    onlineCount: 0,
    cashCount: 0,
    totalAmount: 0,
    serviceCount: 0,
  };

  const curCode = data?.currency?.code || "NGN";
  const cards = [
    { label: "Total Transactions", value: String(kpis.totalTransactions), icon: "las la-exchange-alt" },
    { label: "Total Online Transactions", value: String(kpis.onlineCount), icon: "las la-credit-card" },
    { label: "Total Cash Payments", value: String(kpis.cashCount), icon: "las la-money-bill-wave" },
    { label: "Total Transactions Amount", value: `${kpis.totalAmount.toFixed(2)} ${curCode}`, icon: "las la-wallet" },
    { label: "Total Service Booking", value: String(kpis.serviceCount), icon: "las la-briefcase-medical" },
  ];

  return (
    <>
      <div className="dashboard-card-area pt-3">
        <div className="row mb-20-none">
          {cards.map((c) => (
            <div key={c.label} className="col-xxl-3 col-xl-4 col-lg-4 col-md-4 col-sm-6 mb-20">
              <div
                className="dasboard-card-item bg-overlay bg_img"
                style={{ backgroundImage: "url(/frontend/images/element/card-bg.webp)" }}
              >
                <div className="card-title">
                  <span className="title">{c.label}</span>
                  <h4 className="sub-title text--base">{c.value}</h4>
                </div>
                <div className="card-icon">
                  <i className={c.icon} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="chart-container pt-5">
        <div className="chart-main" style={{ background: "var(--secondary-color)", borderRadius: "10px", padding: "20px" }}>
          <ApexChart
            id="chart"
            type="bar"
            height={350}
            series={[{ name: "Amount", data: data?.monthly || Array(12).fill(0) }]}
            options={{
              colors: ["#FFFFFF"],
              plotOptions: { bar: { borderRadius: 10, columnWidth: "45%" } },
              dataLabels: { enabled: false },
              xaxis: {
                categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
                labels: { style: { colors: "#ffffff" } },
              },
              yaxis: { labels: { style: { colors: "#ffffff" } } },
              grid: { borderColor: "rgba(255,255,255,0.15)" },
            }}
          />
          <h5 className="text-center text-white mt-2">
            Monthly Transactions, {new Date().getFullYear()}
          </h5>
        </div>
      </div>

      <div className="booking-history pt-60">
        <div className="title-header pb-20">
          <h3 className="title">Recent Bookings</h3>
        </div>
        <div className="dashboard-list-wrapper">
          {!data || data.recentBookings.length === 0 ? (
            <div className="dashboard-list-item-wrapper">
              <div className="alert alert-primary text-center mb-0">No recent doctor bookings found.</div>
            </div>
          ) : (
            data.recentBookings.map((b) => {
              const badge = getBookingStatusInfo(b.status);
              const isOpen = openId === b._id;
              return (
                <div key={b._id} className={`dashboard-list-item-wrapper ${isOpen ? "active show" : ""}`}>
                  <div
                    className="dashboard-list-item sent"
                    onClick={() => setOpenId(isOpen ? null : b._id)}
                  >
                    <div className="dashboard-list-left">
                      <div className="dashboard-list-user-wrapper">
                        <div className="dashboard-list-user-icon">
                          <img
                            src={
                              b.doctor_id?.image
                                ? `/frontend/images/doctor/${b.doctor_id.image}`
                                : "/backend/images/default/profile-default.webp"
                            }
                            alt="doctor"
                          />
                        </div>
                        <div className="dashboard-list-user-content">
                          <h4 className="title">{b.doctor_id?.name || "Doctor"}</h4>
                          <span className={badge.class}>{badge.value}</span>
                        </div>
                      </div>
                    </div>
                    <div className="dashboard-list-right">
                      <h4 className="main-money text--base">{b.date}</h4>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="preview-list-wrapper" style={{ display: "block" }}>
                      {[
                        ["las la-user", "Patient Name", b.booking_data?.data?.name || "N/A"],
                        ["las la-envelope", "Email", b.booking_data?.data?.email || "N/A"],
                        ["las la-history", "Schedule Date", b.date],
                        ["las la-clock", "Schedule Time", `${b.schedule_id?.from_time || ""} - ${b.schedule_id?.to_time || ""}`],
                        ["las la-battery-half", "Charge", `${Number(b.total_charge || 0).toFixed(2)} USD`],
                        ["las la-battery-full", "Total", `${Number(b.payable_price || 0).toFixed(2)} USD`],
                        ["las la-smoking", "Status", badge.value],
                      ].map(([icon, k, v]) => (
                        <div key={k} className="preview-list-item">
                          <div className="preview-list-left">
                            <div className="preview-list-user-wrapper">
                              <div className="preview-list-user-icon">
                                <i className={icon} />
                              </div>
                              <div className="preview-list-user-content">
                                <span>{k}</span>
                              </div>
                            </div>
                          </div>
                          <div className="preview-list-right">
                            <span>{v}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}

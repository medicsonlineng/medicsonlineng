"use client";

import { useEffect, useState } from "react";
import ApexChart from "@/components/shared/ApexChart";

interface HospitalDash {
  kpis: {
    onlineBalance: number;
    offlineBalance: number;
    currencyCode: string;
    totalBranch: number;
    totalDoctors: number;
    totalDepartments: number;
    totalServiceBooking: number;
    totalService: number;
  };
  monthly: number[];
}

export default function HospitalDashboardPage() {
  const [data, setData] = useState<HospitalDash | null>(null);

  useEffect(() => {
    fetch("/api/hospitals/dashboard")
      .then((r) => r.json())
      .then((j) => j?.data && setData(j.data));
  }, []);

  const k = data?.kpis || {
    onlineBalance: 0,
    offlineBalance: 0,
    currencyCode: "USD",
    totalBranch: 0,
    totalDoctors: 0,
    totalDepartments: 0,
    totalServiceBooking: 0,
    totalService: 0,
  };

  const cards = [
    { label: "Hospital Wallets", value: `${k.onlineBalance.toFixed(2)} ${k.currencyCode}`, icon: "las la-wallet" },
    { label: "Hospital Offline Wallets", value: `${k.offlineBalance.toFixed(2)} ${k.currencyCode}`, icon: "las la-money-bill" },
    { label: "Total Branch", value: String(k.totalBranch), icon: "las la-code-branch" },
    { label: "Total Doctors", value: String(k.totalDoctors), icon: "las la-user-md" },
    { label: "Total Departments", value: String(k.totalDepartments), icon: "las la-building" },
    { label: "Total Service Booking", value: String(k.totalServiceBooking), icon: "las la-ambulance" },
    { label: "Total Service", value: String(k.totalService), icon: "las la-vials" },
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
            series={[{ name: "Booking Revenue", data: data?.monthly || Array(12).fill(0) }]}
            options={{
              colors: ["#637DFE"],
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
    </>
  );
}

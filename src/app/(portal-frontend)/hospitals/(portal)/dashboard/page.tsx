"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ApexChart from "@/components/shared/ApexChart";
import { useI18n } from "@/components/shared/I18nContext";

interface HospitalDash {
  hospital?: {
    hospital_name?: string;
    username?: string;
    kyc_verified?: number;
  };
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
  chart?: {
    monthDays: string[];
    completeData: number[];
  };
}

export default function HospitalDashboardPage() {
  const { t } = useI18n();
  const [data, setData] = useState<HospitalDash | null>(null);

  useEffect(() => {
    fetch("/api/hospitals/dashboard")
      .then((r) => r.json())
      .then((j) => j?.data && setData(j.data));
  }, []);

  const k = data?.kpis || {
    onlineBalance: 0,
    offlineBalance: 0,
    currencyCode: "NGN",
    totalBranch: 0,
    totalDoctors: 0,
    totalDepartments: 0,
    totalServiceBooking: 0,
    totalService: 0,
  };

  const formattedDates = (data?.chart?.monthDays || []).map((iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt
      .toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" })
      .replace(",", "");
  });
  const completeData = data?.chart?.completeData || [];
  const currentYear = new Date().getFullYear();

  const cards = [
    {
      label: t("Hospital Wallets"),
      value: Number(k.onlineBalance || 0).toFixed(2),
      code: k.currencyCode || "NGN",
      icon: "las la-dollar-sign",
    },
    {
      label: t("Hospital Offline Wallets"),
      value: Number(k.offlineBalance || 0).toFixed(2),
      code: k.currencyCode || "NGN",
      icon: "las la-dollar-sign",
    },
    { label: t("Total Branch"), value: String(k.totalBranch), icon: "menu-icon las la-history" },
    { label: t("Total Doctors"), value: String(k.totalDoctors), icon: "las la-cloud-upload-alt" },
    { label: t("Total Departments"), value: String(k.totalDepartments), icon: "menu-icon las la-history" },
    { label: t("Total Service Booking"), value: String(k.totalServiceBooking), icon: "menu-icon las la-history" },
    { label: t("Total Service"), value: String(k.totalService), icon: "menu-icon las la-history" },
  ];

  return (
    <>
      <div className="pt-3">
        <div className="portal-welcome-banner hospital-banner d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3">
          <div>
            <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span className="portal-identity-pill portal-identity-hospital">
                <i className="las la-hospital-alt" />
                {t("Hospital Management Portal")}
              </span>
              {data?.hospital?.kyc_verified === 1 ? (
                <span className="badge badge--success">
                  <i className="las la-check-circle me-1" />
                  {t("KYC Verified")}
                </span>
              ) : data?.hospital?.kyc_verified === 2 ? (
                <span className="badge badge--warning">{t("KYC Under Review")}</span>
              ) : data?.hospital ? (
                <Link href="/hospitals/authorize/kyc" className="badge badge--danger text-decoration-none">
                  {t("Complete KYC Verification")}
                </Link>
              ) : null}
            </div>
            <h4 className="mb-1 fw-bold text-dark">
              {data?.hospital?.hospital_name
                ? `${t("Welcome back")}, ${data.hospital.hospital_name}`
                : t("Welcome to your Hospital Dashboard")}
            </h4>
            <p className="mb-0 text-muted" style={{ fontSize: "14px" }}>
              {t("You are signed in to your Hospital Care account. Manage bookings, doctors, investigations, health packages, and withdrawals.")}
            </p>
          </div>
          <div className="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
            <Link href="/hospitals/booking-request" className="btn--base btn-sm">
              <i className="las la-calendar-check me-1" />
              {t("Booking Requests")}
            </Link>
            <Link href="/hospitals/doctor" className="btn btn-outline-primary btn-sm">
              <i className="las la-user-md me-1" />
              {t("Manage Doctors")}
            </Link>
            <Link href="/hospitals/withdraw-money" className="btn btn-outline-secondary btn-sm">
              <i className="las la-wallet me-1" />
              {t("Withdraw")}
            </Link>
          </div>
        </div>
      </div>
      <div className="dashboard-card-area pt-1">
        <div className="row mb-20-none">
          {cards.map((c) => (
            <div key={c.label} className="col-xxl-3 col-xl-4 col-lg-4 col-md-4 col-sm-6 mb-20">
              <div
                className="dasboard-card-item bg-overlay bg_img"
                style={{ backgroundImage: "url(/frontend/images/element/card-bg.webp)" }}
              >
                <div className="card-title">
                  <span className="title">{c.label}</span>
                  <h4 className="sub-title text--base">
                    {c.value}
                    {c.code ? <> <span>{c.code}</span></> : null}
                  </h4>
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
        <div
          className="chart-main"
          id="chart"
          style={{ background: "var(--secondary-color)", borderRadius: "10px", padding: "20px" }}
        >
          <ApexChart
            id="hospital-dashboard-chart"
            type="bar"
            height={350}
            series={[
              {
                name: t("Completed Transactions"),
                color: "#637DFE",
                data: completeData,
              },
            ]}
            options={{
              chart: {
                type: "bar",
                height: 350,
                stacked: true,
                toolbar: { show: false },
                zoom: { enabled: true },
              },
              plotOptions: {
                bar: {
                  horizontal: false,
                  borderRadius: 10,
                },
              },
              dataLabels: { enabled: false },
              xaxis: {
                type: "category",
                categories: formattedDates,
                labels: { style: { colors: "#ffffff" } },
              },
              yaxis: {
                labels: { style: { colors: "#ffffff" } },
              },
              legend: {
                position: "bottom",
                offsetX: 40,
                labels: { colors: "#ffffff" },
              },
              title: {
                text: `${t("Monthly Transactions")}, ${currentYear}`,
                floating: true,
                offsetY: 330,
                align: "center",
                style: { color: "#FFFFFF" },
              },
              fill: { opacity: 1 },
              grid: { borderColor: "rgba(255,255,255,0.15)" },
            }}
          />
        </div>
      </div>
    </>
  );
}

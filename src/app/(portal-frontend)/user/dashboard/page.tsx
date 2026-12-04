"use client";

import { useEffect, useState } from "react";
import ApexChart from "@/components/shared/ApexChart";
import { useI18n } from "@/components/shared/I18nContext";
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
  chart?: {
    monthDays: string[];
    completeData: number[];
  };
  recentBookings: Array<{
    _id: string;
    trx_id: string;
    date: string;
    payment_method?: string;
    type?: string;
    price: number;
    total_charge: number;
    payable_price: number;
    status: number;
    doctor_image_url?: string;
    booking_data?: { data?: { name?: string; email?: string; visit_type?: string } };
    doctor_id?: { name?: string; image?: string };
    schedule_id?: { from_time?: string; to_time?: string };
  }>;
}

function formatOrdinalDate(raw: string): string {
  if (!raw) return "";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  const day = parsed.getDate();
  const suffix =
    day % 10 === 1 && day !== 11
      ? "st"
      : day % 10 === 2 && day !== 12
      ? "nd"
      : day % 10 === 3 && day !== 13
      ? "rd"
      : "th";
  const month = parsed.toLocaleDateString("en-US", { month: "short" });
  return `${day}${suffix} ${month} ${parsed.getFullYear()}`;
}

export default function UserDashboardPage() {
  const { t } = useI18n();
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
    { label: t("Total Transactions"), value: String(kpis.totalTransactions), icon: "las la-dollar-sign" },
    { label: t("Total Online Transactions"), value: String(kpis.onlineCount), icon: "menu-icon las la-history" },
    { label: t("Total Cash Payments"), value: String(kpis.cashCount), icon: "las la-cloud-upload-alt" },
    { label: t("Total Transactions Amount"), value: `${kpis.totalAmount.toFixed(2)} ${curCode}`, icon: "las la-cloud-upload-alt" },
    { label: t("Total Service Booking"), value: String(kpis.serviceCount), icon: "las la-cloud-upload-alt" },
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
        <div className="chart-main" id="chart" style={{ background: "var(--secondary-color)", borderRadius: "10px", padding: "20px" }}>
          <ApexChart
            id="user-dashboard-chart"
            type="bar"
            height={350}
            series={[
              {
                name: t("Completed Transactions"),
                color: "#FFFFFF",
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
              plotOptions: { bar: { horizontal: false, borderRadius: 10 } },
              dataLabels: { enabled: false },
              xaxis: {
                type: "category",
                categories: formattedDates,
                labels: { style: { colors: "#ffffff" } },
              },
              yaxis: { labels: { style: { colors: "#ffffff" } } },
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

      <div className="booking-history pt-60">
        <div className="title-header pb-20">
          <h3 className="title">{t("Recent Bookings")}</h3>
        </div>
        <div className="dashboard-list-wrapper">
          {!data || data.recentBookings.length === 0 ? (
            <div style={{ marginTop: "37.5px" }} className="alert alert-primary w-100 text-center">
              {t("No Record Found!")}
            </div>
          ) : (
            data.recentBookings.map((b) => {
              const badge = getBookingStatusInfo(b.status);
              const isOpen = openId === b._id;
              return (
                <div key={b._id} className={`dashboard-list-item-wrapper show ${isOpen ? "active" : ""}`}>
                  <div
                    className="dashboard-list-item sent"
                    onClick={() => setOpenId(isOpen ? null : b._id)}
                  >
                    <div className="dashboard-list-left">
                      <div className="dashboard-list-user-wrapper">
                        <div className="dashboard-list-user-icon">
                          <img
                            src={
                              b.doctor_image_url ||
                              "/backend/images/default/profile-default.webp"
                            }
                            alt="user"
                            style={{ width: "45px", height: "45px", borderRadius: "50%", objectFit: "cover" }}
                          />
                        </div>
                        <div className="dashboard-list-user-content">
                          <h4 className="title">{b.doctor_id?.name || "Doctor"}</h4>
                          <span className={badge.class}>{t(badge.value)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="dashboard-list-right">
                      <h4 className="main-money text--base">{formatOrdinalDate(b.date)}</h4>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="preview-list-wrapper" style={{ display: "block" }}>
                      <div className="preview-list-item">
                        <div className="preview-list-left">
                          <div className="preview-list-user-wrapper">
                            <div className="preview-list-user-icon">
                              <i className="las la-user" />
                            </div>
                            <div className="preview-list-user-content">
                              <span>{t("Name")}</span>
                            </div>
                          </div>
                        </div>
                        <div className="preview-list-right">
                          <span>{b.booking_data?.data?.name || "N/A"}</span>
                        </div>
                      </div>
                      <div className="preview-list-item">
                        <div className="preview-list-left">
                          <div className="preview-list-user-wrapper">
                            <div className="preview-list-user-icon">
                              <i className="las la-envelope" />
                            </div>
                            <div className="preview-list-user-content">
                              <span>{t("Email")}</span>
                            </div>
                          </div>
                        </div>
                        <div className="preview-list-right">
                          <span>{b.booking_data?.data?.email || "N/A"}</span>
                        </div>
                      </div>
                      <div className="preview-list-item">
                        <div className="preview-list-left">
                          <div className="preview-list-user-wrapper">
                            <div className="preview-list-user-icon">
                              <i className="las la-history" />
                            </div>
                            <div className="preview-list-user-content">
                              <span>{t("Schedule Date")}</span>
                            </div>
                          </div>
                        </div>
                        <div className="preview-list-right">
                          <span>{b.date}</span>
                        </div>
                      </div>
                      <div className="preview-list-item">
                        <div className="preview-list-left">
                          <div className="preview-list-user-wrapper">
                            <div className="preview-list-user-icon">
                              <i className="las la-battery-half" />
                            </div>
                            <div className="preview-list-user-content">
                              <span>{t("Charge")}</span>
                            </div>
                          </div>
                        </div>
                        <div className="preview-list-right">
                          <span>{Number(b.total_charge || 0).toFixed(2)}</span>
                        </div>
                      </div>
                      <div className="preview-list-item">
                        <div className="preview-list-left">
                          <div className="preview-list-user-wrapper">
                            <div className="preview-list-user-icon">
                              <i className="las la-battery-full" />
                            </div>
                            <div className="preview-list-user-content">
                              <span>{t("Total")}</span>
                            </div>
                          </div>
                        </div>
                        <div className="preview-list-right">
                          <span>{Number(b.payable_price || 0).toFixed(2)}</span>
                        </div>
                      </div>
                      <div className="preview-list-item">
                        <div className="preview-list-left">
                          <div className="preview-list-user-wrapper">
                            <div className="preview-list-user-icon">
                              <i className="las la-smoking" />
                            </div>
                            <div className="preview-list-user-content">
                              <span>{t("Status")}</span>
                            </div>
                          </div>
                        </div>
                        <div className="preview-list-right text-center">
                          <span className={badge.class}>{t(badge.value)}</span>
                        </div>
                      </div>
                      <div className="preview-list-item">
                        <div className="preview-list-left">
                          <div className="preview-list-user-wrapper">
                            <div className="preview-list-user-icon">
                              <i className="las la-clock" />
                            </div>
                            <div className="preview-list-user-content">
                              <span>{t("Schedule")}</span>
                            </div>
                          </div>
                        </div>
                        <div className="preview-list-right">
                          <span>
                            {b.schedule_id?.from_time && b.schedule_id?.to_time
                              ? `${b.schedule_id.from_time} - ${b.schedule_id.to_time}`
                              : "N/A"}
                          </span>
                        </div>
                      </div>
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

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";
import { getSwrClientCache, setSwrClientCache } from "@/lib/client-select-cache";

interface PatientDashboardData {
  stats: {
    total_appointments: number;
    upcoming_appointments: number;
    completed_appointments: number;
    encounters_count: number;
    prescriptions_count: number;
    other_patients_count: number;
    unread_notifications: number;
    wallet_balance: number;
  };
  upcoming_appointments: Array<Record<string, unknown>>;
  recent_encounters: Array<Record<string, unknown>>;
  wallet_history: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
}

export default function PatientDashboardPage() {
  const { user, formatCurrency } = useApp();
  const [data, setData] = useState<PatientDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const swrKey = `pat_dash:${user?.id || 0}`;
    const cached = getSwrClientCache<PatientDashboardData>(swrKey);
    if (cached) {
      setData(cached);
      setLoading(false);
    }
    (async () => {
      try {
        const res = await fetch("/api/frontend/patient?section=dashboard", { cache: "no-store" });
        const json = await res.json();
        if (active && json.status) {
          setSwrClientCache(swrKey, json.data, 20_000);
          setData(json.data);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const stats = data?.stats;

  const statCards = [
    {
      title: "Upcoming Appointments",
      value: stats?.upcoming_appointments ?? 0,
      icon: "ph-calendar-check",
      href: "/appointment-list",
      accent: "bg-primary-subtle text-primary",
    },
    {
      title: "Completed Visits",
      value: stats?.completed_appointments ?? 0,
      icon: "ph-check-circle",
      href: "/appointment-list",
      accent: "bg-success-subtle text-success",
    },
    {
      title: "Clinical Encounters",
      value: stats?.encounters_count ?? 0,
      icon: "ph-stethoscope",
      href: "/encounter-list",
      accent: "bg-info-subtle text-info",
    },
    {
      title: "Prescriptions",
      value: stats?.prescriptions_count ?? 0,
      icon: "ph-pill",
      href: "/medicine-list",
      accent: "bg-warning-subtle text-warning",
    },
    {
      title: "Family Members",
      value: stats?.other_patients_count ?? 0,
      icon: "ph-users-three",
      href: "/manage-profile",
      accent: "bg-secondary-subtle text-secondary",
    },
    {
      title: "Wallet Balance",
      value: formatCurrency(stats?.wallet_balance ?? 0),
      icon: "ph-wallet",
      href: "/wallet-history",
      accent: "bg-success-subtle text-success",
    },
  ];

  const quickLinks = [
    { label: "Book Appointment", href: "/services", icon: "ph-plus-circle", cls: "btn-secondary" },
    { label: "My Appointments", href: "/appointment-list", icon: "ph-calendar", cls: "btn-outline-primary" },
    { label: "Encounters", href: "/encounter-list", icon: "ph-heartbeat", cls: "btn-outline-primary" },
    { label: "Prescriptions", href: "/medicine-list", icon: "ph-pill", cls: "btn-outline-primary" },
    { label: "Family Members", href: "/manage-profile", icon: "ph-users", cls: "btn-outline-primary" },
    { label: "Edit Profile", href: "/edit-profile", icon: "ph-user-gear", cls: "btn-outline-primary" },
  ];

  return (
    <div>
      <Breadcrumb title="Patient Dashboard" />
      <section className="section-spacing">
        <div className="container">
          <div className="section-bg rounded-3 p-4 p-md-5 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <h3 className="fw-bold mb-1">
                Welcome back{user?.first_name ? `, ${user.first_name}` : ""}
              </h3>
              <p className="text-muted mb-0">
                Manage your appointments, medical encounters, prescriptions, family profiles, and wallet in one place.
              </p>
            </div>
            <div className="d-flex flex-wrap gap-2">
              {quickLinks.map((q) => (
                <Link key={q.href} href={q.href} className={`btn btn-sm ${q.cls} d-inline-flex align-items-center gap-1`}>
                  <i className={`ph ${q.icon}`} />
                  <span>{q.label}</span>
                </Link>
              ))}
            </div>
          </div>

          {loading && !data ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary" />
            </div>
          ) : (
            <>
              <div className="row g-3 g-md-4 mb-4">
                {statCards.map((c) => (
                  <div key={c.title} className="col-sm-6 col-lg-4">
                    <Link href={c.href} className="text-decoration-none">
                      <div className="section-bg rounded-3 p-4 h-100 d-flex justify-content-between align-items-center border">
                        <div>
                          <div className="text-muted small text-uppercase fw-semibold mb-1">{c.title}</div>
                          <div className="fs-4 fw-bold text-body">{c.value}</div>
                        </div>
                        <div className={`rounded-3 p-3 ${c.accent}`}>
                          <i className={`ph ${c.icon} fs-3`} />
                        </div>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>

              <div className="row g-4">
                <div className="col-lg-7">
                  <div className="section-bg rounded-3 p-4 h-100 border">
                    <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
                      <h5 className="mb-0 fw-semibold">Upcoming Appointments</h5>
                      <Link href="/appointment-list" className="text-primary small fw-semibold text-decoration-none">
                        View All
                      </Link>
                    </div>
                    {(data?.upcoming_appointments || []).length === 0 ? (
                      <div className="text-center py-4">
                        <p className="text-muted mb-3">You have no upcoming appointments.</p>
                        <Link href="/services" className="btn btn-primary btn-sm">
                          Find a Service &amp; Book
                        </Link>
                      </div>
                    ) : (
                      <div className="d-flex flex-column gap-3">
                        {(data?.upcoming_appointments || []).map((a) => (
                          <div
                            key={Number(a.id)}
                            className="p-3 rounded-3 border bg-body d-flex flex-wrap justify-content-between align-items-center gap-3"
                          >
                            <div>
                              <div className="d-flex align-items-center gap-2 mb-1">
                                <span className="badge bg-primary-subtle text-primary">#{String(a.id)}</span>
                                <span className="badge bg-info-subtle text-info text-capitalize">
                                  {String(a.status || "pending").replace(/_/g, " ")}
                                </span>
                                {Number(a.is_video_consultancy) === 1 && (
                                  <span className="badge bg-success-subtle text-success">Video</span>
                                )}
                              </div>
                              <h6 className="mb-1 fw-semibold">{String(a.service_name || "Consultation")}</h6>
                              <small className="text-muted">
                                {String(a.doctor_name)} · {String(a.clinic_name)}
                              </small>
                            </div>
                            <div className="text-end">
                              <div className="small fw-semibold text-primary">
                                {String(a.appointment_date)} · {String(a.appointment_time)}
                              </div>
                              <div className="d-flex flex-wrap justify-content-end gap-2 mt-2">
                                {Boolean(a.meet_link || a.join_video_link) && (
                                  <a
                                    href={String(a.meet_link || a.join_video_link)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="btn btn-sm btn-success"
                                  >
                                    <i className="ph ph-video-camera me-1" />
                                    {a.meeting_type === "google_meet" || Boolean(a.meet_link) || String(a.join_video_link || "").includes("meet.google.com")
                                      ? "Join Google Meet"
                                      : "Join Video"}
                                  </a>
                                )}
                                <Link href={`/appointment-details/${a.id}`} className="btn btn-sm btn-outline-primary">
                                  Open Details
                                </Link>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-lg-5 d-flex flex-column gap-4">
                  <div className="section-bg rounded-3 p-4 border">
                    <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
                      <h5 className="mb-0 fw-semibold">Recent Encounters</h5>
                      <Link href="/encounter-list" className="text-primary small fw-semibold text-decoration-none">
                        View All
                      </Link>
                    </div>
                    {(data?.recent_encounters || []).length === 0 ? (
                      <p className="text-muted small mb-0">No clinical encounters recorded yet.</p>
                    ) : (
                      <ul className="list-unstyled m-0 p-0 d-flex flex-column gap-2">
                        {(data?.recent_encounters || []).map((e) => (
                          <li key={Number(e.id)} className="p-2 px-3 rounded border bg-body d-flex justify-content-between align-items-center">
                            <div>
                              <div className="fw-semibold small">{String(e.doctor_name)}</div>
                              <small className="text-muted">{String(e.clinic_name)}</small>
                            </div>
                            <span className="small text-muted">{String(e.encounter_date || "").slice(0, 10)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="section-bg rounded-3 p-4 border">
                    <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
                      <h5 className="mb-0 fw-semibold">Recent Notifications</h5>
                      <Link href="/user-notifications" className="text-primary small fw-semibold text-decoration-none">
                        View All
                      </Link>
                    </div>
                    {(data?.notifications || []).length === 0 ? (
                      <p className="text-muted small mb-0">No notifications yet.</p>
                    ) : (
                      <ul className="list-unstyled m-0 p-0 d-flex flex-column gap-2">
                        {(data?.notifications || []).slice(0, 3).map((n) => {
                          let subject = "Notification";
                          try {
                            const parsed = typeof n.data === "string" ? JSON.parse(n.data) : (n.data as Record<string, unknown>);
                            if (parsed?.subject) subject = String(parsed.subject);
                          } catch {}
                          return (
                            <li key={String(n.id || n._id)} className="p-2 px-3 rounded border bg-body">
                              <div className="fw-semibold small text-truncate">{subject}</div>
                              <small className="text-muted">{String(n.created_at || "").slice(0, 10)}</small>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

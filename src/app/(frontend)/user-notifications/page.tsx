"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";
import type { FormattedNotification } from "@/lib/notification-format";

export default function UserNotificationsPage() {
  const { user, refreshAuth, loading: authLoading } = useApp();
  const router = useRouter();
  const [items, setItems] = useState<FormattedNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/frontend/patient?section=notifications", { cache: "no-store" });
      const d = await res.json();
      if (d.status) {
        setItems(Array.isArray(d.data) ? d.data : []);
        setUnreadCount(Number(d.unread_count || 0));
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      load();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, load]);

  const act = async (payload: Record<string, unknown>) => {
    setBusyAction(true);
    try {
      await fetch("/api/frontend/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      await Promise.all([load(), refreshAuth()]);
      window.dispatchEvent(new Event("medics:notifications-updated"));
    } finally {
      setBusyAction(false);
    }
  };

  const handleOpenItem = async (n: FormattedNotification) => {
    if (!n.read_at) {
      await fetch("/api/frontend/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_notification_read", id: n.id }),
      }).catch(() => {});
      await refreshAuth();
      window.dispatchEvent(new Event("medics:notifications-updated"));
    }
    if (n.href && n.href !== "/user-notifications") {
      router.push(n.href);
    } else {
      await load();
    }
  };

  return (
    <div>
      <Breadcrumb title="Notifications" />
      <section className="section-spacing">
        <div className="container">
          {!authLoading && !user ? (
            <div className="section-bg rounded p-5 text-center">
              <h5 className="fw-bold mb-2">Sign in to view your notifications</h5>
              <p className="text-body small mb-3">
                Track appointment confirmations, wallet refunds, and support replies in one place.
              </p>
              <Link href="/login" className="btn btn-primary px-4">
                Sign In
              </Link>
            </div>
          ) : (
            <div className="row justify-content-center">
              <div className="col-lg-10">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                  <div className="d-flex align-items-center gap-2">
                    <h4 className="fw-bold mb-0">All Notifications</h4>
                    {unreadCount > 0 && (
                      <span className="badge rounded-pill bg-primary">{unreadCount} Unread</span>
                    )}
                  </div>
                  {items.length > 0 && (
                    <div className="d-flex flex-wrap gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => act({ action: "mark_notifications_read" })}
                          className="btn btn-sm btn-primary"
                        >
                          <i className="ph ph-checks me-1" />
                          Mark All Read
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => act({ action: "delete_all_notifications" })}
                        className="btn btn-sm btn-outline-danger"
                      >
                        <i className="ph ph-trash me-1" />
                        Clear All
                      </button>
                    </div>
                  )}
                </div>

                {loading ? (
                  <div className="d-flex flex-column gap-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="section-bg rounded p-4 placeholder-glow">
                        <div className="d-flex justify-content-between mb-2">
                          <span className="placeholder col-3 rounded" />
                          <span className="placeholder col-2 rounded" />
                        </div>
                        <span className="placeholder col-6 rounded mb-2 d-block" />
                        <span className="placeholder col-9 rounded d-block" />
                      </div>
                    ))}
                  </div>
                ) : items.length === 0 ? (
                  <div className="section-bg rounded p-5 text-center">
                    <div
                      className="rounded-circle bg-primary-subtle text-primary d-inline-flex align-items-center justify-content-center mb-3"
                      style={{ width: 64, height: 64 }}
                    >
                      <i className="ph ph-bell-slash fs-2" />
                    </div>
                    <h5 className="fw-bold mb-1">No Notifications Found</h5>
                    <p className="text-body small mb-3">
                      You&apos;re all caught up! New updates about appointments and wallet activity will appear here.
                    </p>
                    <Link href="/services" className="btn btn-sm btn-primary">
                      Explore Medical Services
                    </Link>
                  </div>
                ) : (
                  <div className="d-flex flex-column gap-3">
                    {items.map((n) => {
                      const isUnread = !n.read_at;
                      return (
                        <div
                          key={n.id}
                          className={`notification-card section-bg rounded p-4 border ${
                            isUnread ? "notify-list-bg border-primary-subtle" : "border-transparent"
                          }`}
                        >
                          <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                            <div className="d-flex flex-wrap align-items-center gap-2">
                              <span className="badge bg-primary-subtle text-primary text-capitalize">
                                {n.notification_group || "appointment"}
                              </span>
                              <span className="small text-body">
                                Type: <strong className="text-heading">{n.type_label}</strong>
                              </span>
                              {n.target_id && (
                                <span className="badge bg-secondary-subtle text-secondary-emphasis">
                                  ID: #{n.target_id}
                                </span>
                              )}
                              {isUnread && (
                                <span className="badge rounded-pill bg-primary" style={{ fontSize: 10 }}>
                                  New
                                </span>
                              )}
                            </div>
                            <span
                              className="badge bg-body text-body border fw-normal"
                              title={`${n.date_label} ${n.time_label}`}
                            >
                              {n.relative_time}
                            </span>
                          </div>

                          <div
                            onClick={() => handleOpenItem(n)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") handleOpenItem(n);
                            }}
                            className="cursor-pointer mb-2"
                          >
                            <h6
                              className={`mb-1 ${
                                isUnread ? "fw-bold text-heading" : "fw-semibold text-heading"
                              }`}
                            >
                              {n.subject}
                            </h6>
                            <p className="small text-body mb-0" style={{ lineHeight: 1.55 }}>
                              {n.message}
                            </p>
                          </div>

                          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 mt-2 border-top small">
                            <span className="text-body">
                              <i className="ph ph-clock me-1" />
                              {n.date_label} &bull; {n.time_label}
                            </span>
                            <div className="d-flex align-items-center gap-2">
                              {n.href && n.href !== "/user-notifications" && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenItem(n)}
                                  className="btn btn-sm btn-link text-primary p-0 text-decoration-none fw-semibold"
                                >
                                  View Details
                                </button>
                              )}
                              {isUnread && (
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => act({ action: "mark_notification_read", id: n.id })}
                                  className="btn btn-sm btn-outline-primary py-0 px-2"
                                >
                                  Mark Read
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busyAction}
                                onClick={() => act({ action: "delete_notification", id: n.id })}
                                className="btn btn-sm btn-outline-danger py-0 px-2"
                                title="Delete notification"
                              >
                                <i className="ph ph-trash" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

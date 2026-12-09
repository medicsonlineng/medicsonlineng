"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";

export interface CalendarAppointmentEvent {
  id: number | string;
  patient_name?: string;
  service_name?: string;
  clinic_name?: string;
  doctor_name?: string;
  appointment_date?: string;
  appointment_time?: string;
  start_date_time?: string;
  status?: string;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS_BADGE_MAP: Record<string, { bg: string; label: string }> = {
  confirmed: { bg: "#0ea5e9", label: "Confirmed" },
  check_in: { bg: "#6366f1", label: "Checked In" },
  pending: { bg: "#f59e0b", label: "Pending" },
  checkout: { bg: "#10b981", label: "Completed" },
  cancelled: { bg: "#ef4444", label: "Cancelled" },
};

function toDateKey(raw?: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const dt = new Date(s);
  if (isNaN(dt.getTime())) return "";
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function DashboardAppointmentCalendar({
  events,
  title = "Appointments Calendar",
}: {
  events: CalendarAppointmentEvent[];
  title?: string;
}) {
  const todayObj = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => {
    const y = todayObj.getFullYear();
    const m = String(todayObj.getMonth() + 1).padStart(2, "0");
    const d = String(todayObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, [todayObj]);

  const [cursor, setCursor] = useState<Date>(() => new Date(todayObj.getFullYear(), todayObj.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarAppointmentEvent[]>();
    for (const ev of events) {
      const key = toDateKey(ev.appointment_date || ev.start_date_time);
      if (!key) continue;
      const arr = map.get(key) || [];
      arr.push(ev);
      map.set(key, arr);
    }
    return map;
  }, [events]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const monthLabel = cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();
    const cells: Array<{ key: string; dayNum: number; inMonth: boolean }> = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      const d = daysInPrev - i;
      const prevDate = new Date(year, month - 1, d);
      cells.push({
        key: `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        dayNum: d,
        inMonth: false,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        key: `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        dayNum: d,
        inMonth: true,
      });
    }

    while (cells.length < 42) {
      const d = cells.length - (firstDay + daysInMonth) + 1;
      const nextDate = new Date(year, month + 1, d);
      cells.push({
        key: `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
        dayNum: d,
        inMonth: false,
      });
    }

    return cells;
  }, [year, month]);

  const selectedDayEvents = useMemo(
    () => eventsByDate.get(selectedDate) || [],
    [eventsByDate, selectedDate]
  );

  return (
    <div className="card border-0 shadow-sm h-100">
      <div className="card-header bg-transparent border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2 py-3">
        <div>
          <h5 className="card-title mb-0 fw-semibold">{title}</h5>
          <small className="text-muted">Click any appointment to view details</small>
        </div>
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            aria-label="Previous month"
          >
            <i className="ph ph-caret-left" />
          </button>
          <span className="fw-semibold px-2 small text-nowrap">{monthLabel}</span>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            aria-label="Next month"
          >
            <i className="ph ph-caret-right" />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              setCursor(new Date(todayObj.getFullYear(), todayObj.getMonth(), 1));
              setSelectedDate(todayKey);
            }}
          >
            Today
          </button>
        </div>
      </div>

      <div className="card-body">
        <div className="table-responsive">
          <table className="table table-bordered mb-0" style={{ tableLayout: "fixed", minWidth: 560 }}>
            <thead>
              <tr className="text-center small text-muted">
                {WEEKDAYS.map((w) => (
                  <th key={w} className="py-2 fw-semibold">
                    {w}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 6 }, (_, weekIdx) => (
                <tr key={weekIdx}>
                  {calendarCells.slice(weekIdx * 7, weekIdx * 7 + 7).map((cell) => {
                    const dayEvents = eventsByDate.get(cell.key) || [];
                    const isToday = cell.key === todayKey;
                    const isSelected = cell.key === selectedDate;
                    return (
                      <td
                        key={cell.key}
                        onClick={() => setSelectedDate(cell.key)}
                        className={`align-top p-1 ${!cell.inMonth ? "opacity-50" : ""}`}
                        style={{
                          height: 86,
                          cursor: "pointer",
                          backgroundColor: isSelected
                            ? "rgba(86, 112, 204, 0.08)"
                            : undefined,
                          outline: isToday ? "2px solid var(--bs-primary)" : undefined,
                          outlineOffset: -2,
                        }}
                      >
                        <div className="d-flex justify-content-between align-items-center mb-1 px-1">
                          <span
                            className={`small fw-semibold ${
                              isToday ? "badge bg-primary text-white" : ""
                            }`}
                          >
                            {cell.dayNum}
                          </span>
                          {dayEvents.length > 0 && (
                            <span className="badge bg-info-subtle text-info" style={{ fontSize: 10 }}>
                              {dayEvents.length}
                            </span>
                          )}
                        </div>
                        <div className="d-flex flex-column gap-1">
                          {dayEvents.slice(0, 2).map((ev) => {
                            const st = STATUS_BADGE_MAP[String(ev.status || "pending")] || {
                              bg: "#0ea5e9",
                              label: "Appointment",
                            };
                            return (
                              <Link
                                key={String(ev.id)}
                                href={`/app/appointments/clinicAppointmentDetail/${ev.id}`}
                                prefetch={false}
                                onClick={(e) => e.stopPropagation()}
                                title={`${ev.patient_name || "Patient"} - ${ev.service_name || "Service"} (${ev.appointment_time || ""})`}
                                className="d-block text-white text-truncate rounded px-1 text-decoration-none"
                                style={{
                                  backgroundColor: st.bg,
                                  fontSize: 11,
                                  lineHeight: "18px",
                                }}
                              >
                                {ev.appointment_time ? `${ev.appointment_time} ` : ""}
                                {ev.service_name || ev.patient_name}
                              </Link>
                            );
                          })}
                          {dayEvents.length > 2 && (
                            <span className="text-muted px-1" style={{ fontSize: 10 }}>
                              +{dayEvents.length - 2} more
                            </span>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Selected Date Schedule Drawer Summary */}
        <div className="mt-3 pt-3 border-top">
          <div className="d-flex justify-content-between align-items-center mb-2">
            <h6 className="mb-0 fw-semibold small text-uppercase text-muted">
              Schedule for {selectedDate} ({selectedDayEvents.length})
            </h6>
            <Link href="/app/appointments" prefetch={false} className="small text-secondary text-decoration-none">
              Manage All
            </Link>
          </div>
          {selectedDayEvents.length === 0 ? (
            <p className="small text-muted mb-0">No appointments scheduled on {selectedDate}.</p>
          ) : (
            <div className="d-flex flex-wrap gap-2">
              {selectedDayEvents.map((ev) => (
                <Link
                  key={String(ev.id)}
                  href={`/app/appointments/clinicAppointmentDetail/${ev.id}`}
                  prefetch={false}
                  className="btn btn-sm btn-outline-primary d-flex align-items-center gap-2"
                >
                  <i className="ph ph-clock" />
                  <span>{ev.appointment_time || "Anytime"}</span>
                  <span className="fw-semibold">{ev.patient_name}</span>
                  <small className="opacity-75">({ev.service_name})</small>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

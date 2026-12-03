"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getTicketStatusInfo } from "@/lib/constants";

interface TicketRow {
  _id: string;
  token: string;
  name: string;
  email: string;
  subject: string;
  status: number;
  updatedAt: string;
}

export default function AdminSupportTicketsPage() {
  const [status, setStatus] = useState("all");
  const [tickets, setTickets] = useState<TicketRow[]>([]);

  useEffect(() => {
    const qs = status === "all" ? "" : `?status=${status}`;
    fetch(`/api/admin/support-tickets${qs}`)
      .then((r) => r.json())
      .then((j) => setTickets(j?.data?.tickets || []));
  }, [status]);

  return (
    <div className="table-area">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h5 className="title mb-0">Support Tickets</h5>
        <div className="btn-group">
          {["all", "pending", "active", "solved"].map((s) => (
            <button
              key={s}
              type="button"
              className={`btn btn-sm ${status === s ? "btn--base text-white" : "btn-outline-secondary"}`}
              onClick={() => setStatus(s)}
            >
              {s.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="table-responsive">
        <table className="custom-table">
          <thead>
            <tr><th>Ticket ID</th><th>User / Hospital</th><th>Email</th><th>Subject</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            {tickets.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-4">No support tickets found.</td></tr>
            ) : (
              tickets.map((t) => {
                const badge = getTicketStatusInfo(t.status);
                return (
                  <tr key={t._id}>
                    <td>#{t.token}</td>
                    <td>{t.name}</td>
                    <td>{t.email}</td>
                    <td>{t.subject}</td>
                    <td><span className={badge.class}>{badge.value}</span></td>
                    <td>
                      <Link href={`/admin/support-ticket/${t.token}`} className="btn btn-sm btn-primary">
                        Open Chat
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
  );
}

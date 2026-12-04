"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getTicketStatusInfo } from "@/lib/constants";

interface TicketRow {
  _id: string;
  token: string;
  subject: string;
  desc?: string;
  status: number;
  updatedAt: string;
}

export default function HospitalSupportIndexPage() {
  const [tickets, setTickets] = useState<TicketRow[]>([]);

  useEffect(() => {
    fetch("/api/hospitals/support-tickets")
      .then((r) => r.json())
      .then((j) => setTickets(j?.data?.tickets || []));
  }, []);

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <div className="dashboard-header-wrapper">
          <h4 className="title">Support Tickets</h4>
          <div className="dashboard-btn-wrapper">
            <div className="dashboard-btn">
              <Link href="/hospitals/support-ticket/create" className="btn--base">
                <i className="las la-plus me-1" /> Add New
              </Link>
            </div>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-striped custom-table">
            <thead>
              <tr>
                <th>Ticket ID</th>
                <th>Subject</th>
                <th>Message</th>
                <th>Status</th>
                <th>Last Reply</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4">
                    <div className="alert alert-primary w-100 text-center mb-0">
                      No Record Found!
                    </div>
                  </td>
                </tr>
              ) : (
                tickets.map((t) => {
                  const badge = getTicketStatusInfo(t.status);
                  return (
                    <tr key={t._id}>
                      <td>#{t.token}</td>
                      <td>
                        <span className="text--info">{t.subject}</span>
                      </td>
                      <td>{(t.desc || "").slice(0, 45)}</td>
                      <td>
                        <span className={badge.class}>{badge.value}</span>
                      </td>
                      <td>{new Date(t.updatedAt).toLocaleString()}</td>
                      <td>
                        <Link
                          href={`/hospitals/support-ticket/${t.token}`}
                          className="btn--base btn-icon"
                        >
                          <i className="las la-comment" />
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
  );
}

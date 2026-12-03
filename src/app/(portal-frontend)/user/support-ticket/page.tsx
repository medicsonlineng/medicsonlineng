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

export default function UserSupportTicketIndexPage() {
  const [tickets, setTickets] = useState<TicketRow[]>([]);

  useEffect(() => {
    fetch("/api/user/support-tickets")
      .then((r) => r.json())
      .then((j) => setTickets(j?.data?.tickets || []));
  }, []);

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h4 className="title mb-0">Support Tickets</h4>
          <Link href="/user/support-ticket/create" className="btn--base">
            + Add New
          </Link>
        </div>
        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Ticket ID</th>
                <th>Subject</th>
                <th>Message</th>
                <th>Status</th>
                <th>Last Reply</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4">
                    No support tickets found.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => {
                  const badge = getTicketStatusInfo(t.status);
                  return (
                    <tr key={t._id}>
                      <td>#{t.token}</td>
                      <td>{t.subject}</td>
                      <td>{(t.desc || "").slice(0, 45)}</td>
                      <td><span className={badge.class}>{badge.value}</span></td>
                      <td>{new Date(t.updatedAt).toLocaleString()}</td>
                      <td>
                        <Link
                          href={`/user/support-ticket/${t.token}`}
                          className="btn--base"
                          style={{ padding: "5px 12px", fontSize: "12px" }}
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

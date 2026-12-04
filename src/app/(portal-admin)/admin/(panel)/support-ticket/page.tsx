"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import ConfirmModal from "@/components/shared/ConfirmModal";
import { useI18n } from "@/components/shared/I18nContext";
import { getTicketStatusInfo, SupportTicketConst } from "@/lib/constants";

interface TicketRow {
  _id: string;
  token: string;
  name: string;
  email: string;
  subject: string;
  desc?: string;
  status: number;
  user_id?: { _id?: string; username?: string } | null;
  hospital_id?: { _id?: string; username?: string; hospital_name?: string } | null;
  updatedAt: string;
}

interface TicketCounts {
  pending: number;
  active: number;
  solved: number;
  all: number;
}

function AdminSupportTicketsInner() {
  const router = useRouter();
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const sParam = searchParams.get("status");
  const initialStatus = sParam === "pending" || sParam === "active" || sParam === "solved" ? sParam : "all";
  const [status, setStatus] = useState(initialStatus);
  const [search, setSearch] = useState("");
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [counts, setCounts] = useState<TicketCounts>({ pending: 0, active: 0, solved: 0, all: 0 });
  const [solveTarget, setSolveTarget] = useState<TicketRow | null>(null);
  const [solving, setSolving] = useState(false);

  useEffect(() => {
    setStatus(initialStatus);
  }, [initialStatus]);

  const load = useCallback(async () => {
    const qs = status === "all" ? "" : `?status=${status}`;
    const res = await fetch(`/api/admin/support-tickets${qs}`, { cache: "no-store" });
    const j = await res.json();
    setTickets(j?.data?.tickets || []);
    if (j?.data?.counts) setCounts(j.data.counts);
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSolveTicket = async () => {
    if (!solveTarget) return;
    setSolving(true);
    try {
      const res = await fetch("/api/admin/support-tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "solve", token: solveTarget.token }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not solve support ticket."));
        return;
      }
      toast.success(t("Support ticket marked as solved!"));
      setSolveTarget(null);
      await load();
      router.refresh();
    } finally {
      setSolving(false);
    }
  };

  const filteredTickets = tickets.filter((tk) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      tk.token?.toLowerCase().includes(q) ||
      tk.name?.toLowerCase().includes(q) ||
      tk.email?.toLowerCase().includes(q) ||
      tk.subject?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="dashboard-item-area mb-4">
        <div className="row mb-15-none">
          {[
            { key: "pending", label: t("Pending Tickets"), value: counts.pending, icon: "las la-hourglass-half", color: "#ff9f43" },
            { key: "active", label: t("Active Tickets"), value: counts.active, icon: "las la-comments", color: "#1e9ff2" },
            { key: "solved", label: t("Solved Tickets"), value: counts.solved, icon: "las la-check-circle", color: "#28c76f" },
            { key: "all", label: t("All Tickets"), value: counts.all, icon: "las la-ticket-alt", color: "#7367f0" },
          ].map((c) => (
            <div key={c.key} className="col-xxl-3 col-xl-3 col-lg-6 col-md-6 col-sm-6 mb-15">
              <div
                className="dashbord-item"
                role="button"
                tabIndex={0}
                style={{ cursor: "pointer" }}
                onClick={() => setStatus(c.key)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setStatus(c.key);
                }}
              >
                <div className="dashboard-content">
                  <span className="sub-title">{c.label}</span>
                  <h3 className="title">{c.value}</h3>
                </div>
                <div className="dashboard-icon" style={{ background: c.color, color: "#fff" }}>
                  <i className={c.icon} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="table-area">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h5 className="title mb-0">{t("Support Tickets")}</h5>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <input
              type="text"
              className="form--control"
              style={{ width: "220px" }}
              placeholder={t("Search ticket ID, name, subject...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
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
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t("Ticket ID")}</th>
                <th>{t("User / Hospital")}</th>
                <th>{t("Type")}</th>
                <th>{t("Email")}</th>
                <th>{t("Subject")}</th>
                <th>{t("Message")}</th>
                <th>{t("Status")}</th>
                <th>{t("Last Reply")}</th>
                <th>{t("Action")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-4">
                    {t("No support tickets found.")}
                  </td>
                </tr>
              ) : (
                filteredTickets.map((tk) => {
                  const badge = getTicketStatusInfo(tk.status);
                  const isHospital = Boolean(tk.hospital_id);
                  const username = tk.hospital_id?.username || tk.user_id?.username;
                  return (
                    <tr key={tk._id}>
                      <td>#{tk.token}</td>
                      <td>
                        <div className="fw-semibold">{tk.name}</div>
                        {username && <small className="text-muted">@{username}</small>}
                      </td>
                      <td>
                        <span className={`badge ${isHospital ? "bg-info" : "bg-primary"}`}>
                          {isHospital ? t("Hospital") : t("User")}
                        </span>
                      </td>
                      <td>{tk.email}</td>
                      <td>{tk.subject}</td>
                      <td>{(tk.desc || "").slice(0, 45)}{(tk.desc || "").length > 45 ? "..." : ""}</td>
                      <td><span className={badge.class}>{badge.value}</span></td>
                      <td>{new Date(tk.updatedAt).toLocaleString()}</td>
                      <td>
                        <div className="d-flex gap-1 justify-content-end">
                          <Link
                            href={`/admin/support-ticket/${tk.token}`}
                            className="btn btn-sm btn--base"
                            title={t("Open Conversation")}
                          >
                            <i className="las la-comment me-1" />
                            {t("Chat")}
                          </Link>
                          {tk.status !== SupportTicketConst.SOLVED && (
                            <button
                              type="button"
                              className="btn btn-sm btn--danger"
                              title={t("Close / Mark as Solved")}
                              onClick={() => setSolveTarget(tk)}
                            >
                              <i className="las la-check-circle me-1" />
                              {t("Solve")}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(solveTarget)}
        onOpenChange={(open) => { if (!open) setSolveTarget(null); }}
        title={t("Close Support Ticket")}
        description={
          solveTarget
            ? `${t("Are you sure you want to close ticket")} #${solveTarget.token} (${solveTarget.subject})?`
            : ""
        }
        confirmLabel={t("Solve Ticket")}
        danger={true}
        loading={solving}
        onConfirm={handleSolveTicket}
      />
    </div>
  );
}

export default function AdminSupportTicketsPage() {
  return (
    <Suspense fallback={<div className="p-4">Loading support tickets...</div>}>
      <AdminSupportTicketsInner />
    </Suspense>
  );
}

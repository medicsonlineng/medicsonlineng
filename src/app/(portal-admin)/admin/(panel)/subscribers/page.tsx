"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";
import AdminModal from "@/components/admin/AdminModal";
import RichTextEditor from "@/components/admin/RichTextEditor";
import ConfirmModal from "@/components/shared/ConfirmModal";
import PaginationBar from "@/components/shared/PaginationBar";

interface SubscriberRow {
  _id: string;
  email: string;
  createdAt: string;
}

const PAGE_SIZE = 12;

export default function AdminSubscribersPage() {
  const { t } = useI18n();
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showMail, setShowMail] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SubscriberRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = () => {
    setLoading(true);
    fetch("/api/admin/subscribers")
      .then((r) => r.json())
      .then((j) => setSubscribers(j?.data?.subscribers || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter((s) => s.email.toLowerCase().includes(q));
  }, [subscribers, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const plain = message.replace(/<[^>]*>/g, "").trim();
    if (!subject.trim() || !plain) {
      return toast.error(t("Subject and message are required."));
    }
    setSending(true);
    try {
      const res = await fetch("/api/admin/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "send-mail", subject: subject.trim(), message }),
      });
      const json = await res.json();
      if (!res.ok) return toast.error(json?.message?.error?.[0] || t("Failed to send."));
      toast.success(json?.message?.success?.[0] || t("Broadcast sent!"));
      setSubject("");
      setMessage("");
      setShowMail(false);
    } finally {
      setSending(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "delete", id: deleteTarget._id }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Delete failed."));
        return;
      }
      toast.success(json?.message?.success?.[0] || t("Subscriber removed."));
      setDeleteTarget(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="table-area">
      <div className="table-wrapper">
        <div className="table-header flex-wrap gap-2">
          <h5 className="title mb-0">
            {t("Subscribers")} ({subscribers.length})
          </h5>
          <div className="table-btn-area d-flex flex-wrap align-items-center gap-2">
            <div className="table-search-wrapper">
              <div className="position-relative">
                <input
                  type="text"
                  className="form-control"
                  placeholder={t("Search email...")}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
                <span className="las la-search" />
              </div>
            </div>
            <button
              type="button"
              className="btn--base py-2 px-4"
              disabled={subscribers.length === 0}
              onClick={() => setShowMail(true)}
            >
              <i className="fas fa-envelope me-1" /> {t("Send Mail to All")}
            </button>
          </div>
        </div>

        <AdminModal
          open={showMail}
          onClose={() => setShowMail(false)}
          title={`${t("Send Email to Subscribers")} (${subscribers.length})`}
          size="lg"
        >
          <form onSubmit={sendBroadcast}>
            <div className="mb-3">
              <label className="small fw-bold mb-1">{t("Subject")} *</label>
              <input
                className="form--control"
                required
                placeholder={t("Write Subject...")}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div className="mb-3">
              <label className="small fw-bold mb-1">{t("Message")} *</label>
              <RichTextEditor
                value={message}
                onChange={setMessage}
                placeholder={t("Write your announcement...")}
                minHeight={220}
              />
            </div>
            <div className="d-flex justify-content-end gap-2 pt-3 border-top">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setShowMail(false)}
              >
                {t("Cancel")}
              </button>
              <button type="submit" className="btn--base" disabled={sending}>
                {sending ? t("Sending...") : t("Send Mail")}
              </button>
            </div>
          </form>
        </AdminModal>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{t("Email")}</th>
                <th>{t("Subscribed At")}</th>
                <th>{t("Action")}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="text-center py-4 text-muted">
                    {t("Loading...")}
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-4 text-muted">
                    {t("No Record Found!")}
                  </td>
                </tr>
              ) : (
                pageItems.map((s, idx) => (
                  <tr key={s._id}>
                    <td>{(safePage - 1) * PAGE_SIZE + idx + 1}</td>
                    <td>{s.email}</td>
                    <td>{new Date(s.createdAt).toLocaleString()}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn--danger"
                        title={t("Delete")}
                        onClick={() => setDeleteTarget(s)}
                      >
                        <i className="las la-trash" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={safePage}
          totalPages={totalPages}
          onPageChange={(next) => setPage(next)}
        />
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={t("Delete Subscriber")}
        description={
          deleteTarget
            ? `${t("Are you sure you want to remove")} ${deleteTarget.email}?`
            : ""
        }
        confirmLabel={t("Delete")}
        danger
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

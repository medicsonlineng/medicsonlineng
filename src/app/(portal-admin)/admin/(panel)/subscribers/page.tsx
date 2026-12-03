"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";
import AdminModal from "@/components/admin/AdminModal";

interface SubscriberRow {
  _id: string;
  email: string;
  createdAt: string;
}

export default function AdminSubscribersPage() {
  const { t } = useI18n();
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [showMail, setShowMail] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const load = () => {
    fetch("/api/admin/subscribers")
      .then((r) => r.json())
      .then((j) => setSubscribers(j?.data?.subscribers || []));
  };

  useEffect(() => {
    load();
  }, []);

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/admin/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "send-mail", subject, message }),
      });
      const json = await res.json();
      if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed to send.");
      toast.success(json?.message?.success?.[0] || "Sent!");
      setSubject("");
      setMessage("");
      setShowMail(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="table-area">
      <div className="table-wrapper">
        <div className="table-header flex-wrap gap-2">
          <h5 className="title mb-0">{t("Subscribers")}</h5>
          <div className="table-btn-area">
            <button
              type="button"
              className="btn--base py-2 px-4"
              onClick={() => setShowMail((v) => !v)}
            >
              <i className="fas fa-envelope me-1" /> Send Mail to All Subscribers
            </button>
          </div>
        </div>

        <AdminModal
          open={showMail}
          onClose={() => setShowMail(false)}
          title={`Send Email to ${subscribers.length} Subscriber(s)`}
          size="md"
        >
          <form onSubmit={sendBroadcast}>
            <div className="mb-3">
              <label className="small fw-bold mb-1">Subject *</label>
              <input
                className="form--control"
                required
                placeholder="Subject..."
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div className="mb-3">
              <label className="small fw-bold mb-1">Message *</label>
              <textarea
                className="form--control"
                required
                rows={5}
                placeholder="Write your announcement..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
            <div className="d-flex justify-content-end gap-2 pt-3 border-top">
              <button type="button" className="btn btn--secondary" onClick={() => setShowMail(false)}>
                {t("Cancel")}
              </button>
              <button type="submit" className="btn--base" disabled={sending}>
                {sending ? "Sending..." : "Send Broadcast"}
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
                <th>Subscribed At</th>
                <th>{t("Action")}</th>
              </tr>
            </thead>
            <tbody>
              {subscribers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-4 text-muted">
                    {t("No Record Found!")}
                  </td>
                </tr>
              ) : (
                subscribers.map((s, idx) => (
                  <tr key={s._id}>
                    <td>{idx + 1}</td>
                    <td>{s.email}</td>
                    <td>{new Date(s.createdAt).toLocaleString()}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn--danger"
                        onClick={async () => {
                          await fetch("/api/admin/subscribers", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ op: "delete", id: s._id }),
                          });
                          load();
                        }}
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
      </div>
    </div>
  );
}

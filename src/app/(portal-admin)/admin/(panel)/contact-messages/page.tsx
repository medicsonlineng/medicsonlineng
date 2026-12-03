"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

interface ContactRow {
  _id: string;
  name: string;
  email: string;
  message: string;
  reply: boolean;
  createdAt: string;
}

export default function AdminContactMessagesPage() {
  const [messages, setMessages] = useState<ContactRow[]>([]);
  const [replyTarget, setReplyTarget] = useState<ContactRow | null>(null);
  const [subject, setSubject] = useState("");
  const [replyBody, setReplyBody] = useState("");

  const load = () => {
    fetch("/api/admin/contact-messages")
      .then((r) => r.json())
      .then((j) => setMessages(j?.data?.messages || []));
  };

  useEffect(() => {
    load();
  }, []);

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTarget) return;
    const res = await fetch("/api/admin/contact-messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "reply", id: replyTarget._id, subject, message: replyBody }),
    });
    if (res.ok) {
      toast.success("Reply sent!");
      setReplyTarget(null);
      setSubject("");
      setReplyBody("");
      load();
    }
  };

  return (
    <div className="table-area">
      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
        <h5 className="title mb-0">Contact Messages</h5>
        <div className="d-flex gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={async () => {
                await fetch("/api/admin/contact-messages", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ op: "delete-all" }),
                });
                toast.success("All contact messages cleared.");
                load();
              }}
            >
              <i className="las la-trash me-1" /> Delete All
            </button>
          )}
          <a href="/api/admin/contact-export" className="btn--base" style={{ padding: "7px 14px", fontSize: "13px" }}>
            <i className="las la-file-excel me-1" /> Export XLSX
          </a>
        </div>
      </div>

      {replyTarget && (
        <form onSubmit={sendReply} className="p-3 mb-4 bg-light border rounded">
          <div className="d-flex justify-content-between mb-2">
            <strong>Reply to {replyTarget.name} ({replyTarget.email})</strong>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => setReplyTarget(null)}>Cancel</button>
          </div>
          <input className="form--control mb-2" required placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <textarea className="form--control mb-2" required placeholder="Reply message..." value={replyBody} onChange={(e) => setReplyBody(e.target.value)} />
          <button type="submit" className="btn--base">Send Reply</button>
        </form>
      )}

      <div className="table-responsive">
        <table className="custom-table">
          <thead>
            <tr><th>Name</th><th>Email</th><th>Message</th><th>Status</th><th>Date</th><th>Action</th></tr>
          </thead>
          <tbody>
            {messages.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-4">No contact messages yet.</td></tr>
            ) : (
              messages.map((m) => (
                <tr key={m._id}>
                  <td>{m.name}</td>
                  <td>{m.email}</td>
                  <td>{m.message}</td>
                  <td>
                    <span className={`badge ${m.reply ? "badge--success" : "badge--warning"}`}>
                      {m.reply ? "Replied" : "Pending"}
                    </span>
                  </td>
                  <td>{new Date(m.createdAt).toLocaleDateString()}</td>
                  <td>
                    <button type="button" className="btn btn-sm btn-primary me-2" onClick={() => setReplyTarget(m)}>
                      Reply
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={async () => {
                        await fetch("/api/admin/contact-messages", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ op: "delete", id: m._id }),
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
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function UserCreateSupportTicketPage() {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [desc, setDesc] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("subject", subject);
      fd.append("desc", desc);
      if (files) {
        Array.from(files).forEach((f) => fd.append("attachments", f));
      }
      const res = await fetch("/api/user/support-tickets", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Failed to create ticket.");
        return;
      }
      toast.success("Support ticket created!");
      router.push(json?.data?.redirect || "/user/support-ticket");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="custom-card p-4 bg-white rounded shadow-sm mt-10">
      <h4 className="title mb-4">Add New Support Ticket</h4>
      <form onSubmit={handleSubmit}>
        <div className="mb-3">
          <label className="form-label fw-semibold">Subject *</label>
          <input
            type="text"
            className="form--control"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Enter ticket subject"
          />
        </div>
        <div className="mb-3">
          <label className="form-label fw-semibold">Message *</label>
          <textarea
            className="form--control"
            required
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Describe your issue..."
          />
        </div>
        <div className="mb-4">
          <label className="form-label fw-semibold">Attachments (Optional)</label>
          <input
            type="file"
            className="form--control"
            multiple
            onChange={(e) => setFiles(e.target.files)}
          />
        </div>
        <button type="submit" className="btn--base w-100" disabled={loading}>
          {loading ? "Submitting..." : "Add New"}
        </button>
      </form>
    </div>
  );
}

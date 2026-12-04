"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function HospitalCreateSupportTicketPage() {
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
      if (files) Array.from(files).forEach((f) => fd.append("attachments", f));
      const res = await fetch("/api/hospitals/support-tickets", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Failed to create ticket.");
        return;
      }
      toast.success("Support ticket created!");
      router.push(json?.data?.redirect || "/hospitals/support-ticket");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="row mb-20-none">
      <div className="col-xl-12 col-lg-12 mb-20">
        <div className="custom-card mt-10">
          <div className="dashboard-header-wrapper">
            <h4 className="title">Add New Ticket</h4>
          </div>
          <div className="card-body">
            <form className="card-form" onSubmit={handleSubmit}>
              <div className="row">
                <div className="col-xl-12 col-lg-12 form-group">
                  <label>
                    Subject<span>*</span>
                  </label>
                  <input
                    className="form--control"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Enter Subject..."
                  />
                </div>
                <div className="col-xl-12 col-lg-12 form-group">
                  <label>
                    Message<span>*</span>
                  </label>
                  <textarea
                    className="form--control"
                    rows={5}
                    required
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    placeholder="Write Here..."
                  />
                </div>
                <div className="col-xl-12 col-lg-12 form-group">
                  <label>Attachments (Optional)</label>
                  <input
                    type="file"
                    className="form--control"
                    multiple
                    onChange={(e) => setFiles(e.target.files)}
                  />
                </div>
              </div>
              <div className="col-xl-12 col-lg-12">
                <button type="submit" className="btn--base w-100" disabled={loading}>
                  {loading ? "Submitting..." : "Add New"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

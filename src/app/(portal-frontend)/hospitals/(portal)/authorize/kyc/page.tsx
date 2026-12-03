"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getKycStatusInfo, GlobalConst } from "@/lib/constants";
import type { IDynamicFieldSubmission, IDynamicInputField } from "@/lib/models";

export default function HospitalKycPage() {
  const [status, setStatus] = useState<number>(0);
  const [fields, setFields] = useState<IDynamicInputField[]>([]);
  const [submitted, setSubmitted] = useState<{
    data?: IDynamicFieldSubmission[];
    reject_reason?: string | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    fetch("/api/auth/hospital/kyc-info")
      .then((r) => r.json())
      .then((j) => {
        if (!j?.data) return;
        setStatus(Number(j.data.kyc_verified ?? 0));
        setFields(j.data.fields || []);
        setSubmitted(j.data.kyc_data || null);
      });
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData(e.currentTarget);
      const res = await fetch("/api/auth/hospital/kyc-submit", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "KYC submission failed.");
        return;
      }
      toast.success("KYC documents submitted for review!");
      load();
    } finally {
      setSubmitting(false);
    }
  };

  const badge = getKycStatusInfo(status);
  const showForm = status === GlobalConst.DEFAULT || status === GlobalConst.REJECTED;

  return (
    <div className="custom-card p-4 bg-white rounded shadow-sm mt-10">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h4 className="title mb-0">Hospital KYC Verification</h4>
        <span className={badge.class}>{badge.value}</span>
      </div>

      {status === GlobalConst.REJECTED && submitted?.reject_reason && (
        <div className="alert alert-danger mb-4">
          <strong>Rejection Reason:</strong> {submitted.reject_reason}
        </div>
      )}

      {submitted?.data && submitted.data.length > 0 && (
        <div className="kyc-preview mb-4 p-3 rounded" style={{ background: "#fcfcfc", border: "1px solid #eee" }}>
          <h5 className="mb-3">Submitted KYC Information</h5>
          <div className="row g-3">
            {submitted.data.map((item) => (
              <div key={item.name} className="col-md-6">
                <strong className="d-block small text-muted">{item.label}</strong>
                {item.type === "file" && item.value ? (
                  <a
                    href={`/api/files/signed?key=${encodeURIComponent(String(item.value))}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm btn-outline-primary mt-1"
                  >
                    <i className="las la-file-image me-1" /> View Secure Document
                  </a>
                ) : (
                  <span>{String(item.value || "N/A")}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit}>
          <div className="row">
            {fields.map((f) => (
              <div key={f.name} className="col-md-6 mb-3">
                <label className="form-label fw-semibold">
                  {f.label} {f.required && "*"}
                </label>
                {f.type === "select" ? (
                  <select name={f.name} className="form--control" required={f.required}>
                    {(f.validation?.options || []).map((opt) => (
                      <option key={opt} value={opt.trim()}>
                        {opt.trim()}
                      </option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea name={f.name} className="form--control" required={f.required} />
                ) : f.type === "file" ? (
                  <input type="file" name={f.name} className="form--control" required={f.required} />
                ) : (
                  <input type="text" name={f.name} className="form--control" required={f.required} />
                )}
              </div>
            ))}
            <div className="col-12 mt-2">
              <button type="submit" className="btn--base w-100" disabled={submitting}>
                {submitting ? "Submitting..." : status === GlobalConst.REJECTED ? "Resubmit KYC" : "Verify"}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}

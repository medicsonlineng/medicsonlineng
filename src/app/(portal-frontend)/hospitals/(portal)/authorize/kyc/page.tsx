"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getKycStatusInfo, GlobalConst } from "@/lib/constants";
import type { IDynamicFieldSubmission, IDynamicInputField } from "@/lib/models";
import { useI18n } from "@/components/shared/I18nContext";

function isImagePath(val: string): boolean {
  return /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(val);
}

function sortKycFields<T extends { name?: string; label?: string; type?: string }>(items: T[]): T[] {
  const rank = (item: T) => {
    const n = String(item.name || "").toLowerCase();
    const l = String(item.label || "").toLowerCase();
    if (n === "id_type" || l === "id type" || l.includes("id type")) return 0;
    if (item.type === "select") return 1;
    if (n === "front" || l.includes("front")) return 2;
    if (n === "back" || l.includes("back")) return 3;
    return 4;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

export default function HospitalKycPage() {
  const { t } = useI18n();
  const [status, setStatus] = useState<number>(0);
  const [fields, setFields] = useState<IDynamicInputField[]>([]);
  const [submitted, setSubmitted] = useState<{
    data?: IDynamicFieldSubmission[];
    reject_reason?: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/auth/hospital/kyc-info");
      const j = await r.json();
      if (!j?.data) return;
      setStatus(Number(j.data.kyc_verified ?? 0));
      setFields(sortKycFields(j.data.fields || []));
      setSubmitted(
        j.data.kyc_data
          ? {
              ...j.data.kyc_data,
              data: sortKycFields(j.data.kyc_data.data || []),
            }
          : null
      );
    } finally {
      setLoading(false);
    }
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
        toast.error(json?.message?.error?.[0] || t("KYC submission failed."));
        return;
      }
      toast.success(t("KYC documents submitted for review!"));
      load();
    } finally {
      setSubmitting(false);
    }
  };

  const badge = getKycStatusInfo(status);
  const showForm = status === GlobalConst.DEFAULT || status === GlobalConst.REJECTED;

  return (
    <div className="row mb-20-none">
      <div className="col-xl-12 col-lg-12 mb-20">
        <div className="custom-card mt-10">
          <div className="dashboard-header-wrapper">
            <h4 className="title">{t("KYC Verification")}</h4>
            <span className={badge.class}>{badge.value}</span>
          </div>
          <div className="card-body">

      {loading ? (
        <div className="py-4 text-center text-muted">{t("Loading KYC information...")}</div>
      ) : (
        <>
          {status === GlobalConst.PENDING && (
            <div className="alert alert-warning mb-4">
              <i className="las la-clock me-1" />
              {t(
                "Your KYC documents have been submitted and are currently pending administrator review. You will be notified once verified."
              )}
            </div>
          )}

          {status === GlobalConst.APPROVED && (
            <div className="alert alert-success mb-4">
              <i className="las la-check-circle me-1" />
              {t("Your hospital KYC verification is approved. All hospital features are unlocked.")}
            </div>
          )}

          {status === GlobalConst.REJECTED && submitted?.reject_reason && (
            <div className="alert alert-danger mb-4">
              <strong>{t("Rejection Reason")}:</strong> {submitted.reject_reason}
            </div>
          )}

          {submitted?.data && submitted.data.length > 0 && (
            <div className="kyc-preview mt-10 mb-4">
              <div className="kyc-title">
                <i className="las la-exclamation-circle" />
                <h5 className="title mb-0">{t("Submitted KYC Information")}</h5>
              </div>
              <div className="kyc-preview-area">
              <div className="row g-3">
                {submitted.data.map((item) => {
                  const valStr = String(item.value || "");
                  const signedHref = `/api/files/signed?key=${encodeURIComponent(valStr)}`;
                  return (
                    <div key={item.name} className="col-md-6">
                      <strong className="d-block small text-muted mb-1">{item.label}</strong>
                      {item.type === "file" && valStr ? (
                        <div>
                          {isImagePath(valStr) && (
                            <a href={signedHref} target="_blank" rel="noreferrer" className="d-block mb-2">
                              <img
                                src={signedHref}
                                alt={item.label}
                                style={{
                                  maxWidth: "180px",
                                  maxHeight: "120px",
                                  objectFit: "cover",
                                  borderRadius: "8px",
                                  border: "1px solid #ddd",
                                }}
                              />
                            </a>
                          )}
                          <a
                            href={signedHref}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-sm btn-outline-primary"
                          >
                            <i className="las la-file-alt me-1" />
                            {t("View Secure Document")}
                          </a>
                        </div>
                      ) : (
                        <span>{valStr || "N/A"}</span>
                      )}
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
          )}

          {showForm && (
            <form className="card-form" onSubmit={handleSubmit}>
              <div className="row">
                {fields.map((f) => {
                  const mimes = Array.isArray(f.validation?.mimes) ? f.validation.mimes : [];
                  const acceptAttr =
                    mimes.length > 0
                      ? mimes.map((m) => `.${m.replace(/^\./, "")}`).join(",")
                      : ".png,.jpg,.jpeg,.webp,.pdf";
                  const isTopFullWidth =
                    f.name?.toLowerCase() === "id_type" ||
                    f.label?.toLowerCase().includes("id type") ||
                    f.type === "select";
                  return (
                    <div key={f.name} className={`${isTopFullWidth ? "col-12" : "col-md-6"} mb-3`}>
                      <label className="form-label fw-semibold">
                        {f.label} {f.required && <span className="text-danger">*</span>}
                      </label>
                      {f.type === "select" ? (
                        <select
                          name={f.name}
                          className="form--control"
                          required={f.required}
                          defaultValue=""
                        >
                          <option value="" disabled>
                            {t("Choose One")}
                          </option>
                          {(f.validation?.options || []).map((opt) => (
                            <option key={opt} value={opt.trim()}>
                              {opt.trim()}
                            </option>
                          ))}
                        </select>
                      ) : f.type === "textarea" ? (
                        <textarea
                          name={f.name}
                          className="form--control"
                          required={f.required}
                          minLength={f.validation?.min != null && f.validation.min !== "" ? Number(f.validation.min) : undefined}
                          maxLength={f.validation?.max != null && f.validation.max !== "" ? Number(f.validation.max) : undefined}
                        />
                      ) : f.type === "file" ? (
                        <>
                          <input
                            type="file"
                            name={f.name}
                            accept={acceptAttr}
                            className="form--control"
                            required={f.required}
                          />
                          <small className="text-muted">
                            {t("Allowed")}: {mimes.length > 0 ? mimes.join(", ") : "png, jpg, jpeg, webp, pdf"}
                            {f.validation?.max ? ` · Max ${f.validation.max}MB` : ""}
                          </small>
                        </>
                      ) : (
                        <input
                          type="text"
                          name={f.name}
                          className="form--control"
                          required={f.required}
                          minLength={f.validation?.min != null && f.validation.min !== "" ? Number(f.validation.min) : undefined}
                          maxLength={f.validation?.max != null && f.validation.max !== "" ? Number(f.validation.max) : undefined}
                        />
                      )}
                    </div>
                  );
                })}
                <div className="col-12 mt-2">
                  <button type="submit" className="btn--base w-100" disabled={submitting}>
                    {submitting
                      ? t("Submitting...")
                      : status === GlobalConst.REJECTED
                      ? t("Resubmit KYC")
                      : t("Verify")}
                  </button>
                </div>
              </div>
            </form>
          )}
        </>
      )}
          </div>
        </div>
      </div>
    </div>
  );
}

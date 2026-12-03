"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { IDynamicInputField } from "@/lib/models";

export default function WithdrawInstructionClient({
  token,
  gatewayName,
  instructionsHtml,
  fields,
}: {
  token: string;
  gatewayName: string;
  instructionsHtml: string;
  fields: IDynamicInputField[];
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fd = new FormData(e.currentTarget);
      fd.append("token", token);
      const res = await fetch("/api/hospitals/withdraw-instruction", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Submission failed.");
        return;
      }
      toast.success("Withdrawal request submitted!");
      router.push("/hospitals/withdraw-money");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="dashboard-area mt-10">
      <div className="row justify-content-center mb-30-none">
        <div className="col-lg-8 mb-30">
          <div className="dash-payment-item-wrapper">
            <div className="dash-payment-item active">
              <div className="dash-payment-title-area">
                <span className="dash-payment-badge">!</span>
                <h5 className="title">{gatewayName} Withdrawal Instructions</h5>
              </div>
              <div className="dash-payment-body">
                {instructionsHtml && (
                  <div
                    className="mb-4 p-3 rounded"
                    style={{ background: "#f8f9fa" }}
                    dangerouslySetInnerHTML={{ __html: instructionsHtml }}
                  />
                )}
                <form className="card-form" onSubmit={handleSubmit}>
                  <div className="row">
                    {fields.map((f) => (
                      <div key={f.name} className="col-lg-12 form-group">
                        <label>
                          {f.label} {f.required && <span>*</span>}
                        </label>
                        {f.type === "textarea" ? (
                          <textarea name={f.name} className="form--control" required={f.required} />
                        ) : f.type === "select" ? (
                          <select name={f.name} className="form--control" required={f.required}>
                            {(f.validation?.options || []).map((opt) => (
                              <option key={opt} value={opt.trim()}>
                                {opt.trim()}
                              </option>
                            ))}
                          </select>
                        ) : f.type === "file" ? (
                          <input type="file" name={f.name} className="form--control" required={f.required} />
                        ) : (
                          <input type="text" name={f.name} className="form--control" required={f.required} />
                        )}
                      </div>
                    ))}
                    <div className="col-xl-12 col-lg-12">
                      <button type="submit" className="btn--base w-100" disabled={submitting}>
                        {submitting ? "Submitting..." : "Submit"}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

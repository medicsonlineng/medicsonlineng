"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";

export default function HomeServicePreviewClient({
  uuid,
  rows,
}: {
  uuid: string;
  rows: Array<[string, string]>;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [submitting, setSubmitting] = useState(false);

  const confirm = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/home-service", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uuid }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not confirm booking."));
        return;
      }
      toast.success(t("Home service confirmed!"));
      router.push(json?.data?.redirect || "/user/service-booking");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="appointment-preview ptb-80">
      <div className="container">
        <div className="row justify-content-center mb-30-none">
          <div className="col-xl-8 col-lg-8 col-md-12 mb-30">
            <div className="booking-area">
              <div className="content pt-0">
                <h3 className="title">
                  <i className="fas fa-info-circle text--base mb-20" /> {t("Appointment Preview")}
                </h3>
                <div className="list-wrapper">
                  {rows.map(([label, val]) => (
                    <div key={label} className="preview-area">
                      <div className="preview-item">
                        <p>{label} :</p>
                      </div>
                      <div className="preview-details">
                        <p>{val}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="btn-area mt-30">
                  <button
                    type="button"
                    className="btn--base w-100"
                    disabled={submitting}
                    onClick={confirm}
                  >
                    {submitting ? t("Confirming...") : t("Confirm Appointment")}{" "}
                    <i className="fas fa-check-circle ms-1" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

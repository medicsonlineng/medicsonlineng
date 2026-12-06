"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";

export interface AppliedCouponInfo {
  code: string;
  title: string;
  discountAmount: number;
  finalPayable: number;
}

export default function PromoCouponField({
  scope,
  subtotal,
  totalCharge = 0,
  currencyCode,
  applied,
  onApply,
  onClear,
}: {
  scope: "doctor" | "home-service" | "health-package";
  subtotal: number;
  totalCharge?: number;
  currencyCode: string;
  applied: AppliedCouponInfo | null;
  onApply: (info: AppliedCouponInfo) => void;
  onClear: () => void;
}) {
  const { t } = useI18n();
  const [inputCode, setInputCode] = useState(applied?.code || "");
  const [loading, setLoading] = useState(false);

  const handleApply = async () => {
    const clean = inputCode.trim().toUpperCase();
    if (!clean) {
      toast.error(t("Please enter a promo code."));
      return;
    }
    if (subtotal <= 0) {
      toast.error(t("Please select a service before applying a promo code."));
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/coupons/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: clean,
          subtotal,
          total_charge: totalCharge,
          scope,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.data?.valid) {
        toast.error(json?.message?.error?.[0] || t("Invalid promo code."));
        return;
      }
      onApply({
        code: json.data.code,
        title: json.data.title || json.data.code,
        discountAmount: Number(json.data.discountAmount || 0),
        finalPayable: Number(json.data.finalPayable || subtotal + totalCharge),
      });
      toast.success(
        `${t("Promo code applied")} (-${Number(json.data.discountAmount || 0).toFixed(2)} ${currencyCode})`
      );
    } catch {
      toast.error(t("Could not verify promo code. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="p-3 rounded mb-2"
      style={{
        background: "#F8FAFC",
        border: "1px dashed #CBD5E1",
      }}
    >
      <label className="mb-2 d-flex align-items-center justify-content-between">
        <span>
          <i className="fas fa-tag text--base me-1" /> {t("Promo / Coupon Code")}{" "}
          <small className="text--warning">{t("Optional")}</small>
        </span>
        {applied && (
          <button
            type="button"
            className="btn btn-link btn-sm p-0 text-danger text-decoration-none"
            onClick={() => {
              setInputCode("");
              onClear();
            }}
          >
            <i className="fas fa-times me-1" />
            {t("Remove")}
          </button>
        )}
      </label>

      <div className="d-flex gap-2">
        <input
          type="text"
          className="form--control text-uppercase"
          placeholder={t("Enter promo code (e.g. WELCOME10)")}
          value={inputCode}
          disabled={Boolean(applied)}
          onChange={(e) => setInputCode(e.target.value.toUpperCase())}
        />
        <button
          type="button"
          className="btn--base small flex-shrink-0"
          style={{ minWidth: 110 }}
          disabled={loading || Boolean(applied) || !inputCode.trim()}
          onClick={handleApply}
        >
          {loading ? t("Checking...") : applied ? t("Applied") : t("Apply")}
        </button>
      </div>

      {applied && (
        <div className="mt-2 small text-success fw-semibold">
          <i className="fas fa-check-circle me-1" />
          {applied.code}: -{applied.discountAmount.toFixed(2)} {currencyCode} {t("discount applied")}
        </div>
      )}
    </div>
  );
}

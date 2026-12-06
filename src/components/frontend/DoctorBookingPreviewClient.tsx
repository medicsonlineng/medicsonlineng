"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";

interface GatewayOption {
  _id: string;
  name: string;
  alias: string;
  imageUrl: string;
  currencies: Array<{
    _id: string;
    alias: string;
    name: string;
    currency_code: string;
    rate: number;
  }>;
}

export default function DoctorBookingPreviewClient({
  uuid,
  summary,
  gateways,
  currencyCode,
}: {
  uuid: string;
  summary: {
    doctorName: string;
    specialty: string;
    scheduleText: string;
    patientName: string;
    mobile: string;
    email: string;
    fees: number;
    charge: number;
    couponCode?: string;
    discountAmount?: number;
    payable: number;
  };
  gateways: GatewayOption[];
  currencyCode: string;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "online">("cash");
  const [selectedGatewayId, setSelectedGatewayId] = useState<string>("");
  const [selectedCurrencyAlias, setSelectedCurrencyAlias] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const activeGateway = gateways.find((g) => g._id === selectedGatewayId);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentMethod === "online" && !selectedCurrencyAlias) {
      toast.error(t("Please select an online payment gateway and currency."));
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uuid,
          payment_method: paymentMethod,
          gateway_currency: selectedCurrencyAlias,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not confirm booking."));
        return;
      }
      if (paymentMethod === "online" && json?.data?.redirectUrl) {
        window.location.href = json.data.redirectUrl;
        return;
      }
      toast.success(t("Appointment confirmed!"));
      router.push(json?.data?.redirect || "/user/my-booking");
    } finally {
      setSubmitting(false);
    }
  };

  const rows = [
    [t("Doctor Name"), summary.doctorName],
    [t("Speciality"), summary.specialty],
    [t("Schedule"), summary.scheduleText],
    [t("Patient Name"), summary.patientName],
    [t("Mobile"), summary.mobile],
    [t("Email"), summary.email],
    [t("Doctor Fees"), `${summary.fees.toFixed(2)} ${currencyCode}`],
    [t("Fees & Charges"), `${summary.charge.toFixed(2)} ${currencyCode}`],
    ...(Number(summary.discountAmount || 0) > 0
      ? [
          [
            `${t("Promo Discount")}${summary.couponCode ? ` (${summary.couponCode})` : ""}`,
            `-${Number(summary.discountAmount || 0).toFixed(2)} ${currencyCode}`,
          ] as [string, string],
        ]
      : []),
    [t("Payable Amount"), `${summary.payable.toFixed(2)} ${currencyCode}`],
  ];

  return (
    <section className="appointment-preview ptb-80">
      <div className="container">
        <form onSubmit={handleConfirm}>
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
                </div>

                <div className="payment-type-select">
                  <h4 className="title">
                    <i className="fas fa-spinner text--base" /> {t("Select Payment Method")}
                  </h4>
                  <div className="select-payment-option pt-10">
                    <div className="form-check">
                      <input
                        className="form-check-input"
                        type="radio"
                        name="flexRadioDefault"
                        id="flexRadioDefault1"
                        checked={paymentMethod === "cash"}
                        onChange={() => setPaymentMethod("cash")}
                      />
                      <label className="form-check-label" htmlFor="flexRadioDefault1">
                        {t("Cash Payment")}
                      </label>
                    </div>
                    <div className="form-check">
                      <input
                        className="form-check-input"
                        type="radio"
                        name="flexRadioDefault"
                        id="flexRadioDefault2"
                        checked={paymentMethod === "online"}
                        onChange={() => setPaymentMethod("online")}
                      />
                      <label className="form-check-label" htmlFor="flexRadioDefault2">
                        {t("Online Payment")}
                      </label>
                    </div>
                  </div>
                </div>

                {paymentMethod === "online" && (
                  <div className="payment-page-section">
                    {gateways.length === 0 ? (
                      <div className="alert alert-warning mt-3 mb-0">
                        {t("No online payment gateways are currently active. Please use Cash Payment.")}
                      </div>
                    ) : (
                      <div className="payment-type pt-20">
                        <div className="select-payment-area">
                          <div className="radio-wrapper pt-2">
                            {gateways.map((gw) => (
                              <div key={gw._id} className="radio-item">
                                <input
                                  type="radio"
                                  id={`level-${gw._id}`}
                                  className="hide-input"
                                  name="radio-group"
                                  checked={selectedGatewayId === gw._id}
                                  onChange={() => {
                                    setSelectedGatewayId(gw._id);
                                    setSelectedCurrencyAlias(gw.currencies[0]?.alias || "");
                                  }}
                                />
                                <label htmlFor={`level-${gw._id}`}>
                                  <img src={gw.imageUrl} alt={gw.name} />
                                  {gw.name}
                                </label>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {activeGateway && (
                      <div id="currency-section" className="pt-4">
                        <h4 className="title">
                          <i className="fas fa-spinner text--base" /> {t("Select Payment Currency")}
                        </h4>
                        <select
                          className="form--control"
                          value={selectedCurrencyAlias}
                          onChange={(e) => setSelectedCurrencyAlias(e.target.value)}
                        >
                          {activeGateway.currencies.map((c) => (
                            <option key={c._id} value={c.alias}>
                              {c.name} ({(summary.payable * c.rate).toFixed(2)} {c.currency_code})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                <div className="btn-area mt-30">
                  <button type="submit" className="btn--base w-100" disabled={submitting}>
                    {submitting ? t("Confirming...") : t("Confirm Appointment")}{" "}
                    <i className="fas fa-check-circle ms-1" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}

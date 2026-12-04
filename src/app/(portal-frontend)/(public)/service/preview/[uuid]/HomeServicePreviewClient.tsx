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

export default function HomeServicePreviewClient({
  uuid,
  rows,
  payable = 0,
  gateways = [],
}: {
  uuid: string;
  rows: Array<[string, string]>;
  payable?: number;
  gateways?: GatewayOption[];
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "online">("cash");
  const [selectedGatewayId, setSelectedGatewayId] = useState<string>("");
  const [selectedCurrencyAlias, setSelectedCurrencyAlias] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const activeGateway = gateways.find((g) => g._id === selectedGatewayId);

  const confirm = async () => {
    if (paymentMethod === "online" && !selectedCurrencyAlias) {
      toast.error(t("Please select an online payment gateway and currency."));
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/home-service", {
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

                {gateways.length > 0 && (
                  <div className="payment-type-select mt-20">
                    <h4 className="title">
                      <i className="fas fa-spinner text--base" /> {t("Select Payment Method")}
                    </h4>
                    <div className="select-payment-option pt-10">
                      <div className="form-check">
                        <input
                          className="form-check-input"
                          type="radio"
                          name="hsPaymentMethod"
                          id="hsPayCash"
                          checked={paymentMethod === "cash"}
                          onChange={() => setPaymentMethod("cash")}
                        />
                        <label className="form-check-label" htmlFor="hsPayCash">
                          {t("Cash on Visit")}
                        </label>
                      </div>
                      <div className="form-check">
                        <input
                          className="form-check-input"
                          type="radio"
                          name="hsPaymentMethod"
                          id="hsPayOnline"
                          checked={paymentMethod === "online"}
                          onChange={() => setPaymentMethod("online")}
                        />
                        <label className="form-check-label" htmlFor="hsPayOnline">
                          {t("Online Payment")}
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {paymentMethod === "online" && gateways.length > 0 && (
                  <div className="payment-page-section">
                    <div className="payment-type pt-20">
                      <div className="select-payment-area">
                        <div className="radio-wrapper pt-2">
                          {gateways.map((gw) => (
                            <div key={gw._id} className="radio-item">
                              <input
                                type="radio"
                                id={`hs-gw-${gw._id}`}
                                className="hide-input"
                                name="hsGatewayRadio"
                                checked={selectedGatewayId === gw._id}
                                onChange={() => {
                                  setSelectedGatewayId(gw._id);
                                  setSelectedCurrencyAlias(gw.currencies[0]?.alias || "");
                                }}
                              />
                              <label htmlFor={`hs-gw-${gw._id}`}>
                                <img src={gw.imageUrl} alt={gw.name} />
                                {gw.name}
                              </label>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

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
                              {c.name} ({(payable * c.rate).toFixed(2)} {c.currency_code})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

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

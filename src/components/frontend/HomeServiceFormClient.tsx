"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";
import PromoCouponField, { type AppliedCouponInfo } from "@/components/frontend/PromoCouponField";
import {
  FamilyMemberQuickPicker,
  SavedAddressQuickPicker,
  type QuickFamilyMember,
  type QuickSavedAddress,
} from "@/components/frontend/QuickFillPickers";

interface HomeServiceInvestigation {
  _id: string;
  name: string;
  regular_price: number;
  offer_price?: number | null;
}

export default function HomeServiceFormClient({
  hospitals,
  initialHospitalId = "",
  userEmail,
  userDefaults,
  familyMembers = [],
  savedAddresses = [],
  contactInfo,
  currencyCode,
}: {
  hospitals: Array<{ _id: string; hospital_name: string }>;
  initialHospitalId?: string;
  userEmail: string;
  userDefaults?: { name: string; phone?: string };
  familyMembers?: QuickFamilyMember[];
  savedAddresses?: QuickSavedAddress[];
  contactInfo: { address: string; email: string; phone: string };
  currencyCode: string;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [shift, setShift] = useState("morning");
  const [name, setName] = useState("");
  const [gender, setGender] = useState("male");
  const [age, setAge] = useState("");
  const [ageType, setAgeType] = useState("year");
  const [number, setNumber] = useState("");
  const [address, setAddress] = useState("");
  const [hospitalId, setHospitalId] = useState("");
  const [investigations, setInvestigations] = useState<HomeServiceInvestigation[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loadingInvs, setLoadingInvs] = useState(false);
  const [message, setMessage] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedSubtotal = investigations
    .filter((inv) => selectedIds.includes(inv._id))
    .reduce(
      (sum, inv) =>
        sum +
        (inv.offer_price != null && Number(inv.offer_price) > 0
          ? Number(inv.offer_price)
          : Number(inv.regular_price || 0)),
      0
    );

  const handleHospitalChange = async (id: string) => {
    setHospitalId(id);
    setSelectedIds([]);
    if (!id) {
      setInvestigations([]);
      return;
    }
    setLoadingInvs(true);
    try {
      const res = await fetch(`/api/home-service?hospital_id=${id}`);
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to load home services."));
        setInvestigations([]);
        return;
      }
      setInvestigations(json?.data?.investigations || []);
    } catch {
      toast.error(t("Network error while loading home services."));
      setInvestigations([]);
    } finally {
      setLoadingInvs(false);
    }
  };

  useEffect(() => {
    if (initialHospitalId && hospitals.some((h) => h._id === initialHospitalId)) {
      void handleHospitalChange(initialHospitalId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHospitalId]);

  const toggleInv = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hospitalId || selectedIds.length === 0) {
      toast.error(t("Please choose a hospital and at least one home service."));
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/home-service", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hospital_id: hospitalId,
          name,
          gender,
          age,
          age_type: ageType,
          number,
          email: userEmail,
          address,
          date,
          time,
          shift,
          investigations: selectedIds,
          message,
          coupon_code: appliedCoupon?.code || "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not submit booking."));
        return;
      }
      router.push(json.data.redirect);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="home-service-section ptb-80">
      <div className="container">
        <form onSubmit={handleSubmit} className="doc-form mt-20">
          <div className="row mb-30-none">
            <div className="col-lg-5 mb-30">
              <div className="booking-area">
                <div className="title-area mb-30">
                  <h4 className="title text-center">
                    {t("SERVICE")} <span className="text--base">{t("AT YOUR DOORSTEP")}</span>
                  </h4>
                  <p>
                    {t(
                      "No more waiting rooms, no more long commutes, and no more hassle. Book diagnostic tests and have a qualified healthcare professional visit you at your preferred location and time."
                    )}
                  </p>
                </div>
                <div className="content pt-0">
                  <div className="list-wrapper">
                    <ul className="list">
                      <li>
                        {t("Address")}: <span className="text--base">{contactInfo.address}</span>
                      </li>
                      <li>
                        {t("Contact")}: <span className="text--base text-lowercase">{contactInfo.email}</span>
                      </li>
                    </ul>
                  </div>
                  <div className="list-wrapper pt-20">
                    <h4 className="title text--base">
                      <i className="fas fa-history" /> {t("Schedule")}
                    </h4>
                    <div className="row">
                      <div className="col-xxl-6 col-xl-12 col-lg-12 col-md-6 col-sm-6 mb-10">
                        <label>{t("Schedule Date")}</label>
                        <input
                          type="date"
                          className="form--control"
                          required
                          min={new Date().toISOString().split("T")[0]}
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                        />
                      </div>
                      <div className="col-xxl-6 col-xl-12 col-lg-12 col-md-6 col-sm-6 mb-10">
                        <label>{t("Start time")}</label>
                        <input
                          type="time"
                          className="form--control"
                          required
                          value={time}
                          onChange={(e) => setTime(e.target.value)}
                        />
                      </div>
                      <div className="col-xxl-6 col-xl-12 col-lg-12 col-md-6 col-sm-6 mb-10">
                        <label>{t("Select Shift")}</label>
                        <select
                          className="form--control"
                          value={shift}
                          onChange={(e) => setShift(e.target.value)}
                        >
                          <option value="morning">{t("Morning Shift")}</option>
                          <option value="evening">{t("Evening Shift")}</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-lg-7 mb-30">
              <div className="booking-area fixed">
                <h3 className="title">
                  <i className="fas fa-info-circle text--base mb-20" /> {t("Appointment Form")}
                </h3>
                <FamilyMemberQuickPicker
                  members={familyMembers}
                  selfProfile={userDefaults}
                  onSelect={(m) => {
                    setName(m.name);
                    if (m.gender) setGender(m.gender);
                    if (m.age) setAge(m.age);
                    if (m.age_type) setAgeType(m.age_type.toLowerCase());
                    if (m.phone) setNumber(m.phone);
                  }}
                />
                <div className="row mb-10-none">
                  <div className="col-lg-6 col-md-6 mb-10">
                    <label>{t("Enter Name")}</label>
                    <input
                      type="text"
                      className="form--control"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t("Enter Name")}
                    />
                  </div>
                  <div className="col-lg-6 col-md-6 mb-10">
                    <label>{t("Enter Gender")}</label>
                    <select
                      className="form--control"
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                    >
                      <option value="male">{t("Male")}</option>
                      <option value="female">{t("Female")}</option>
                      <option value="other">{t("Other")}</option>
                    </select>
                  </div>
                  <div className="col-lg-6 col-md-6 mb-10 age-select">
                    <label>{t("Enter Age")}</label>
                    <div className="age-input-wrap">
                      <input
                        type="number"
                        className="form--control"
                        required
                        min={0}
                        max={150}
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        placeholder={t("Enter Age")}
                      />
                      <div className="age-type">
                        <select
                          value={ageType}
                          onChange={(e) => setAgeType(e.target.value)}
                        >
                          <option value="year">{t("Year")}</option>
                          <option value="month">{t("Month")}</option>
                          <option value="day">{t("Days")}</option>
                        </select>
                      </div>
                    </div>
                  </div>
                  <div className="col-lg-6 col-md-6 mb-10">
                    <label>{t("Mobile Number")}</label>
                    <input
                      type="tel"
                      className="form--control"
                      required
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                      placeholder={t("Enter Number")}
                    />
                  </div>
                  <div className="col-lg-12 col-md-12 mb-10">
                    <label>{t("Email Address")}</label>
                    <input type="email" className="form--control" value={userEmail} readOnly />
                  </div>
                  <div className="col-xl-12 col-lg-12 col-md-12 form-group">
                    <label>{t("Address")}</label>
                    <SavedAddressQuickPicker
                      addresses={savedAddresses}
                      onSelect={(a) => {
                        setAddress(a.formatted);
                        if (!number && a.phone) setNumber(a.phone);
                      }}
                    />
                    <input
                      type="text"
                      className="form--control"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t("Enter Address...")}
                    />
                  </div>
                  <div className="col-xl-12 col-lg-12 col-md-12 form-group">
                    <label>{t("Hospital")}</label>
                    <select
                      className="form--control"
                      value={hospitalId}
                      onChange={(e) => handleHospitalChange(e.target.value)}
                      required
                    >
                      <option value="">{t("Select Hospital")}</option>
                      {hospitals.map((h) => (
                        <option key={h._id} value={h._id}>
                          {h.hospital_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {hospitalId && (
                    <div id="service_box" className="col-xl-12 col-lg-12 col-md-12 form-group">
                      {loadingInvs ? (
                        <p className="text-muted small">{t("Loading services...")}</p>
                      ) : investigations.length === 0 ? (
                        <span id="massage" className="text--danger pb-4 d-block">
                          {t("No Home Service Available")}
                        </span>
                      ) : (
                        <div className="home-check-area custom-check-group">
                          <div className="home-check-wrapper">
                            {investigations.map((inv) => {
                              const effective =
                                inv.offer_price != null && Number(inv.offer_price) > 0
                                  ? Number(inv.offer_price)
                                  : Number(inv.regular_price || 0);
                              const checkboxId = `home_service_${inv._id}`;
                              return (
                                <div key={inv._id} className="home-check-area custom-check-group">
                                  <input
                                    type="checkbox"
                                    id={checkboxId}
                                    checked={selectedIds.includes(inv._id)}
                                    onChange={() => toggleInv(inv._id)}
                                  />
                                  <label htmlFor={checkboxId}>
                                    {inv.name} {effective.toFixed(2)} {currencyCode}
                                  </label>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="col-xl-12 col-lg-12 form-group">
                    <label>
                      {t("Message")} <span className="text--warning">{t("Optional")}</span>
                    </label>
                    <textarea
                      className="form--control"
                      placeholder={t("Write Here...")}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </div>
                  <div className="col-xl-12 col-lg-12 form-group">
                    <PromoCouponField
                      scope="home-service"
                      subtotal={selectedSubtotal}
                      currencyCode={currencyCode}
                      applied={appliedCoupon}
                      onApply={setAppliedCoupon}
                      onClear={() => setAppliedCoupon(null)}
                    />
                  </div>
                  <div className="col-lg-12 form-group">
                    <button type="submit" className="btn--base small" disabled={submitting}>
                      {submitting ? t("Submitting...") : t("Submit")} <i className="fas fa-paper-plane ms-1" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}

"use client";

import { useState } from "react";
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

interface PackageInfo {
  _id: string;
  uuid: string;
  name: string;
  title: string;
  description?: string;
  regular_price: number;
  offer_price?: number | null;
  effectivePrice: number;
  hospitalName: string;
}

export default function HealthPackageBookingClient({
  pkg,
  userDefaults,
  familyMembers = [],
  savedAddresses = [],
  charges,
  currencyCode,
}: {
  pkg: PackageInfo;
  userDefaults: { name: string; email: string; mobile: string };
  familyMembers?: QuickFamilyMember[];
  savedAddresses?: QuickSavedAddress[];
  charges: { totalCharge: number; payablePrice: number };
  currencyCode: string;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [shift, setShift] = useState("morning");
  const [name, setName] = useState(userDefaults.name);
  const [gender, setGender] = useState("male");
  const [age, setAge] = useState("");
  const [ageType, setAgeType] = useState("year");
  const [number, setNumber] = useState(userDefaults.mobile);
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/health-package-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          package_uuid: pkg.uuid,
          package_id: pkg._id,
          name,
          gender,
          age,
          age_type: ageType,
          number,
          address,
          date,
          time,
          shift,
          message,
          coupon_code: appliedCoupon?.code || "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not proceed with package booking."));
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
                  <span className="badge bg--base text-white mb-2">{t("Health Package")}</span>
                  <h4 className="title">{pkg.name}</h4>
                  <p className="mb-2">{pkg.title}</p>
                  {pkg.description && pkg.description !== pkg.title && (
                    <p className="small text-muted mb-2">{pkg.description}</p>
                  )}
                </div>

                <div className="content pt-0">
                  <div className="list-wrapper">
                    <ul className="list">
                      <li>
                        {t("Hospital Name")}: <span className="text--base">{pkg.hospitalName}</span>
                      </li>
                      <li>
                        {t("Package Price")}:{" "}
                        <span className="text--base fw-bold">
                          {pkg.effectivePrice.toFixed(2)} {currencyCode}
                        </span>
                        {pkg.offer_price != null && pkg.offer_price > 0 && (
                          <span className="price-cut ms-2">
                            {pkg.regular_price.toFixed(2)} {currencyCode}
                          </span>
                        )}
                      </li>
                      {charges.totalCharge > 0 && (
                        <li>
                          {t("Fees & Charges")}:{" "}
                          <span className="text--base">
                            {charges.totalCharge.toFixed(2)} {currencyCode}
                          </span>
                        </li>
                      )}
                      {appliedCoupon && (
                        <li>
                          {t("Promo Discount")} ({appliedCoupon.code}):{" "}
                          <span className="text-success fw-bold">
                            -{appliedCoupon.discountAmount.toFixed(2)} {currencyCode}
                          </span>
                        </li>
                      )}
                      <li>
                        {t("Total Payable")}:{" "}
                        <span className="text--base fw-bold">
                          {(appliedCoupon ? appliedCoupon.finalPayable : charges.payablePrice).toFixed(2)} {currencyCode}
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div className="list-wrapper pt-20">
                    <h4 className="title text--base">
                      <i className="fas fa-history" /> {t("Preferred Schedule")}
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
                        <label>{t("Preferred Time")}</label>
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
                          <option value="afternoon">{t("Afternoon Shift")}</option>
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
                  <i className="fas fa-info-circle text--base mb-20" />{" "}
                  {t("Health Package Booking Form")}
                </h3>
                <FamilyMemberQuickPicker
                  members={familyMembers}
                  selfProfile={{ name: userDefaults.name, phone: userDefaults.mobile }}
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
                    <label>{t("Patient Name")}</label>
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
                    <label>{t("Gender")}</label>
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
                    <label>{t("Age")}</label>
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
                    <input
                      type="email"
                      className="form--control"
                      value={userDefaults.email}
                      readOnly
                    />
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
                    <label>
                      {t("Notes / Special Requests")} <span>({t("Optional")})</span>
                    </label>
                    <textarea
                      className="form--control"
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={t("Any allergies, sample collection notes, or preferences...")}
                    />
                  </div>
                  <div className="col-xl-12 col-lg-12 col-md-12 form-group">
                    <PromoCouponField
                      scope="health-package"
                      subtotal={pkg.effectivePrice}
                      totalCharge={charges.totalCharge}
                      currencyCode={currencyCode}
                      applied={appliedCoupon}
                      onApply={setAppliedCoupon}
                      onClear={() => setAppliedCoupon(null)}
                    />
                  </div>
                  <div className="col-xl-12 col-lg-12 form-group">
                    <button type="submit" className="btn--base w-100" disabled={submitting}>
                      {submitting ? t("Proceeding...") : t("Proceed to Preview")}{" "}
                      <i className="fas fa-arrow-right ms-1" />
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

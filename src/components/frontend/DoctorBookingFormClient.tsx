"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import flatpickr from "flatpickr";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";
import PromoCouponField, { type AppliedCouponInfo } from "@/components/frontend/PromoCouponField";
import { FamilyMemberQuickPicker, type QuickFamilyMember } from "@/components/frontend/QuickFillPickers";

interface ScheduleItem {
  _id: string;
  day: number;
  from_time: string;
  to_time: string;
  max_client: number;
}

interface ExistingBookingItem {
  date: string;
  schedule_id: string;
}

interface BookingFormProps {
  doctor: {
    _id: string;
    name: string;
    title: string;
    qualification: string;
    specialty: string;
    address: string;
    fees: number;
    off_days: number[];
    imageUrl: string;
  };
  schedules: ScheduleItem[];
  existingBookings?: ExistingBookingItem[];
  userEmail: string;
  userDefaults?: { name: string; phone?: string };
  familyMembers?: QuickFamilyMember[];
  currencyCode: string;
}

export default function DoctorBookingFormClient({
  doctor,
  schedules,
  existingBookings = [],
  userEmail,
  userDefaults,
  familyMembers = [],
  currencyCode,
}: BookingFormProps) {
  const router = useRouter();
  const { t } = useI18n();
  const dateInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [gender, setGender] = useState("male");
  const [age, setAge] = useState("");
  const [ageType, setAgeType] = useState("Year");
  const [number, setNumber] = useState("");
  const [date, setDate] = useState("");
  const [daySchedules, setDaySchedules] = useState<ScheduleItem[]>([]);
  const [scheduleId, setScheduleId] = useState("");
  const [scheduleText, setScheduleText] = useState("");
  const [availableSlots, setAvailableSlots] = useState<number | null>(null);
  const [visitType, setVisitType] = useState("New");
  const [message, setMessage] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectScheduleSlot = async (matched: ScheduleItem, dateStr: string) => {
    setScheduleId(matched._id);
    setScheduleText(`${t("From")}: ${matched.from_time} - ${t("To")}: ${matched.to_time}`);

    // Instant PHP-parity slot calculation from preloaded bookings
    const preloadedBooked = existingBookings.filter(
      (b) => b.date === dateStr && b.schedule_id === matched._id
    ).length;
    const maxClients = matched.max_client || 1;
    setAvailableSlots(Math.max(maxClients - preloadedBooked, 0));

    // Refresh live availability from API so concurrent bookings are caught
    try {
      const res = await fetch(
        `/api/bookings?doctor_id=${doctor._id}&schedule_id=${matched._id}&date=${encodeURIComponent(dateStr)}`
      );
      const json = await res.json();
      if (res.ok && json?.data && typeof json.data.available_slots === "number") {
        setAvailableSlots(json.data.available_slots);
      }
    } catch {
      // Keep preloaded count if network hiccups
    }
  };

  useEffect(() => {
    if (!dateInputRef.current) return;
    const fp = flatpickr(dateInputRef.current, {
      minDate: "today",
      dateFormat: "Y-m-d",
      disableMobile: true,
      disable: [
        (dt: Date) => doctor.off_days.includes(dt.getDay()),
      ],
      onChange: async (selectedDates) => {
        if (!selectedDates || selectedDates.length === 0) return;
        const selectedDate = selectedDates[0];
        const selectedDay = selectedDate.getDay();
        const year = selectedDate.getFullYear();
        const month = String(selectedDate.getMonth() + 1).padStart(2, "0");
        const dayOfMonth = String(selectedDate.getDate()).padStart(2, "0");
        const formattedDate = `${year}-${month}-${dayOfMonth}`;
        setDate(formattedDate);

        const matchedList = schedules.filter((entry) => Number(entry.day) === selectedDay);
        setDaySchedules(matchedList);

        if (matchedList.length > 0) {
          await selectScheduleSlot(matchedList[0], formattedDate);
        } else {
          setScheduleId("");
          setScheduleText(t("No schedule available"));
          setAvailableSlots(null);
        }
      },
    });
    return () => fp.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctor._id, doctor.off_days, schedules]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !scheduleId) {
      toast.error(t("Please select an available appointment date."));
      return;
    }
    if (availableSlots !== null && availableSlots <= 0) {
      toast.error(t("No available slots"));
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doctor_id: doctor._id,
          schedule_id: scheduleId,
          name,
          gender,
          age,
          age_type: ageType,
          number,
          email: userEmail,
          date,
          visit_type: visitType,
          message,
          coupon_code: appliedCoupon?.code || "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Something went wrong! Please try again."));
        return;
      }
      router.push(json.data.redirect);
    } finally {
      setSubmitting(false);
    }
  };

  // Match PHP: hide Proceed button when selected date has 0 available slots or no schedule
  const canBook =
    !(date && !scheduleId) && !(availableSlots !== null && availableSlots <= 0);

  return (
    <section className="make-appointment ptb-60">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-lg-10">
            <div className="appointment-area">
              <h3 className="title">
                <i className="fas fa-info-circle text--base mb-20" /> {t("Make Appointment")}
              </h3>
              <div className="doctor-card">
                <div className="doctor-thumb">
                  <img src={doctor.imageUrl} alt={doctor.name} />
                </div>
                <div className="doctor-details">
                  <h4 className="title">
                    <i className="las la-user" /> {doctor.name}
                  </h4>
                  <p>
                    <strong>{doctor.title}</strong>
                  </p>
                  <p>
                    <strong>{doctor.qualification}</strong>
                  </p>
                  <p>
                    <strong>{`{ ${doctor.specialty} }`}</strong>
                  </p>
                  <p>
                    <strong>{t("Address")} :</strong> {doctor.address}
                  </p>
                  <p>
                    <strong>{t("Fees")} :</strong> {doctor.fees.toFixed(2)} {currencyCode}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="doc-form mt-20">
                <input type="hidden" name="doctor_id" value={doctor._id} />
                <input type="hidden" id="scheduleId" name="schedule_id" value={scheduleId} />

                <div className="about-details pt-10">
                  <div className="shedule-title pt-4">
                    <h4 className="title">
                      <i className="fas fa-history text--base" /> {t("Make Schedule")}
                    </h4>
                  </div>
                  <div className="shedule-area">
                    <FamilyMemberQuickPicker
                      members={familyMembers}
                      selfProfile={userDefaults}
                      onSelect={(m) => {
                        setName(m.name);
                        if (m.gender) setGender(m.gender);
                        if (m.age) setAge(m.age);
                        if (m.age_type) setAgeType(m.age_type);
                        if (m.phone) setNumber(m.phone);
                      }}
                    />
                    <div className="row mb-10-none">
                      <div className="col-lg-6 col-md-6 mb-10">
                        <label>{t("Enter Name")}</label>
                        <input
                          type="text"
                          name="name"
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
                          name="gender"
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
                            name="age"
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
                              name="age_type"
                              value={ageType}
                              onChange={(e) => setAgeType(e.target.value)}
                            >
                              <option value="Year">{t("Year")}</option>
                              <option value="Month">{t("Month")}</option>
                              <option value="Days">{t("Days")}</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="col-lg-6 col-md-6 mb-10">
                        <label>{t("Mobile Number")}</label>
                        <input
                          type="tel"
                          name="number"
                          className="form--control"
                          required
                          value={number}
                          onChange={(e) => setNumber(e.target.value)}
                          placeholder={t("Enter Number")}
                        />
                      </div>

                      <div className="col-lg-6 col-md-6 mb-10">
                        <label>{t("Email Address")}</label>
                        <input
                          type="email"
                          name="email"
                          className="form--control"
                          value={userEmail}
                          placeholder={t("Enter Email")}
                          readOnly
                        />
                      </div>

                      <div className="col-lg-6 col-md-6 mb-10">
                        <label>{t("Available Schedule Date")}</label>
                        <input
                          ref={dateInputRef}
                          type="text"
                          name="date"
                          id="datepicker"
                          className="form--control"
                          placeholder={t("Select a date to see schedule")}
                          readOnly
                        />
                        {daySchedules.length > 1 && (
                          <select
                            className="form--control mt-2"
                            value={scheduleId}
                            onChange={(e) => {
                              const picked = daySchedules.find((s) => s._id === e.target.value);
                              if (picked && date) selectScheduleSlot(picked, date);
                            }}
                          >
                            {daySchedules.map((s) => (
                              <option key={s._id} value={s._id}>
                                {`${t("From")}: ${s.from_time} - ${t("To")}: ${s.to_time}`}
                              </option>
                            ))}
                          </select>
                        )}
                        <span id="scheduleTime">
                          {scheduleText || t("Select a date to see schedule")}
                        </span>
                        {availableSlots !== null && (
                          <div
                            id="availableSlots"
                            className={availableSlots > 0 ? "text-success" : "text-danger"}
                          >
                            {availableSlots > 0
                              ? `${availableSlots} ${t("slot(s) available")}`
                              : t("No available slots")}
                          </div>
                        )}
                      </div>

                      <div className="col-lg-6 col-md-6 mb-10">
                        <label>{t("Visit Type")}</label>
                        <select
                          name="visit_type"
                          className="form--control"
                          value={visitType}
                          onChange={(e) => setVisitType(e.target.value)}
                        >
                          <option value="New">{t("New")}</option>
                          <option value="Report">{t("Report")}</option>
                          <option value="Followup">{t("Followup")}</option>
                        </select>
                      </div>

                      <div className="col-xl-12 col-lg-12 mb-10">
                        <label>
                          {t("Your Message")}{" "}
                          <small className="text--warning">{t("optional")}</small>
                        </label>
                        <textarea
                          name="message"
                          className="form--control"
                          value={message}
                          onChange={(e) => setMessage(e.target.value)}
                          placeholder={t("Write Here...")}
                        />
                      </div>

                      <div className="col-xl-12 col-lg-12 mb-10">
                        <PromoCouponField
                          scope="doctor"
                          subtotal={doctor.fees}
                          currencyCode={currencyCode}
                          applied={appliedCoupon}
                          onApply={setAppliedCoupon}
                          onClear={() => setAppliedCoupon(null)}
                        />
                      </div>
                    </div>
                  </div>

                  {canBook && (
                    <div className="appointment-footer pt-5">
                      <div className="col-lg-12 form-group pt-3">
                        <button
                          type="submit"
                          id="bookButton"
                          className="btn--base small w-100"
                          disabled={submitting}
                        >
                          {submitting ? t("Processing...") : t("Proceed Now")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

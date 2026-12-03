"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import flatpickr from "flatpickr";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";

interface ScheduleItem {
  _id: string;
  day: number;
  from_time: string;
  to_time: string;
  max_client: number;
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
  userEmail: string;
  currencyCode: string;
}

export default function DoctorBookingFormClient({
  doctor,
  schedules,
  userEmail,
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
  const [scheduleId, setScheduleId] = useState("");
  const [scheduleWindow, setScheduleWindow] = useState("");
  const [availableSlots, setAvailableSlots] = useState<number | null>(null);
  const [visitType, setVisitType] = useState("New");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!dateInputRef.current) return;
    const activeDays = new Set(schedules.map((s) => s.day));
    const fp = flatpickr(dateInputRef.current, {
      minDate: "today",
      dateFormat: "Y-m-d",
      disable: [
        (dt: Date) =>
          doctor.off_days.includes(dt.getDay()) ||
          (activeDays.size > 0 && !activeDays.has(dt.getDay())),
      ],
      onChange: async (selectedDates, dateStr) => {
        setDate(dateStr);
        if (!selectedDates[0]) return;
        const day = selectedDates[0].getDay();
        const matched = schedules.find((s) => s.day === day);
        if (!matched) {
          setScheduleId("");
          setScheduleWindow("No schedule on selected weekday");
          setAvailableSlots(0);
          return;
        }
        setScheduleId(matched._id);
        setScheduleWindow(`${matched.from_time} - ${matched.to_time}`);
        try {
          const res = await fetch(
            `/api/bookings?doctor_id=${doctor._id}&schedule_id=${matched._id}&date=${dateStr}`
          );
          const json = await res.json();
          if (res.ok && json?.data) {
            setAvailableSlots(json.data.available_slots);
          } else {
            setAvailableSlots(matched.max_client);
          }
        } catch {
          setAvailableSlots(matched.max_client);
        }
      },
    });
    return () => fp.destroy();
  }, [doctor._id, doctor.off_days, schedules]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleId || !date) {
      toast.error(t("Please select an available appointment date."));
      return;
    }
    if (availableSlots !== null && availableSlots <= 0) {
      toast.error(t("No slots available for this date."));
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
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Failed to proceed."));
        return;
      }
      router.push(json.data.redirect);
    } finally {
      setSubmitting(false);
    }
  };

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
                    <strong>{doctor.specialty}</strong>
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
                <div className="about-details pt-10">
                  <div className="shedule-title pt-4">
                    <h4 className="title">
                      <i className="fas fa-history text--base" /> {t("Make Schedule")}
                    </h4>
                  </div>
                  <div className="shedule-area">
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
                        <input
                          type="number"
                          className="form--control"
                          required
                          min={0}
                          value={age}
                          onChange={(e) => setAge(e.target.value)}
                          placeholder={t("Enter Age")}
                        />
                        <div className="age-type">
                          <select
                            className="nice-select form--control"
                            value={ageType}
                            onChange={(e) => setAgeType(e.target.value)}
                          >
                            <option value="Year">{t("Year")}</option>
                            <option value="Month">{t("Month")}</option>
                            <option value="Days">{t("Days")}</option>
                          </select>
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
                      <div className="col-lg-6 col-md-6 mb-10">
                        <label>{t("Email Address")}</label>
                        <input
                          type="email"
                          className="form--control"
                          value={userEmail}
                          readOnly
                        />
                      </div>
                      <div className="col-lg-6 col-md-6 mb-10">
                        <label>{t("Available Schedule Date")}</label>
                        <input
                          ref={dateInputRef}
                          type="text"
                          id="datepicker"
                          className="form--control"
                          placeholder={t("Select available date")}
                          required
                          readOnly
                        />
                        {scheduleWindow ? (
                          <>
                            <span id="scheduleTime">{t("Time")}: {scheduleWindow}</span>
                            {availableSlots !== null && (
                              <div id="availableSlots" className={availableSlots > 0 ? "text-success" : "text-danger"}>
                                {availableSlots > 0 ? `${availableSlots} ${t("slot(s) available")}` : t("No available slots")}
                              </div>
                            )}
                          </>
                        ) : (
                          <span id="scheduleTime">{t("Select a date to see schedule")}</span>
                        )}
                      </div>
                      <div className="col-lg-6 col-md-6 mb-10">
                        <label>{t("Visit Type")}</label>
                        <select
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
                          {t("Your Message")} <small className="text--warning">{t("optional")}</small>
                        </label>
                        <textarea
                          className="form--control"
                          value={message}
                          onChange={(e) => setMessage(e.target.value)}
                          placeholder={t("Write Here...")}
                        />
                      </div>
                    </div>
                  </div>
                  {availableSlots !== 0 && (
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

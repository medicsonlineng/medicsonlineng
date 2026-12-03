"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/components/shared/I18nContext";

export default function ContactFormClient({
  title,
  address,
  phone,
  email,
  schedules,
}: {
  title: string;
  address: string;
  phone: string;
  email: string;
  schedules: string[];
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/global", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "contact-request",
          name,
          email: senderEmail,
          message,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || "Could not send message.");
        return;
      }
      toast.success("Message sent successfully!");
      setName("");
      setSenderEmail("");
      setMessage("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <section className="contact-section pt-60">
        <div className="container">
          <div className="contact-area">
            <div className="row">
              <div className="col-xl-9 col-lg-9">
                <div className="contact-form-area">
                  <div className="contact-header pb-30">
                    <h4 className="title">{title || t("Contact")}</h4>
                  </div>
                  <form className="contact-form" onSubmit={handleSubmit}>
                    <div className="row justify-content-center mb-10-none">
                      <div className="col-xl-6 col-lg-6 col-md-6 form-group">
                        <label>
                          {t("Name")}<span>*</span>
                        </label>
                        <input
                          type="text"
                          name="name"
                          className="form--control"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder={t("Name")}
                        />
                      </div>
                      <div className="col-xl-6 col-lg-6 col-md-6 form-group">
                        <label>
                          {t("Email")}<span>*</span>
                        </label>
                        <input
                          type="email"
                          name="email"
                          className="form--control"
                          required
                          value={senderEmail}
                          onChange={(e) => setSenderEmail(e.target.value)}
                          placeholder={t("Email")}
                        />
                      </div>
                      <div className="col-xl-12 col-lg-12 form-group">
                        <label>
                          {t("Message")}<span>*</span>
                        </label>
                        <textarea
                          className="form--control"
                          name="message"
                          required
                          value={message}
                          onChange={(e) => setMessage(e.target.value)}
                          placeholder={t("Message")}
                        />
                      </div>
                      <div className="col-lg-12 form-group">
                        <button type="submit" className="btn--base" disabled={loading}>
                          {loading ? `${t("Send Message")}...` : t("Send Message")}
                        </button>
                      </div>
                    </div>
                  </form>
                  <div className="contact-system">
                    <div className="row">
                      <div className="col-lg-12">
                        <div className="contact-system-area mb-10-none">
                          <div className="contact-widget mb-10">
                            <div className="contact-item-icon">
                              <img src="/frontend/images/icon/location.gif" alt="icon" />
                            </div>
                            <div className="contact-item-content">
                              <h4 className="title">{t("Our Location")}</h4>
                              <span className="sub-title">{address}</span>
                            </div>
                          </div>
                          <div className="contact-widget mb-10">
                            <div className="contact-item-icon">
                              <img src="/frontend/images/icon/mobile.gif" alt="icon" />
                            </div>
                            <div className="contact-item-content">
                              <h4 className="title">{t("Call us on:")} {phone}</h4>
                              {schedules.map((sched, idx) => (
                                <span key={idx} className="sub-title d-block">
                                  {t("Our office hours")} {sched}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="contact-widget mb-10">
                            <div className="contact-item-icon">
                              <img src="/frontend/images/icon/email.gif" alt="icon" />
                            </div>
                            <div className="contact-item-content">
                              <h4 className="title">{t("Email us directly")}</h4>
                              <span className="sub-title">{email}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="contact-system-two">
            <div className="row">
              <div className="col-lg-12">
                <div className="contact-system-area mb-10-none">
                  <div className="contact-widget mb-10">
                    <div className="contact-item-icon">
                      <img src="/frontend/images/icon/location.gif" alt="icon" />
                    </div>
                    <div className="contact-item-content">
                      <h4 className="title">{t("Our Location")}</h4>
                      <span className="sub-title">{address}</span>
                    </div>
                  </div>
                  <div className="contact-widget mb-10">
                    <div className="contact-item-icon">
                      <img src="/frontend/images/icon/mobile.gif" alt="icon" />
                    </div>
                    <div className="contact-item-content">
                      <h4 className="title">{t("Call us on:")} {phone}</h4>
                      {schedules.map((sched, idx) => (
                        <span key={idx} className="sub-title d-block">
                          {t("Our office hours")} {sched}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="contact-widget mb-10">
                    <div className="contact-item-icon">
                      <img src="/frontend/images/icon/email.gif" alt="icon" />
                    </div>
                    <div className="contact-item-content">
                      <h4 className="title">{t("Email us directly")}</h4>
                      <span className="sub-title">{email}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="contact-section ptb-80">
        <div className="container">
          <div className="col-lg-12">
            <div className="location-map">
              <iframe
                title="Location Map"
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3070.1899657893728!2d90.42380431666383!3d23.779746865573756!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3755c7499f257eab%3A0xe6b4b9eacea70f4a!2sManama+Tower!5e0!3m2!1sen!2sbd!4v1561542597668!5m2!1sen!2sbd"
                style={{ border: 0 }}
                allowFullScreen
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

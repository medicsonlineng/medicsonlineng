"use client";

import React, { useState, useEffect, useCallback, use } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";

export default function PatientAppointmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { formatCurrency } = useApp();
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [payMethod, setPayMethod] = useState("Wallet");
  const [paying, setPaying] = useState(false);

  // Review state
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewMsg, setReviewMsg] = useState("");
  const [savingReview, setSavingReview] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/frontend/appointments?id=${id}`);
      const json = await res.json();
      if (json.status) {
        setData(json.data);
        if (json.data.review) {
          setRating(Number(json.data.review.rating || 5));
          setReviewTitle(String(json.data.review.title || ""));
          setReviewMsg(String(json.data.review.review_msg || ""));
        }
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePayRemaining = async () => {
    setPaying(true);
    try {
      const res = await fetch("/api/frontend/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pay_now", appointment_id: Number(id), payment_method: payMethod }),
      });
      const json = await res.json();
      if (!json.status) return toast.error(json.message);
      if (json.payment?.redirectUrl) {
        window.location.href = json.payment.redirectUrl;
        return;
      }
      toast.success("Payment completed!");
      load();
    } finally {
      setPaying(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSavingReview(true);
    try {
      const res = await fetch("/api/frontend/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review",
          doctor_id: data.doctor_id,
          service_id: data.service_id,
          rating,
          title: reviewTitle,
          review_msg: reviewMsg,
        }),
      });
      const json = await res.json();
      if (json.status) {
        toast.success(json.message);
        load();
      } else toast.error(json.message);
    } finally {
      setSavingReview(false);
    }
  };

  if (loading) {
    return <div className="py-5 text-center"><div className="spinner-border text-primary" /></div>;
  }
  if (!data) {
    return (
      <div className="container py-5 text-center">
        <p className="text-muted">Appointment not found.</p>
        <Link href="/appointment-list" className="btn btn-primary">Back to Appointments</Link>
      </div>
    );
  }

  const tx = (data.transaction || {}) as Record<string, unknown>;
  const clinic = (data.clinic || {}) as Record<string, unknown>;
  const service = (data.service || {}) as Record<string, unknown>;
  const doctor = (data.doctor || {}) as Record<string, unknown>;
  const encounter = (data.encounter || null) as Record<string, unknown> | null;
  const bedAllocations = (data.bed_allocations || []) as Array<Record<string, unknown>>;
  const uploadedReports = (data.uploaded_reports || []) as Array<Record<string, unknown>>;
  const isPaid = Number(tx.payment_status) === 1;
  const remaining = Math.max(0, Number(data.total_amount || 0) - Number(data.advance_paid_amount || 0));

  return (
    <div>
      <Breadcrumb
        title={`Appointment #${id}`}
        items={[{ label: "My Appointments", href: "/appointment-list" }, { label: `#${id}` }]}
      />
      <section className="section-spacing">
        <div className="container">
          <div className="row g-4">
            <div className="col-lg-8 d-flex flex-column gap-4">
              {/* Appointment Summary */}
              <div className="section-bg rounded p-4">
                <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
                  <h5 className="fw-bold mb-0">{String(service.name || "Medical Consultation")}</h5>
                  <span className="badge bg-primary text-capitalize px-3 py-2">{String(data.status)}</span>
                </div>
                <div className="row g-3 font-size-14">
                  <div className="col-sm-6">
                    <span className="text-muted d-block">Doctor</span>
                    <strong>{String(doctor.full_name || "Doctor")}</strong>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-muted d-block">Clinic</span>
                    <strong>{String(clinic.name || "")}</strong>
                    <div className="text-muted font-size-12">{String(clinic.address || "")}</div>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-muted d-block">Date &amp; Time</span>
                    <strong>{String(data.appointment_date)} at {String(data.appointment_time)}</strong>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-muted d-block">Duration</span>
                    <strong>{String(data.duration || 30)} Minutes</strong>
                  </div>
                </div>

                {Boolean(data.join_video_link) && (
                  <div className="mt-3 pt-3 border-top">
                    <a
                      href={String(data.join_video_link)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-success"
                    >
                      <i className="ph ph-video-camera me-2" /> Join Video Consultation
                    </a>
                  </div>
                )}

                {Boolean(data.appointment_extra_info) && (
                  <div className="mt-3 pt-3 border-top">
                    <small className="text-muted d-block">Medical History / Notes</small>
                    <p className="mb-0 font-size-14">{String(data.appointment_extra_info)}</p>
                  </div>
                )}

                {uploadedReports.length > 0 && (
                  <div className="mt-3 pt-3 border-top">
                    <small className="text-muted d-block mb-2">Uploaded Medical Reports</small>
                    <div className="d-flex flex-wrap gap-2">
                      {uploadedReports.map((r) => (
                        <a
                          key={Number(r.id)}
                          href={String(r.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-outline-primary"
                        >
                          <i className="ph ph-file-pdf me-1" /> {String(r.name)}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Clinical Encounter Details (SOAP, Body Charts, Medical History, Prescriptions) */}
              {encounter && (
                <div className="section-bg rounded p-4">
                  <h5 className="fw-bold mb-3">Clinical Encounter #{String(encounter.id)}</h5>

                  {Boolean(encounter.soap) && (
                    <div className="bg-body rounded p-3 mb-3">
                      <h6 className="fw-semibold text-primary">SOAP Clinical Notes</h6>
                      <div className="row g-2 font-size-14">
                        <div className="col-md-6"><strong>Subjective:</strong> {String((encounter.soap as Record<string, unknown>).subjective || "-")}</div>
                        <div className="col-md-6"><strong>Objective:</strong> {String((encounter.soap as Record<string, unknown>).objective || "-")}</div>
                        <div className="col-md-6"><strong>Assessment:</strong> {String((encounter.soap as Record<string, unknown>).assessment || "-")}</div>
                        <div className="col-md-6"><strong>Plan:</strong> {String((encounter.soap as Record<string, unknown>).plan || "-")}</div>
                      </div>
                    </div>
                  )}

                  {Array.isArray(encounter.prescriptions) && encounter.prescriptions.length > 0 && (
                    <div className="mb-3">
                      <h6 className="fw-semibold">Prescriptions</h6>
                      <div className="table-responsive">
                        <table className="table table-sm bg-body rounded">
                          <thead>
                            <tr><th>Medicine</th><th>Frequency</th><th>Duration</th><th>Instruction</th></tr>
                          </thead>
                          <tbody>
                            {(encounter.prescriptions as Array<Record<string, unknown>>).map((rx) => (
                              <tr key={Number(rx.id)}>
                                <td className="fw-semibold">{String(rx.name || "")}</td>
                                <td>{String(rx.frequency || "")}</td>
                                <td>{String(rx.duration || "")} days</td>
                                <td>{String(rx.instruction || "")}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {Array.isArray(encounter.bodycharts) && encounter.bodycharts.length > 0 && (
                    <div className="mb-3">
                      <h6 className="fw-semibold">Body Charts</h6>
                      <div className="row g-2">
                        {(encounter.bodycharts as Array<Record<string, unknown>>).map((bc) => (
                          <div key={Number(bc.id)} className="col-sm-4">
                            <div className="bg-body rounded p-2">
                              <div className="fw-semibold font-size-13">{String(bc.name || "Body Chart")}</div>
                              <small className="text-muted">{String(bc.description || "")}</small>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Encounter Bed Allocations */}
              {bedAllocations.length > 0 && (
                <div className="section-bg rounded p-4">
                  <h5 className="fw-bold mb-3">Bed Allocations</h5>
                  {bedAllocations.map((b) => (
                    <div key={Number(b.id)} className="bg-body rounded p-3 mb-2 d-flex justify-content-between">
                      <div>
                        <strong>{String(b.bed_name)}</strong> ({String(b.bed_type_name)})
                        <div className="font-size-13 text-muted">
                          {String(b.assign_date)} → {String(b.discharge_date || "Active")}
                        </div>
                      </div>
                      <strong className="text-primary">{formatCurrency(Number(b.charge || 0))}</strong>
                    </div>
                  ))}
                </div>
              )}

              {/* Doctor Rating / Review */}
              <div className="section-bg rounded p-4">
                <h5 className="fw-bold mb-3">Rate Your Experience</h5>
                <form onSubmit={handleReviewSubmit}>
                  <div className="mb-3 d-flex gap-2">
                    {[1, 2, 3, 4, 5].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setRating(st)}
                        className="btn btn-link p-0 fs-4 text-warning"
                      >
                        <i className={`${st <= rating ? "ph-fill" : "ph"} ph-star`} />
                      </button>
                    ))}
                  </div>
                  <input
                    className="form-control mb-2"
                    placeholder="Review headline"
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                  />
                  <textarea
                    className="form-control mb-3"
                    rows={3}
                    placeholder="Share your feedback about the doctor..."
                    value={reviewMsg}
                    onChange={(e) => setReviewMsg(e.target.value)}
                    required
                  />
                  <button type="submit" disabled={savingReview} className="btn btn-primary">
                    {savingReview ? "Submitting..." : "Submit Review"}
                  </button>
                </form>
              </div>
            </div>

            {/* Right Payment Breakdown & Actions */}
            <div className="col-lg-4">
              <div className="section-bg rounded p-4">
                <h5 className="fw-bold mb-3">Payment Details</h5>
                <div className="d-flex flex-column gap-2 font-size-14">
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Method</span>
                    <span className="text-uppercase fw-semibold">{String(tx.transaction_type || "cash")}</span>
                  </div>
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Payment Status</span>
                    <span className={`badge ${isPaid ? "bg-success" : "bg-warning text-dark"}`}>
                      {isPaid ? "Paid" : "Pending"}
                    </span>
                  </div>
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Service Subtotal</span>
                    <span>{formatCurrency(Number(data.service_amount || 0))}</span>
                  </div>
                  <div className="d-flex justify-content-between fw-bold fs-6 pt-2 border-top">
                    <span>Total</span>
                    <span className="text-primary">{formatCurrency(Number(data.total_amount || 0))}</span>
                  </div>
                  {Number(data.advance_paid_amount || 0) > 0 && (
                    <div className="d-flex justify-content-between text-success">
                      <span>Advance Paid</span>
                      <span>{formatCurrency(Number(data.advance_paid_amount))}</span>
                    </div>
                  )}
                </div>

                {!isPaid && String(data.status) !== "cancelled" && remaining > 0 && (
                  <div className="mt-4 pt-3 border-top">
                    <label className="form-label font-size-13 fw-semibold">
                      Pay Remaining Balance ({formatCurrency(remaining)})
                    </label>
                    <select
                      className="form-select mb-2"
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                    >
                      <option value="Wallet">Wallet</option>
                      <option value="Stripe">Stripe</option>
                      <option value="Paystack">Paystack</option>
                      <option value="Flutterwave">Flutterwave</option>
                      <option value="PayPal">PayPal</option>
                      <option value="Razor">Razorpay</option>
                    </select>
                    <button
                      type="button"
                      disabled={paying}
                      onClick={handlePayRemaining}
                      className="btn btn-secondary w-100"
                    >
                      {paying ? "Redirecting..." : "Pay Now"}
                    </button>
                  </div>
                )}

                <a
                  href={`/api/frontend/invoice/${id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-outline-primary w-100 mt-3"
                >
                  <i className="ph ph-file-pdf me-1" /> Download Invoice PDF
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

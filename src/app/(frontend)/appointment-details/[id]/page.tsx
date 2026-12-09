"use client";

import React, { useState, useEffect, useCallback, use } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/frontend/Cards";
import { useApp } from "@/components/providers/AppProvider";
import { getGatewayDisplayLabel, getGatewayIconUrl } from "@/lib/payment-gateways";

interface ReviewRecord {
  id: number;
  rating: number;
  title?: string;
  review_msg?: string;
  created_at?: string;
}

export default function PatientAppointmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { formatCurrency, walletBalance, refreshAuth } = useApp();
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [payMethod, setPayMethod] = useState("Wallet");
  const [paying, setPaying] = useState(false);
  const [paySuccessReceipt, setPaySuccessReceipt] = useState<{
    amount: number;
    method: string;
  } | null>(null);

  // Review flow state (PHP #review-service modal + post-submit card parity)
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [deleteReviewOpen, setDeleteReviewOpen] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);
  const [rating, setRating] = useState(0);
  const [ratingError, setRatingError] = useState(false);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewMsg, setReviewMsg] = useState("");
  const [savingReview, setSavingReview] = useState(false);
  const [deletingReview, setDeletingReview] = useState(false);
  const [justSubmittedReview, setJustSubmittedReview] = useState(false);

  // Cancel appointment modal
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelPreview, setCancelPreview] = useState<{
    totalAmount: number;
    paymentStatus: number;
    advancePaid: number;
    paidAmount: number;
    chargeAmount: number;
    chargeType: string;
    chargeValue: number;
    refundAmount: number;
    walletDeduct: number;
  } | null>(null);
  const [loadingCancelPreview, setLoadingCancelPreview] = useState(false);

  const openCancelModal = async () => {
    setCancelReason("");
    setCancelPreview(null);
    setCancelOpen(true);
    setLoadingCancelPreview(true);
    try {
      const res = await fetch(`/api/frontend/appointments?id=${id}&preview_cancel=1`, { cache: "no-store" });
      const json = await res.json();
      if (json.status && json.cancel_preview) {
        setCancelPreview(json.cancel_preview);
      }
    } finally {
      setLoadingCancelPreview(false);
    }
  };

  const approvedMethods = (
    Array.isArray(data?.payment_methods) && (data.payment_methods as Array<{ id: string; label: string; icon: string }>).length > 0
      ? (data.payment_methods as Array<{ id: string; label: string; icon: string }>)
      : [{ id: "Wallet", label: "Patient Wallet", icon: "/dummy-images/payment_icons/wallet.svg" }]
  );

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const paymentFlag = sp.get("payment");
      const reason = sp.get("reason");
      if (paymentFlag === "success") {
        toast.success("Payment verified and confirmed!");
        window.history.replaceState({}, "", `/appointment-details/${id}`);
      } else if (paymentFlag === "failed") {
        toast.error(reason || "Payment could not be verified.");
        window.history.replaceState({}, "", `/appointment-details/${id}`);
      } else if (paymentFlag === "cancelled") {
        toast.info("Payment was cancelled.");
        window.history.replaceState({}, "", `/appointment-details/${id}`);
      }
    }
  }, [id]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/frontend/appointments?id=${id}`, { cache: "no-store" });
      const json = await res.json();
      if (json.status) {
        setData(json.data);
        const list = Array.isArray(json.data?.payment_methods) ? json.data.payment_methods : [];
        if (list.length > 0 && !list.some((m: { id: string }) => m.id.toLowerCase() === payMethod.toLowerCase())) {
          setPayMethod(list[0].id);
        }
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id, payMethod]);

  useEffect(() => {
    load();
  }, [load]);

  const tx = (data?.transaction || {}) as Record<string, unknown>;
  const clinic = (data?.clinic || {}) as Record<string, unknown>;
  const service = (data?.service || {}) as Record<string, unknown>;
  const doctor = (data?.doctor || {}) as Record<string, unknown>;
  const encounter = (data?.encounter || null) as Record<string, unknown> | null;
  const review = (data?.review || null) as ReviewRecord | null;
  const bedAllocations = (data?.bed_allocations || []) as Array<Record<string, unknown>>;
  const uploadedReports = (data?.uploaded_reports || []) as Array<Record<string, unknown>>;

  const apptStatus = String(data?.status || "pending");
  const isPaid = Number(tx.payment_status) === 1;
  const totalAmount = Number(data?.total_amount || 0);
  const advancePaid = Number(data?.advance_paid_amount || 0);
  const remaining = Math.max(0, totalAmount - advancePaid);
  const cancelCharge = Number(data?.cancellation_charge_amount || 0);
  const paidSoFar = isPaid ? totalAmount : advancePaid;
  const refundAmount =
    apptStatus === "cancelled" && String(tx.transaction_type || "cash") !== "cash" && paidSoFar > 0
      ? Math.round((paidSoFar - cancelCharge) * 100) / 100
      : null;

  const canRate = apptStatus === "checkout" && isPaid;

  const openCreateReviewModal = () => {
    setRating(0);
    setHoverRating(0);
    setReviewTitle("");
    setReviewMsg("");
    setRatingError(false);
    setReviewModalOpen(true);
  };

  const openEditReviewModal = () => {
    if (!review) return;
    setRating(Number(review.rating || 5));
    setHoverRating(0);
    setReviewTitle(String(review.title || ""));
    setReviewMsg(String(review.review_msg || ""));
    setRatingError(false);
    setReviewModalOpen(true);
  };

  const handlePayRemaining = async () => {
    if (payMethod === "Wallet" && walletBalance < remaining) {
      toast.error(
        `Insufficient wallet balance (${formatCurrency(walletBalance)}). Please fund your wallet or select another payment method.`
      );
      return;
    }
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
      await refreshAuth();
      setPaySuccessReceipt({ amount: remaining, method: payMethod });
      await load(true);
    } finally {
      setPaying(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    if (!rating || rating < 1) {
      setRatingError(true);
      return;
    }
    setSavingReview(true);
    try {
      const res = await fetch("/api/frontend/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review",
          id: review?.id || undefined,
          doctor_id: data.doctor_id,
          service_id: data.service_id,
          rating,
          title: reviewTitle,
          review_msg: reviewMsg,
        }),
      });
      const json = await res.json();
      if (json.status) {
        setReviewModalOpen(false);
        setJustSubmittedReview(true);
        if (json.review) {
          setData((prev) => (prev ? { ...prev, review: json.review } : prev));
        }
        toast.success(json.message || "Thank you for your review!");
        await load(true);
      } else {
        toast.error(json.message || "Could not submit review.");
      }
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!review?.id) return;
    setDeletingReview(true);
    try {
      const res = await fetch("/api/frontend/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_review", id: review.id }),
      });
      const json = await res.json();
      if (json.status) {
        setDeleteReviewOpen(false);
        setJustSubmittedReview(false);
        setData((prev) => (prev ? { ...prev, review: null } : prev));
        toast.success(json.message || "Review removed.");
        await load(true);
      } else {
        toast.error(json.message || "Failed to delete review.");
      }
    } finally {
      setDeletingReview(false);
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCancelling(true);
    try {
      const res = await fetch("/api/frontend/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel",
          appointment_id: Number(id),
          reason: cancelReason.trim() || "Cancelled by patient",
        }),
      });
      const json = await res.json();
      if (json.status) {
        toast.success(json.message);
        setCancelOpen(false);
        await Promise.all([load(true), refreshAuth()]);
      } else {
        toast.error(json.message || "Unable to cancel appointment.");
      }
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="py-5 text-center">
        <div className="spinner-border text-primary" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="container py-5 text-center">
        <p className="text-muted">Appointment not found.</p>
        <Link href="/appointment-list" className="btn btn-primary">
          Back to Appointments
        </Link>
      </div>
    );
  }

  const displayedStars = hoverRating || rating;

  return (
    <div>
      <Breadcrumb
        title={`Appointment #${id}`}
        items={[{ label: "My Appointments", href: "/appointment-list" }, { label: `#${id}` }]}
      />
      <section className="section-spacing">
        <div className="container">
          {/* Top Header Actions matching PHP appointment_detail.blade.php */}
          <div className="d-flex align-items-center justify-content-between gap-3 flex-wrap mb-4">
            <h5 className="fw-bold mb-0">Appointment Details</h5>
            <div className="d-flex align-items-center gap-2 flex-wrap">
              {isPaid && apptStatus === "checkout" && (
                <a
                  href={`/api/frontend/invoice/${id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm d-inline-flex align-items-center gap-2"
                >
                  <i className="ph ph-download-simple" /> Download Invoice
                </a>
              )}
              {!["checkout", "cancelled"].includes(apptStatus) && (
                <button
                  type="button"
                  onClick={openCancelModal}
                  className="btn btn-outline-danger btn-sm"
                >
                  Cancel Appointment
                </button>
              )}
              <Link href="/appointment-list" className="btn btn-light btn-sm">
                <i className="ph ph-arrow-left me-1" /> All Appointments
              </Link>
            </div>
          </div>

          <div className="row g-4">
            <div className="col-lg-8 d-flex flex-column gap-4">
              {/* Pre-Review CTA Banner (PHP parity: only shown on paid checkout when not yet rated) */}
              {canRate && !review && (
                <div className="section-bg rounded p-4 d-flex align-items-center justify-content-between gap-3 flex-wrap border">
                  <div>
                    <h6 className="font-size-18 fw-semibold mb-1">Haven&apos;t rated yet?</h6>
                    <p className="text-muted font-size-14 mb-0">
                      Share how your consultation went with {String(doctor.full_name || "your doctor")}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openCreateReviewModal}
                    className="btn btn-secondary d-inline-flex align-items-center gap-2 px-4"
                  >
                    <i className="ph-fill ph-star" /> Rate Us
                  </button>
                </div>
              )}

              {/* Immediate Post-Review Thank You Callout */}
              {justSubmittedReview && review && (
                <div className="alert alert-success d-flex flex-wrap align-items-center justify-content-between gap-3 mb-0">
                  <div>
                    <strong>Thank you! Your review has been published.</strong>{" "}
                    <span className="small">
                      Your {review.rating}-star rating now appears on the doctor profile and below.
                    </span>
                  </div>
                  {Boolean(data.doctor_id) && (
                    <Link
                      href={`/doctor-details/${data.doctor_id}`}
                      className="btn btn-sm btn-success"
                    >
                      View Doctor Profile
                    </Link>
                  )}
                </div>
              )}

              {/* Appointment ID Strip */}
              <div className="section-bg rounded px-4 py-3 d-flex align-items-center justify-content-between">
                <span className="font-size-14 text-muted">Appointment ID</span>
                <span className="text-primary fw-bold">#{id}</span>
              </div>

              {/* Appointment Summary */}
              <div className="section-bg rounded p-4">
                <div className="d-flex flex-wrap justify-content-between align-items-center mb-3">
                  <h5 className="fw-bold mb-0">{String(service.name || "Medical Consultation")}</h5>
                  <span
                    className={`badge px-3 py-2 text-capitalize ${
                      apptStatus === "cancelled"
                        ? "bg-danger"
                        : apptStatus === "checkout"
                        ? "bg-success"
                        : "bg-primary"
                    }`}
                  >
                    {apptStatus === "checkout" ? "Complete" : apptStatus.replace("_", " ")}
                  </span>
                </div>
                <div className="row g-3 font-size-14">
                  <div className="col-sm-6">
                    <span className="text-muted d-block">Doctor</span>
                    {Boolean(data.doctor_id) ? (
                      <Link href={`/doctor-details/${data.doctor_id}`} className="fw-bold text-decoration-none">
                        {String(doctor.full_name || "Doctor")}
                      </Link>
                    ) : (
                      <strong>{String(doctor.full_name || "Doctor")}</strong>
                    )}
                  </div>
                  <div className="col-sm-6">
                    <span className="text-muted d-block">Clinic</span>
                    <strong>{String(clinic.name || "")}</strong>
                    <div className="text-muted font-size-12">{String(clinic.address || "")}</div>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-muted d-block">Date &amp; Time</span>
                    <strong>
                      {String(data.appointment_date)} at {String(data.appointment_time)}
                    </strong>
                  </div>
                  <div className="col-sm-6">
                    <span className="text-muted d-block">Duration</span>
                    <strong>{String(data.duration || 30)} Minutes</strong>
                  </div>
                </div>

                {Boolean(data.meet_link || data.join_video_link) && !["cancelled", "checkout"].includes(apptStatus) && (() => {
                  const joinUrl = String(data.meet_link || data.join_video_link);
                  const isGMeet = data.meeting_type === "google_meet" || Boolean(data.meet_link) || joinUrl.includes("meet.google.com");
                  return (
                    <div className="mt-3 pt-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-2">
                      <div>
                        <span className="badge bg-success-subtle text-success me-2">
                          {isGMeet ? "Google Meet Ready" : "Zoom Video Ready"}
                        </span>
                        <small className="text-muted">Click to launch your online video consultation room.</small>
                      </div>
                      <a
                        href={joinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-success"
                      >
                        <i className="ph ph-video-camera me-2" />
                        {isGMeet ? "Join Google Meet" : "Join Video Consultation"}
                      </a>
                    </div>
                  );
                })()}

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
                        <div className="col-md-6">
                          <strong>Subjective:</strong>{" "}
                          {String((encounter.soap as Record<string, unknown>).subjective || "-")}
                        </div>
                        <div className="col-md-6">
                          <strong>Objective:</strong>{" "}
                          {String((encounter.soap as Record<string, unknown>).objective || "-")}
                        </div>
                        <div className="col-md-6">
                          <strong>Assessment:</strong>{" "}
                          {String((encounter.soap as Record<string, unknown>).assessment || "-")}
                        </div>
                        <div className="col-md-6">
                          <strong>Plan:</strong>{" "}
                          {String((encounter.soap as Record<string, unknown>).plan || "-")}
                        </div>
                      </div>
                    </div>
                  )}

                  {Array.isArray(encounter.prescriptions) && encounter.prescriptions.length > 0 && (
                    <div className="mb-3">
                      <h6 className="fw-semibold">Prescriptions</h6>
                      <div className="table-responsive">
                        <table className="table table-sm bg-body rounded">
                          <thead>
                            <tr>
                              <th>Medicine</th>
                              <th>Frequency</th>
                              <th>Duration</th>
                              <th>Instruction</th>
                            </tr>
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
                    <div className="mb-1">
                      <h6 className="fw-semibold mb-3">Body Charts</h6>
                      <div className="row g-3">
                        {(encounter.bodycharts as Array<Record<string, unknown>>).map((bc) => {
                          const imgUrl = String(bc.image_url || "/dummy-images/body-chart/body_chart_4.png");
                          return (
                            <div key={Number(bc.id)} className="col-sm-6 col-md-4">
                              <div className="bg-body rounded border p-2 text-center h-100 d-flex flex-column">
                                <a href={imgUrl} target="_blank" rel="noreferrer" className="d-block mb-2">
                                  <img
                                    src={imgUrl}
                                    alt={String(bc.name || "Body Chart")}
                                    className="img-fluid rounded keep-bg-white"
                                    style={{ height: 140, width: "100%", objectFit: "contain" }}
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).src =
                                        "/dummy-images/body-chart/body_chart_4.png";
                                    }}
                                  />
                                </a>
                                <div className="fw-semibold font-size-13">{String(bc.name || "Body Chart")}</div>
                                {Boolean(bc.description) && (
                                  <small className="text-muted d-block mb-2">{String(bc.description)}</small>
                                )}
                                <a
                                  href={imgUrl}
                                  download={`bodychart-${bc.id}.png`}
                                  className="btn btn-sm btn-outline-primary mt-auto"
                                >
                                  <i className="ph ph-download-simple me-1" /> Download
                                </a>
                              </div>
                            </div>
                          );
                        })}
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

              {/* Submitted Review Display Card (PHP "Your Review" + Edit / Delete buttons parity) */}
              {review && (
                <div>
                  <div className="d-flex align-items-center justify-content-between mb-3">
                    <h6 className="font-size-18 fw-semibold mb-0">Your Review</h6>
                    <div className="d-flex align-items-center gap-2">
                      <button
                        type="button"
                        onClick={openEditReviewModal}
                        className="btn btn-sm btn-outline-primary d-flex align-items-center justify-content-center"
                        title="Edit Review"
                        aria-label="Edit Review"
                        style={{ width: 34, height: 34, padding: 0 }}
                      >
                        <i className="ph ph-pencil" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteReviewOpen(true)}
                        className="btn btn-sm btn-outline-danger d-flex align-items-center justify-content-center"
                        title="Delete Review"
                        aria-label="Delete Review"
                        style={{ width: 34, height: 34, padding: 0 }}
                      >
                        <i className="ph ph-trash" />
                      </button>
                    </div>
                  </div>
                  <div className="section-bg rounded p-4 border">
                    <div className="d-flex align-items-center gap-3 mb-2 flex-wrap">
                      <div className="d-inline-flex align-items-center gap-2 rounded-pill bg-primary-subtle badge px-3 py-2">
                        <i className="ph-fill ph-star text-warning" />
                        <span className="font-size-14 fw-bold text-primary">{review.rating}</span>
                      </div>
                      <h6 className="mb-0 fw-semibold">{review.title || "Patient Review"}</h6>
                      {review.created_at && (
                        <span className="text-muted font-size-12 ms-auto">
                          {new Date(review.created_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    {review.review_msg && (
                      <div className="mt-3 pt-3 border-top">
                        <p className="mb-0 text-body" style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
                          {review.review_msg}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right Payment Breakdown & Wallet Refund Actions */}
            <div className="col-lg-4 d-flex flex-column gap-4">
              {refundAmount !== null && (
                <div className="section-bg rounded p-4 border">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="text-muted small">
                      {data.updated_at ? new Date(String(data.updated_at)).toLocaleDateString() : ""}
                    </span>
                    <span className={`badge ${refundAmount >= 0 ? "bg-success" : "bg-danger"} rounded-pill px-3 py-2`}>
                      {refundAmount >= 0 ? "Refund Completed" : "Wallet Deducted"}
                    </span>
                  </div>
                  <h6 className="fw-bold mb-3">
                    {refundAmount >= 0
                      ? `Refund of ${formatCurrency(refundAmount)}`
                      : `Wallet Deduction ${formatCurrency(Math.abs(refundAmount))}`}
                  </h6>
                  <div className="d-flex flex-column gap-2 font-size-14 mb-3">
                    <div className="d-flex justify-content-between">
                      <span className="text-muted">Payment Method</span>
                      <span className="text-primary fw-semibold">Wallet</span>
                    </div>
                    <div className="d-flex justify-content-between">
                      <span className="text-muted">Total Amount</span>
                      <span>{formatCurrency(totalAmount)}</span>
                    </div>
                    {advancePaid > 0 && (
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Advance Paid</span>
                        <span>{formatCurrency(advancePaid)}</span>
                      </div>
                    )}
                    {cancelCharge > 0 && (
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Cancellation Fee</span>
                        <span>{formatCurrency(cancelCharge)}</span>
                      </div>
                    )}
                  </div>
                  <div
                    className="d-flex justify-content-between align-items-center px-3 py-2 rounded"
                    style={{ backgroundColor: refundAmount >= 0 ? "#e6f4ea" : "#fdecea" }}
                  >
                    <span className={`fw-semibold ${refundAmount >= 0 ? "text-success" : "text-danger"}`}>
                      {refundAmount >= 0 ? "Refund Amount" : "Wallet Deducted"}
                    </span>
                    <span className="fw-bold text-dark">{formatCurrency(Math.abs(refundAmount))}</span>
                  </div>
                </div>
              )}

              <div className="section-bg rounded p-4">
                <h5 className="fw-bold mb-3">Payment Details</h5>
                <div className="d-flex flex-column gap-2 font-size-14">
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Method</span>
                    <span className="fw-semibold">
                      {tx.transaction_type ? getGatewayDisplayLabel(String(tx.transaction_type)) : "—"}
                    </span>
                  </div>
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Payment Status</span>
                    <span
                      className={`badge ${
                        apptStatus === "cancelled" && paidSoFar > 0
                          ? "bg-success"
                          : isPaid
                          ? "bg-success"
                          : "bg-warning text-dark"
                      }`}
                    >
                      {apptStatus === "cancelled" && paidSoFar > 0
                        ? advancePaid > 0
                          ? "Advance Refunded"
                          : "Payment Refunded"
                        : isPaid
                        ? "Paid"
                        : advancePaid > 0
                        ? "Advance Paid"
                        : "Pending"}
                    </span>
                  </div>
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">Service Subtotal</span>
                    <span>{formatCurrency(Number(data.service_amount || 0))}</span>
                  </div>
                  <div className="d-flex justify-content-between fw-bold fs-6 pt-2 border-top">
                    <span>Total</span>
                    <span className="text-primary">{formatCurrency(totalAmount)}</span>
                  </div>
                  {advancePaid > 0 && (
                    <div className="d-flex justify-content-between text-success">
                      <span>Advance Paid</span>
                      <span>{formatCurrency(advancePaid)}</span>
                    </div>
                  )}
                </div>

                {!isPaid && apptStatus !== "cancelled" && remaining > 0 && (
                  <div className="mt-4 pt-3 border-top">
                    <label className="form-label font-size-13 fw-semibold mb-2">
                      Pay Remaining Balance ({formatCurrency(remaining)})
                    </label>
                    <div className="d-flex flex-column gap-2 mb-3">
                      {approvedMethods.map((gw) => (
                        <label
                          key={gw.id}
                          className={`d-flex align-items-center justify-content-between p-2 px-3 rounded border cursor-pointer ${
                            payMethod.toLowerCase() === gw.id.toLowerCase()
                              ? "border-primary border-2 bg-primary-subtle bg-opacity-25"
                              : "bg-body"
                          }`}
                        >
                          <span className="d-flex align-items-center gap-2">
                            <img
                              src={gw.icon || getGatewayIconUrl(gw.id)}
                              width={20}
                              height={20}
                              alt={gw.label || getGatewayDisplayLabel(gw.id)}
                            />
                            <span className="fw-semibold font-size-13">
                              {gw.label || getGatewayDisplayLabel(gw.id)}
                              {gw.id.toLowerCase() === "wallet" && (
                                <small className="text-success ms-1">({formatCurrency(walletBalance)})</small>
                              )}
                            </span>
                          </span>
                          <input
                            type="radio"
                            className="form-check-input"
                            name="remaining_pay_method"
                            checked={payMethod.toLowerCase() === gw.id.toLowerCase()}
                            onChange={() => setPayMethod(gw.id)}
                          />
                        </label>
                      ))}
                    </div>
                    {payMethod.toLowerCase() === "wallet" && walletBalance < remaining && (
                      <div className="small text-danger mb-2">
                        Insufficient wallet balance.{" "}
                        <Link href="/wallet-history" className="fw-semibold text-decoration-underline">
                          Add Funds to Wallet
                        </Link>
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={paying}
                      onClick={handlePayRemaining}
                      className="btn btn-secondary w-100"
                    >
                      {paying ? "Processing..." : `Pay Now ${formatCurrency(remaining)}`}
                    </button>
                  </div>
                )}

                <div className="mt-4 pt-3 border-top">
                  <a
                    href={`/api/frontend/invoice/${id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-outline-primary w-100"
                  >
                    <i className="ph ph-file-pdf me-1" /> Download Invoice PDF
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Portaled Rate / Edit Review Modal (#review-service parity) */}
      {mounted &&
        reviewModalOpen &&
        createPortal(
          <>
            <div
              className="react-modal-backdrop"
              style={{ zIndex: 2040 }}
              onClick={() => setReviewModalOpen(false)}
            />
            <div className="modal fade show d-block rating-modal" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered modal-md">
                <div className="modal-content section-bg rounded">
                  <div className="modal-body p-4 p-md-5 position-relative text-center rate-us-modal">
                    <button
                      type="button"
                      className="btn-close position-absolute top-0 end-0 m-3"
                      onClick={() => setReviewModalOpen(false)}
                      aria-label="Close"
                    />
                    <form onSubmit={handleReviewSubmit}>
                      <h5 className="fw-bold mb-2">{review ? "Edit your review" : "Rate our service now!"}</h5>
                      <p className="text-muted mb-4">
                        {review
                          ? "Update your feedback to help others make informed healthcare decisions."
                          : "Your feedback will improve our service."}
                      </p>

                      <div className="d-flex align-items-center justify-content-center gap-3 mb-2">
                        {[1, 2, 3, 4, 5].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onMouseEnter={() => setHoverRating(st)}
                            onMouseLeave={() => setHoverRating(0)}
                            onClick={() => {
                              setRating(st);
                              setRatingError(false);
                            }}
                            className="btn btn-link p-0 fs-2 text-warning text-decoration-none"
                            aria-label={`Rate ${st} stars`}
                          >
                            <i className={`${st <= displayedStars ? "ph-fill" : "ph"} ph-star`} />
                          </button>
                        ))}
                      </div>
                      {ratingError && (
                        <div className="text-danger small fw-semibold mb-3">Please select a rating</div>
                      )}

                      <div className="mt-4 text-start d-flex flex-column gap-3">
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Review headline (optional)"
                          value={reviewTitle}
                          onChange={(e) => setReviewTitle(e.target.value)}
                        />
                        <textarea
                          className="form-control"
                          rows={4}
                          placeholder="Share your experience to help others make informed healthcare decisions."
                          value={reviewMsg}
                          onChange={(e) => setReviewMsg(e.target.value)}
                          required
                        />
                      </div>

                      <div className="mt-4 pt-2 d-flex justify-content-center gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewModalOpen(false)}
                          className="btn btn-light px-4"
                        >
                          Cancel
                        </button>
                        <button type="submit" disabled={savingReview} className="btn btn-secondary px-5">
                          {savingReview ? "Submitting..." : review ? "Update Review" : "Submit"}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            </div>
          </>,
          document.body
        )}

      {/* Portaled Delete Review Confirmation Modal */}
      {mounted &&
        deleteReviewOpen &&
        createPortal(
          <>
            <div
              className="react-modal-backdrop"
              style={{ zIndex: 2040 }}
              onClick={() => setDeleteReviewOpen(false)}
            />
            <div className="modal fade show d-block" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content section-bg rounded">
                  <div className="modal-body p-4 text-center">
                    <div className="mb-3 text-warning fs-1">
                      <i className="ph ph-warning-circle" />
                    </div>
                    <h5 className="fw-bold mb-2">Are you sure you want to remove your review?</h5>
                    <p className="text-muted small mb-4">Once deleted, your review cannot be recovered.</p>
                    <div className="d-flex justify-content-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDeleteReviewOpen(false)}
                        className="btn btn-light px-4"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deletingReview}
                        onClick={handleDeleteReview}
                        className="btn btn-danger px-4"
                      >
                        {deletingReview ? "Deleting..." : "Delete Review"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>,
          document.body
        )}

      {/* Portaled Payment Success Receipt Modal (PHP Swal.fire Payment Success parity) */}
      {mounted &&
        paySuccessReceipt &&
        createPortal(
          <>
            <div
              className="react-modal-backdrop"
              style={{ zIndex: 2040 }}
              onClick={() => setPaySuccessReceipt(null)}
            />
            <div className="modal fade show d-block" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content section-bg rounded">
                  <div className="modal-body p-4 p-md-5 text-center">
                    <div className="text-success mb-2" style={{ fontSize: 52 }}>
                      <i className="ph-fill ph-check-circle" />
                    </div>
                    <h4 className="fw-bold mb-2">Payment Success</h4>
                    <p className="font-size-14 text-muted mb-3">
                      Your appointment with <strong>{String(doctor.full_name || "your doctor")}</strong> at{" "}
                      <strong>{String(clinic.name || "the clinic")}</strong> is confirmed.
                    </p>
                    <div className="bg-body rounded p-3 text-start font-size-14 mb-4 d-flex flex-column gap-1">
                      <div><strong>Booking ID:</strong> #{id}</div>
                      <div><strong>Payment via:</strong> {paySuccessReceipt.method}</div>
                      <div><strong>Total Payment:</strong> {formatCurrency(paySuccessReceipt.amount)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPaySuccessReceipt(null)}
                      className="btn btn-secondary px-5"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>,
          document.body
        )}

      {/* Cancel Appointment Modal */}
      {mounted &&
        cancelOpen &&
        createPortal(
          <>
            <div
              className="react-modal-backdrop"
              style={{ zIndex: 2040 }}
              onClick={() => setCancelOpen(false)}
            />
            <div className="modal fade show d-block" style={{ zIndex: 2050 }} tabIndex={-1}>
              <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content section-bg rounded">
                  <div className="modal-header border-bottom">
                    <h5 className="modal-title fw-semibold">Cancel Appointment #{id}</h5>
                    <button type="button" className="btn-close" onClick={() => setCancelOpen(false)} />
                  </div>
                  <form onSubmit={handleCancelSubmit}>
                    <div className="modal-body">
                      <p className="font-size-14 text-muted mb-3">
                        Eligible paid amounts are automatically refunded to your MedicsOnline Wallet (after applicable cancellation charges).
                      </p>
                      {loadingCancelPreview ? (
                        <div className="border rounded p-3 mb-3 text-center small text-muted">
                          <span className="spinner-border spinner-border-sm me-2 text-primary" />
                          Calculating cancellation &amp; refund breakdown...
                        </div>
                      ) : cancelPreview && (
                        <div className="border rounded p-3 mb-3 font-size-14 d-flex flex-column gap-2">
                          <div className="d-flex justify-content-between">
                            <span className="text-muted">Paid Amount</span>
                            <span className="fw-semibold">{formatCurrency(cancelPreview.paidAmount)}</span>
                          </div>
                          <div className="d-flex justify-content-between">
                            <span className="text-muted">
                              Cancellation Charge
                              {cancelPreview.chargeType === "percentage" && cancelPreview.chargeValue > 0
                                ? ` (${cancelPreview.chargeValue}%)`
                                : ""}
                            </span>
                            <span className="fw-semibold text-danger">
                              {formatCurrency(cancelPreview.chargeAmount)}
                            </span>
                          </div>
                          {cancelPreview.refundAmount > 0 ? (
                            <div
                              className="d-flex justify-content-between align-items-center px-2 py-2 rounded mt-1"
                              style={{ backgroundColor: "#e6f4ea" }}
                            >
                              <span className="fw-semibold text-success">Refund to Wallet</span>
                              <span className="fw-bold text-dark">{formatCurrency(cancelPreview.refundAmount)}</span>
                            </div>
                          ) : cancelPreview.walletDeduct > 0 ? (
                            <div
                              className="px-2 py-2 rounded mt-1"
                              style={{ backgroundColor: "#fdecea" }}
                            >
                              <div className="d-flex justify-content-between align-items-center">
                                <span className="fw-semibold text-danger">Wallet Deduction</span>
                                <span className="fw-bold text-dark">{formatCurrency(cancelPreview.walletDeduct)}</span>
                              </div>
                              <small className="text-danger d-block mt-1">
                                Cancellation charge exceeds advance/paid amount and will be deducted from your Wallet.
                              </small>
                            </div>
                          ) : (
                            <div className="text-muted small">No wallet refund or deduction applies.</div>
                          )}
                        </div>
                      )}
                      <label className="form-label font-size-14 fw-semibold">Reason (Optional)</label>
                      <textarea
                        className="form-control"
                        rows={3}
                        placeholder="Why are you cancelling?"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                      />
                    </div>
                    <div className="modal-footer border-top">
                      <button type="button" className="btn btn-light" onClick={() => setCancelOpen(false)}>
                        Keep Appointment
                      </button>
                      <button type="submit" disabled={cancelling} className="btn btn-danger px-4">
                        {cancelling ? "Cancelling..." : "Confirm Cancel"}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}

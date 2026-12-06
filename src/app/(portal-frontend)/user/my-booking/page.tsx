"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { getBookingStatusInfo, PaymentGatewayConst } from "@/lib/constants";
import AdminModal from "@/components/admin/AdminModal";
import PaginationBar from "@/components/shared/PaginationBar";
import { useI18n } from "@/components/shared/I18nContext";

interface DoctorBookingRow {
  _id: string;
  uuid: string;
  trx_id: string;
  date: string;
  payment_method: string;
  type?: string;
  price: number;
  total_charge: number;
  coupon_code?: string | null;
  discount_amount?: number;
  payable_price: number;
  status: number;
  reviewed?: boolean;
  canceled_by?: string | null;
  message?: string;
  reject_reason?: string;
  prescription_url?: string | null;
  prescription?: {
    file?: string | null;
    original_name?: string | null;
    notes?: string | null;
    uploaded_by?: string | null;
    uploaded_at?: string | null;
  } | null;
  booking_data?: {
    data?: {
      name?: string;
      email?: string;
      visit_type?: string;
      number?: string;
      gender?: string;
      age?: string | number;
      age_type?: string;
      message?: string;
    };
  };
  doctor_id?: {
    name?: string;
    slug?: string;
    specialty?: string;
    contact?: string;
    address?: string;
  };
  hospital_id?: { hospital_name?: string };
  schedule_id?: { from_time?: string; to_time?: string };
}

const PAGE_SIZE = 10;

function UserMyBookingsInner() {
  const searchParams = useSearchParams();
  const { t } = useI18n();
  const [bookings, setBookings] = useState<DoctorBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [curCode, setCurCode] = useState("NGN");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"all" | "upcoming" | "past">("all");
  const [selected, setSelected] = useState<DoctorBookingRow | null>(null);
  const [cancelTarget, setCancelTarget] = useState<DoctorBookingRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [canceling, setCanceling] = useState(false);

  const [reviewTarget, setReviewTarget] = useState<DoctorBookingRow | null>(null);
  const [rating, setRating] = useState(5);
  const [recommend, setRecommend] = useState(true);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const [page, setPage] = useState(1);
  const toastedRef = useRef(false);

  useEffect(() => {
    if (!toastedRef.current && searchParams.get("payment") === "success") {
      toastedRef.current = true;
      toast.success(t("Payment successful! Your appointment has been confirmed."));
    }
  }, [searchParams, t]);

  const fetchBookings = useCallback((q: string) => {
    setLoading(true);
    fetch(`/api/user/bookings?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((j) => {
        setBookings(j?.data?.bookings || []);
        if (j?.data?.currency?.code) setCurCode(j.data.currency.code);
        setPage(1);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBookings(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, fetchBookings]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const isUpcoming = (b: DoctorBookingRow) =>
    b.status === PaymentGatewayConst.STATUS_PENDING && b.date >= todayStr;

  const filtered = bookings.filter((b) => {
    if (tab === "upcoming") return isUpcoming(b);
    if (tab === "past") return !isUpcoming(b);
    return true;
  });

  const upcomingCount = bookings.filter(isUpcoming).length;
  const pastCount = bookings.length - upcomingCount;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const formatSchedule = (b: DoctorBookingRow) => {
    if (b.schedule_id?.from_time && b.schedule_id?.to_time) {
      return `${b.date} (${b.schedule_id.from_time} - ${b.schedule_id.to_time})`;
    }
    return b.date;
  };

  const handleCancelBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCanceling(true);
    try {
      const res = await fetch("/api/user/cancel-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uuid: cancelTarget.uuid,
          kind: "doctor",
          reason: cancelReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not cancel appointment."));
        return;
      }
      toast.success(t("Appointment canceled successfully."));
      setCancelTarget(null);
      setCancelReason("");
      fetchBookings(search);
    } finally {
      setCanceling(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmittingReview(true);
    try {
      const res = await fetch("/api/user/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_uuid: reviewTarget.uuid,
          rating,
          recommend,
          comment,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.message?.error?.[0] || t("Could not submit review."));
        return;
      }
      toast.success(t("Thank you for reviewing your doctor!"));
      setReviewTarget(null);
      setRating(5);
      setRecommend(true);
      setComment("");
      fetchBookings(search);
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="table-area mt-10">
      <div className="table-wrapper">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h4 className="title mb-2">{t("Booking History")}</h4>
            <div className="d-flex flex-wrap gap-2">
              {(
                [
                  ["all", `${t("All")} (${bookings.length})`],
                  ["upcoming", `${t("Upcoming")} (${upcomingCount})`],
                  ["past", `${t("Past")} (${pastCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setTab(key);
                    setPage(1);
                  }}
                  className={tab === key ? "btn--base" : "btn btn-outline-secondary"}
                  style={{
                    padding: "5px 14px",
                    fontSize: "12px",
                    borderRadius: "20px",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <input
            type="text"
            className="form--control"
            style={{ maxWidth: "350px" }}
            placeholder={t("Ex: Booking Id / Payment Type / Name")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="table-responsive">
          <table className="custom-table">
            <thead>
              <tr>
                <th>{t("Booking ID")}</th>
                <th>{t("Doctor Name")}</th>
                <th>{t("Visit Type")}</th>
                <th>{t("Patient Name")}</th>
                <th>{t("Schedule")}</th>
                <th>{t("Payable")}</th>
                <th>{t("Status")}</th>
                <th>{t("Action")}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted">
                    {t("Loading...")}
                  </td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4">
                    <div className="alert alert-primary w-100 text-center mb-0">
                      {t("No Record Found!")}
                    </div>
                  </td>
                </tr>
              ) : (
                pageItems.map((b) => {
                  const badge = getBookingStatusInfo(b.status);
                  const canCancel = b.status === PaymentGatewayConst.STATUS_PENDING;
                  const canReview = b.status === PaymentGatewayConst.STATUS_SUCCESS && !b.reviewed;
                  const canBookAgain =
                    b.status !== PaymentGatewayConst.STATUS_PENDING && Boolean(b.doctor_id?.slug);

                  return (
                    <tr key={b._id}>
                      <td>
                        <div className="fw-semibold">{b.trx_id}</div>
                        {b.coupon_code && (
                          <span className="badge bg-success-subtle text-success" style={{ fontSize: 10 }}>
                            {b.coupon_code}
                          </span>
                        )}
                      </td>
                      <td>
                        {b.doctor_id?.slug ? (
                          <Link
                            href={`/doctor/${b.doctor_id.slug}`}
                            className="text-decoration-none fw-semibold text--base"
                          >
                            {b.doctor_id.name || "N/A"}
                          </Link>
                        ) : (
                          b.doctor_id?.name || "N/A"
                        )}
                      </td>
                      <td>{b.booking_data?.data?.visit_type || "New"}</td>
                      <td>{b.booking_data?.data?.name || "N/A"}</td>
                      <td>{formatSchedule(b)}</td>
                      <td>
                        {Number(b.payable_price || 0).toFixed(2)} {curCode}
                      </td>
                      <td>
                        <span className={badge.class}>{badge.value}</span>
                        {b.prescription && (
                          <span className="badge bg-info text-dark ms-1" title="Prescription Available">
                            Rx
                          </span>
                        )}
                        {b.reviewed && (
                          <span className="badge bg-warning text-dark ms-1" title="Reviewed">
                            ★
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="d-flex flex-wrap gap-1 align-items-center">
                          <button
                            type="button"
                            className="btn--base"
                            style={{ padding: "5px 10px", fontSize: "12px" }}
                            title={t("View Details")}
                            onClick={() => setSelected(b)}
                          >
                            <i className="las la-eye" />
                          </button>

                          {canCancel && (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              style={{ padding: "5px 10px", fontSize: "12px" }}
                              title={t("Cancel Appointment")}
                              onClick={() => {
                                setCancelTarget(b);
                                setCancelReason("");
                              }}
                            >
                              <i className="las la-times-circle me-1" />
                              {t("Cancel")}
                            </button>
                          )}

                          {canReview && (
                            <button
                              type="button"
                              className="btn btn-warning btn-sm text-dark fw-semibold"
                              style={{ padding: "5px 10px", fontSize: "12px" }}
                              onClick={() => {
                                setReviewTarget(b);
                                setRating(5);
                                setRecommend(true);
                                setComment("");
                              }}
                            >
                              <i className="las la-star me-1" />
                              {t("Review")}
                            </button>
                          )}

                          {canBookAgain && b.doctor_id?.slug && (
                            <Link
                              href={`/get-service/${b.doctor_id.slug}`}
                              className="btn btn-outline-primary btn-sm"
                              style={{ padding: "4px 10px", fontSize: "12px" }}
                            >
                              <i className="las la-redo-alt me-1" />
                              {t("Book Again")}
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar page={safePage} totalPages={totalPages} onPageChange={setPage} />
      </div>

      {/* Details Modal */}
      <AdminModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${t("Doctor Booking Details")} — ${selected.trx_id}` : ""}
        size="lg"
      >
        {selected && (
          <div>
            <div className="preview-list-wrapper mb-3">
              {[
                [t("Status"), getBookingStatusInfo(selected.status).value],
                [t("Hospital"), selected.hospital_id?.hospital_name || "N/A"],
                [
                  t("Doctor"),
                  selected.doctor_id?.name
                    ? `${selected.doctor_id.name}${selected.doctor_id.specialty ? ` (${selected.doctor_id.specialty})` : ""}`
                    : "N/A",
                ],
                ...(selected.doctor_id?.contact ? [[t("Doctor Contact"), selected.doctor_id.contact]] : []),
                ...(selected.doctor_id?.address ? [[t("Location"), selected.doctor_id.address]] : []),
                [t("Patient Name"), selected.booking_data?.data?.name || "N/A"],
                [t("Email"), selected.booking_data?.data?.email || "N/A"],
                [t("Mobile"), selected.booking_data?.data?.number || "N/A"],
                [t("Visit Type"), selected.booking_data?.data?.visit_type || "New"],
                [t("Schedule"), formatSchedule(selected)],
                [t("Payment Method"), `${selected.payment_method}${selected.type ? ` (${selected.type})` : ""}`],
                [t("Doctor Fee"), `${Number(selected.price || 0).toFixed(2)} ${curCode}`],
                [t("Platform Charge"), `${Number(selected.total_charge || 0).toFixed(2)} ${curCode}`],
                ...(Number(selected.discount_amount || 0) > 0
                  ? [
                      [
                        `${t("Promo Discount")}${selected.coupon_code ? ` (${selected.coupon_code})` : ""}`,
                        `-${Number(selected.discount_amount || 0).toFixed(2)} ${curCode}`,
                      ],
                    ]
                  : []),
                [t("Total Payable"), `${Number(selected.payable_price || 0).toFixed(2)} ${curCode}`],
                ...(selected.booking_data?.data?.message || selected.message
                  ? [[t("Message"), selected.booking_data?.data?.message || selected.message || ""]]
                  : []),
                ...(selected.reject_reason
                  ? [[t("Rejection / Cancel Reason"), selected.reject_reason]]
                  : []),
              ].map(([label, val]) => (
                <div key={label} className="preview-list-item d-flex justify-content-between py-2 border-bottom">
                  <span className="fw-semibold">{label}</span>
                  <span className="text-end">{val}</span>
                </div>
              ))}
            </div>

            {selected.prescription && (
              <div className="p-3 rounded border bg-light mt-3">
                <h6 className="fw-bold mb-2">
                  <i className="las la-file-prescription me-1 text--base" />
                  {t("Shared Prescription & Doctor Notes")}
                </h6>
                {selected.prescription.notes && (
                  <p className="mb-2" style={{ whiteSpace: "pre-line" }}>
                    {selected.prescription.notes}
                  </p>
                )}
                {selected.prescription_url && (
                  <a
                    href={selected.prescription_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn--base btn-sm d-inline-block"
                    style={{ padding: "6px 14px", fontSize: "13px" }}
                  >
                    <i className="las la-download me-1" />
                    {selected.prescription.original_name || t("Download Prescription")}
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </AdminModal>

      {/* Cancel Appointment Modal */}
      <AdminModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={t("Cancel Appointment")}
      >
        {cancelTarget && (
          <form onSubmit={handleCancelBooking}>
            <p className="small text-muted mb-3">
              {t("Are you sure you want to cancel your appointment with")}{" "}
              <strong>{cancelTarget.doctor_id?.name || t("your doctor")}</strong> ({cancelTarget.date})?
            </p>
            <div className="form-group mb-3">
              <label className="mb-1">{t("Reason for cancellation (Optional)")}</label>
              <textarea
                className="form--control"
                rows={3}
                placeholder={t("e.g., Schedule conflict, feeling better, etc.")}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
            <div className="d-flex justify-content-end gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCancelTarget(null)}
              >
                {t("Keep Appointment")}
              </button>
              <button type="submit" className="btn btn-danger" disabled={canceling}>
                {canceling ? t("Canceling...") : t("Confirm Cancellation")}
              </button>
            </div>
          </form>
        )}
      </AdminModal>

      {/* Write Review Modal */}
      <AdminModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewTarget
            ? `${t("Rate & Review")} ${reviewTarget.doctor_id?.name || t("Doctor")}`
            : ""
        }
      >
        {reviewTarget && (
          <form onSubmit={handleSubmitReview}>
            <div className="text-center mb-3">
              <p className="small text-muted mb-2">{t("How was your consultation experience?")}</p>
              <div className="d-inline-flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="btn p-1 border-0 bg-transparent"
                    aria-label={`${star} stars`}
                  >
                    <i
                      className={star <= rating ? "fas fa-star text-warning" : "far fa-star text-muted"}
                      style={{ fontSize: 28 }}
                    />
                  </button>
                ))}
              </div>
              <div className="small fw-semibold mt-1 text--base">
                {rating} / 5 {t("Stars")}
              </div>
            </div>

            <div className="form-group mb-3">
              <label className="mb-2 d-block">{t("Would you recommend this doctor?")}</label>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={recommend ? "btn--base small" : "btn btn-outline-secondary btn-sm"}
                  onClick={() => setRecommend(true)}
                >
                  <i className="fas fa-thumbs-up me-1" /> {t("Yes")}
                </button>
                <button
                  type="button"
                  className={!recommend ? "btn btn-danger btn-sm" : "btn btn-outline-secondary btn-sm"}
                  onClick={() => setRecommend(false)}
                >
                  <i className="fas fa-thumbs-down me-1" /> {t("No")}
                </button>
              </div>
            </div>

            <div className="form-group mb-3">
              <label className="mb-1">{t("Your Review (Optional)")}</label>
              <textarea
                className="form--control"
                rows={4}
                maxLength={1000}
                placeholder={t("Share details about the doctor's communication, care, and wait time...")}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>

            <div className="d-flex justify-content-end gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setReviewTarget(null)}
              >
                {t("Cancel")}
              </button>
              <button type="submit" className="btn--base" disabled={submittingReview}>
                {submittingReview ? t("Submitting...") : t("Submit Review")}
              </button>
            </div>
          </form>
        )}
      </AdminModal>
    </div>
  );
}

export default function UserMyBookingsPage() {
  return (
    <Suspense fallback={<div className="p-4 text-center">Loading...</div>}>
      <UserMyBookingsInner />
    </Suspense>
  );
}

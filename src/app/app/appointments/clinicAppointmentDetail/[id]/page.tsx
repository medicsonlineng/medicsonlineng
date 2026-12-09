"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { getGatewayDisplayLabel } from "@/lib/payment-gateways";

interface TaxRow {
  title: string;
  type?: string;
  value?: number;
  amount: number;
}

interface ApptDetail {
  id: number;
  appointment_date: string;
  appointment_time: string;
  duration?: number;
  status: string;
  reason?: string;
  total_amount: number;
  service_amount: number;
  service_price?: number;
  advance_paid_amount?: number;
  cancellation_charge?: number;
  cancellation_type?: string;
  cancellation_charge_amount?: number;
  appointment_extra_info?: string;
  meet_link?: string | null;
  join_video_link?: string | null;
  start_video_link?: string | null;
  meeting_type?: "google_meet" | "zoom" | null;
  doctor_google_connected?: boolean;
  organizer_fallback_ready?: boolean;
  organizer_scope_missing?: boolean;
  organizer_email?: string | null;
  payment_method_label?: string;
  patient?: {
    id: number;
    full_name: string;
    email?: string;
    mobile?: string;
    profile_image?: string;
  };
  other_patient?: {
    id: number;
    full_name: string;
    contactNumber?: string;
    relation?: string;
  } | null;
  doctor?: {
    id: number;
    full_name: string;
    email?: string;
    mobile?: string;
    profile_image?: string;
  };
  clinic?: {
    id: number;
    name: string;
    address?: string;
    contact_number?: string;
    image?: string;
  };
  service?: {
    id: number;
    name: string;
    charges: number;
    duration_min?: number;
    is_video_consult?: number;
    file_url?: string;
  };
  uploaded_reports?: Array<{ id: number; name?: string; url: string }>;
  transaction?: {
    payment_status: number;
    advance_payment_status?: number;
    transaction_type?: string;
    discount_amount?: number;
    discount_type?: string;
    discount_value?: number;
    inclusive_tax_price?: number;
    tax_percentage?: string;
    inclusive_tax?: string;
    total_amount: number;
  };
  encounter?: { id: number; status: number; encounter_date: string };
  soap?: { subjective?: string; objective?: string; assessment?: string; plan?: string };
  prescriptions?: Array<{ id: number; name: string; frequency: string; duration: string; instruction: string }>;
  bodycharts?: Array<{ id: number; name?: string; image_url?: string; description?: string }>;
  billing?: {
    id: number;
    bed_charges?: number;
    final_tax_amount?: number;
    final_total_amount?: number;
    payment_status?: number;
    tax_data?: string;
  };
  bedAllocations?: Array<{
    id: number;
    bed_name?: string;
    bed_type_name?: string;
    assign_date?: string;
    discharge_date?: string;
    charge?: number;
  }>;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-warning-subtle text-warning" },
  confirmed: { label: "Confirmed", cls: "bg-primary-subtle text-primary" },
  check_in: { label: "Check In", cls: "bg-info-subtle text-info" },
  checkout: { label: "Completed / Checkout", cls: "bg-success-subtle text-success" },
  cancelled: { label: "Cancelled", cls: "bg-danger-subtle text-danger" },
};

function parseTaxJson(raw?: string | null): TaxRow[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && (x.status === undefined || Number(x.status) === 1))
      .map((x) => ({
        title: String(x.title || "Tax"),
        type: x.type ? String(x.type) : "percent",
        value: Number(x.value || 0),
        amount: Number(x.amount || 0),
      }));
  } catch {
    return [];
  }
}

function formatDateDisplay(dStr: string): string {
  if (!dStr) return "-";
  const d = new Date(dStr);
  if (isNaN(d.getTime())) return dStr;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function formatTime12h(tStr: string): string {
  if (!tStr) return "-";
  const [hh, mm] = tStr.slice(0, 5).split(":");
  const h = Number(hh);
  if (!Number.isFinite(h)) return tStr;
  return `${h % 12 || 12}:${mm || "00"} ${h >= 12 ? "PM" : "AM"}`;
}

export default function BackendAppointmentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id || 0);
  const [data, setData] = useState<ApptDetail | null>(null);
  const [currency, setCurrency] = useState("₦");
  const [loading, setLoading] = useState(true);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [showTaxBreakdown, setShowTaxBreakdown] = useState(false);

  const loadAppointment = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/backend/appointments?id=${id}`, {
        credentials: "include",
        cache: "no-store",
      });
      const d = await res.json();
      if (d.status) {
        setData(d.data);
        setCurrency(d.currency?.currency_symbol || "₦");
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAppointment();
  }, [loadAppointment]);

  const handleGenerateVideoLink = async () => {
    setGeneratingLink(true);
    try {
      const res = await fetch("/api/backend/telemed/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "generate_meeting", appointment_id: id }),
      });
      const j = await res.json();
      if (j.status) {
        toast.success(j.message);
        loadAppointment();
      } else {
        toast.error(j.message || "Unable to generate video link.");
      }
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleStatusAction = async (nextStatus?: string, nextPaymentStatus?: number) => {
    setUpdatingStatus(true);
    try {
      const res = await fetch("/api/backend/appointments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          id,
          ...(nextStatus ? { status: nextStatus } : {}),
          ...(nextPaymentStatus !== undefined ? { payment_status: nextPaymentStatus } : {}),
        }),
      });
      const d = await res.json();
      if (!d.status) return toast.error(d.message || "Update failed.");
      toast.success(d.message || "Appointment updated.");
      loadAppointment();
    } finally {
      setUpdatingStatus(false);
    }
  };

  const fmt = (val: unknown) =>
    `${currency}${Number(val || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  if (loading) {
    return (
      <div className="text-center py-5">
        <div className="spinner-border text-primary" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="alert alert-warning">
        Appointment not found. <Link href="/app/appointments">Back to Appointments</Link>
      </div>
    );
  }

  const stInfo = STATUS_BADGE[data.status] || {
    label: data.status,
    cls: "bg-secondary-subtle text-secondary",
  };
  const payStatus = Number(data.billing?.payment_status ?? data.transaction?.payment_status ?? 0);
  const advPaid = Number(data.advance_paid_amount || 0);
  const servicePrice = Number(data.service_price ?? data.service?.charges ?? data.service_amount ?? 0);
  const serviceTotal = Number(data.service_amount || data.total_amount || 0);
  const discountAmt = Number(data.transaction?.discount_amount || 0);
  const inclusiveTaxPrice = Number(data.transaction?.inclusive_tax_price || 0);
  const exclusiveTaxes = parseTaxJson(data.billing?.tax_data || data.transaction?.tax_percentage);
  const exclusiveTaxTotal =
    Number(data.billing?.final_tax_amount ?? 0) ||
    exclusiveTaxes.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalPayable = Number(data.total_amount || serviceTotal + exclusiveTaxTotal);
  const bedCharges = Number(data.billing?.bed_charges || 0);
  const finalTotal = Number(data.billing?.final_total_amount || totalPayable + bedCharges);
  const remainingAmount = Math.max(0, finalTotal - advPaid);
  const cancelCharge = Number(data.cancellation_charge_amount || 0);
  const paidSoFar = payStatus === 1 ? finalTotal : advPaid;
  const refundAmount =
    data.status === "cancelled" && paidSoFar > 0
      ? Math.max(0, paidSoFar - cancelCharge)
      : null;

  const paymentMethodLabel =
    data.payment_method_label ||
    (data.transaction?.transaction_type
      ? getGatewayDisplayLabel(String(data.transaction.transaction_type))
      : "—");

  const videoUrl = data.meet_link || data.start_video_link || data.join_video_link;
  const isGoogleMeet =
    data.meeting_type === "google_meet" ||
    Boolean(data.meet_link) ||
    String(videoUrl || "").includes("meet.google.com");

  return (
    <div className="d-flex flex-column gap-4">
      {/* Top Toolbar (PHP appointment_detail.blade.php parity) */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex align-items-center gap-3">
          <Link href="/app/appointments" className="btn btn-sm btn-outline-secondary">
            <i className="ph ph-caret-left me-1" /> Back
          </Link>
          <div>
            <h4 className="fw-bold mb-0">Appointment #{data.id}</h4>
            <small className="text-muted">Consultation &amp; billing breakdown</small>
          </div>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          {["pending", "confirmed"].includes(data.status) && (
            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => handleStatusAction("check_in")}
              className="btn btn-sm btn-info text-white"
            >
              <i className="ph ph-sign-in me-1" /> Check In
            </button>
          )}
          {data.status === "check_in" && (
            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => handleStatusAction("checkout")}
              className="btn btn-sm btn-success"
            >
              <i className="ph ph-check-circle me-1" /> Checkout &amp; Close
            </button>
          )}
          {data.status === "checkout" && payStatus === 0 && (
            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => handleStatusAction(undefined, 1)}
              className="btn btn-sm btn-outline-success"
            >
              <i className="ph ph-currency-circle-dollar me-1" /> Mark Payment Paid
            </button>
          )}
          {videoUrl ? (
            <a
              href={String(videoUrl)}
              target="_blank"
              rel="noreferrer"
              className={`btn btn-sm ${isGoogleMeet ? "btn-info text-white" : "btn-success"}`}
            >
              <i className="ph ph-video-camera me-1" />
              {isGoogleMeet ? "Start Google Meet" : "Join Zoom"}
            </a>
          ) : (
            data.service?.is_video_consult === 1 &&
            !["cancelled", "checkout"].includes(data.status) && (
              <button
                type="button"
                disabled={generatingLink}
                onClick={handleGenerateVideoLink}
                className="btn btn-sm btn-outline-success"
              >
                <i className="ph ph-video-camera-plus me-1" />
                {generatingLink ? "Generating..." : "Generate Video Link"}
              </button>
            )
          )}
          {data.encounter && (
            <Link
              href={`/app/encounter/encounter-detail-page/${data.encounter.id}`}
              className="btn btn-sm btn-primary"
            >
              <i className="ph ph-squares-four me-1" /> Encounter #{data.encounter.id}
            </Link>
          )}
          {payStatus === 1 && data.status === "checkout" && (
            <a
              href={`/api/frontend/invoice/${data.id}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-outline-primary"
            >
              <i className="ph ph-file-pdf me-1" /> Download Invoice
            </a>
          )}
        </div>
      </div>

      {/* Card 1: Patient Info + Clinic + Status Header Card */}
      <div className="card border-0 shadow-sm">
        <div className="card-body p-4">
          <div className="row g-3 align-items-center">
            <div className="col-lg-6">
              <div className="d-flex align-items-center gap-3">
                <img
                  src={data.patient?.profile_image || "/img/avatar/avatar.webp"}
                  width={70}
                  height={70}
                  className="rounded-pill object-fit-cover border flex-shrink-0"
                  alt={data.patient?.full_name || "Patient"}
                />
                <div className="min-w-0">
                  <div className="d-flex align-items-center gap-2 mb-1">
                    <h5 className="fw-bold mb-0 text-truncate">{data.patient?.full_name || "Patient"}</h5>
                    {data.patient?.id && (
                      <Link
                        href={`/app/customers/patient_detail/${data.patient.id}`}
                        className="text-primary"
                        title="View Patient Profile"
                      >
                        <i className="ph ph-arrow-square-out" />
                      </Link>
                    )}
                  </div>
                  <div className="text-muted small">{data.patient?.email || "—"}</div>
                  {data.patient?.mobile && (
                    <div className="text-muted small mt-1">
                      <i className="ph ph-phone me-1" />
                      {data.patient.mobile}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="col-lg-6">
              <div className="d-flex flex-wrap align-items-center justify-content-lg-end gap-3">
                <div className="d-flex align-items-center gap-3">
                  <img
                    src={data.clinic?.image || "/img/clinic.png"}
                    width={52}
                    height={52}
                    className="rounded-pill object-fit-cover border flex-shrink-0"
                    alt={data.clinic?.name || "Clinic"}
                  />
                  <div>
                    <div className="fw-bold">{data.clinic?.name || "Clinic"}</div>
                    <small className="text-muted d-block">{data.clinic?.address || ""}</small>
                  </div>
                </div>
                <span className={`badge rounded-pill px-3 py-2 fs-6 fw-semibold ${stInfo.cls}`}>
                  {stInfo.label}
                </span>
              </div>
            </div>
          </div>

          {data.status === "cancelled" && data.reason && (
            <div className="alert alert-danger mt-3 mb-0 py-2 px-3 small">
              <strong>Cancellation Reason:</strong> {data.reason}
            </div>
          )}
        </div>
      </div>

      {/* Card 2: Appointment Details & Payment Info Card (2-Row PHP Bordered Box) */}
      <div className="card border-0 shadow-sm">
        <div className="card-body p-4">
          <div className="row g-4 align-items-center">
            <div className="col-md-4 col-sm-6">
              <div className="small text-muted mb-1">Appointment Date</div>
              <div className="fw-bold">{formatDateDisplay(data.appointment_date)}</div>
            </div>
            <div className="col-md-4 col-sm-6">
              <div className="small text-muted mb-1">Appointment Time</div>
              <div className="fw-bold">{formatTime12h(data.appointment_time)}</div>
            </div>
            <div className="col-md-4">
              <div className="small text-muted mb-1">Doctor</div>
              <div className="d-flex align-items-center gap-3">
                <img
                  src={data.doctor?.profile_image || "/img/avatar/avatar.webp"}
                  width={48}
                  height={48}
                  className="rounded-pill object-fit-cover border flex-shrink-0"
                  alt={data.doctor?.full_name || "Doctor"}
                />
                <div className="min-w-0">
                  <div className="fw-bold text-truncate">Dr. {data.doctor?.full_name || "Doctor"}</div>
                  <small className="text-muted d-block text-truncate">{data.doctor?.email || "—"}</small>
                </div>
              </div>
            </div>
          </div>

          <div className="border-top my-4" />

          <div className="row g-4">
            <div className="col-md-3 col-sm-6">
              <div className="small text-muted mb-1">Payment Status</div>
              <span
                className={`badge rounded-pill px-3 py-2 ${
                  data.status === "cancelled" && paidSoFar > 0
                    ? "bg-info-subtle text-info"
                    : payStatus === 1
                    ? "bg-success-subtle text-success"
                    : advPaid > 0
                    ? "bg-primary-subtle text-primary"
                    : "bg-warning-subtle text-warning"
                }`}
              >
                {data.status === "cancelled" && paidSoFar > 0
                  ? advPaid > 0 && payStatus !== 1
                    ? "Advance Refunded"
                    : "Refunded"
                  : payStatus === 1
                  ? "Paid"
                  : advPaid > 0
                  ? "Advance Paid"
                  : "Pending"}
              </span>
            </div>

            <div className="col-md-3 col-sm-6">
              <div className="small text-muted mb-1">Payment Method</div>
              <div className="fw-bold text-primary">{paymentMethodLabel}</div>
            </div>

            <div className="col-md-3 col-sm-6">
              <div className="small text-muted mb-1">Contact Number</div>
              <div className="fw-bold">{data.patient?.mobile || "—"}</div>
            </div>

            <div className="col-md-3 col-sm-6">
              <div className="small text-muted mb-1">Duration</div>
              <div className="fw-bold">{data.duration || data.service?.duration_min || 30} min</div>
            </div>
          </div>

          {(data.other_patient || data.appointment_extra_info || (data.uploaded_reports?.length ?? 0) > 0) && (
            <>
              <div className="border-top my-4" />
              <div className="row g-3">
                {data.other_patient && (
                  <div className="col-md-4">
                    <div className="small text-muted mb-1">Booked For (Other Patient)</div>
                    <div className="fw-semibold">
                      {data.other_patient.full_name}
                      {data.other_patient.relation && (
                        <span className="badge bg-secondary-subtle text-secondary ms-2">
                          {data.other_patient.relation}
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {data.appointment_extra_info && (
                  <div className="col-md-8">
                    <div className="small text-muted mb-1">Medical History / Patient Note</div>
                    <p className="mb-0 small">{data.appointment_extra_info}</p>
                  </div>
                )}
                {data.uploaded_reports && data.uploaded_reports.length > 0 && (
                  <div className="col-12">
                    <div className="small text-muted mb-2">Uploaded Medical Reports</div>
                    <div className="d-flex flex-wrap gap-2">
                      {data.uploaded_reports.map((rep) => (
                        <a
                          key={rep.id}
                          href={rep.url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-outline-primary"
                        >
                          <i className="ph ph-file-pdf me-1" /> {rep.name || `Report #${rep.id}`}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Card 3: Services Card (PHP appointment_detail.blade.php) */}
      <div className="card border-0 shadow-sm">
        <div className="card-header bg-transparent border-bottom py-3">
          <h6 className="fw-bold mb-0 text-body">Services</h6>
        </div>
        <div className="card-body p-4">
          <div className="rounded-3 border bg-body-tertiary p-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center gap-3">
              <img
                src={data.service?.file_url || "/img/frontend/service-placeholder.jpg"}
                width={72}
                height={72}
                className="rounded-pill object-fit-cover border flex-shrink-0"
                alt={data.service?.name || "Service"}
              />
              <div>
                <h6 className="fw-bold mb-1 text-body">{data.service?.name || "Medical Consultation"}</h6>
                <div className="d-flex flex-wrap align-items-center gap-2 small">
                  <span className="text-muted">{fmt(servicePrice)} × 1</span>
                  {inclusiveTaxPrice > 0 && (
                    <span className="badge bg-info-subtle text-info">
                      Incl. Tax {fmt(inclusiveTaxPrice)}
                    </span>
                  )}
                  {discountAmt > 0 && (
                    <span className="badge bg-danger-subtle text-danger">
                      Discount -{fmt(discountAmt)}
                    </span>
                  )}
                  {data.service?.is_video_consult === 1 && (
                    <span className="badge bg-primary-subtle text-primary">
                      <i className="ph ph-video-camera me-1" /> Telemed
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="text-end">
              <div className="small text-muted">Subtotal</div>
              <div className="fs-5 fw-bold text-primary">{fmt(serviceTotal)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Card 4: Bed Allocations Card (shown when Bed Allocations exist) */}
      {data.bedAllocations && data.bedAllocations.length > 0 && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-transparent border-bottom py-3">
            <h6 className="fw-bold mb-0 text-body">Bed Allocations</h6>
          </div>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Bed / Room</th>
                  <th>Bed Type</th>
                  <th>Assign Date</th>
                  <th>Discharge Date</th>
                  <th className="text-end">Charge</th>
                </tr>
              </thead>
              <tbody>
                {data.bedAllocations.map((b) => (
                  <tr key={b.id}>
                    <td className="fw-semibold">{b.bed_name || `Bed #${b.id}`}</td>
                    <td>{b.bed_type_name || "—"}</td>
                    <td>{formatDateDisplay(b.assign_date || "")}</td>
                    <td>{b.discharge_date ? formatDateDisplay(b.discharge_date) : "Active"}</td>
                    <td className="text-end fw-bold">{fmt(b.charge)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Card 5: Taxes & Payment Summary Card (PHP Bottom Billing & Refund Card) */}
      <div className="card border-0 shadow-sm">
        <div className="card-header bg-transparent border-bottom py-3">
          <h6 className="fw-bold mb-0 text-body">Taxes &amp; Payment Summary</h6>
        </div>
        <div className="card-body p-4 d-flex flex-column gap-3">
          <div className="d-flex justify-content-between">
            <span className="text-muted">Service Amount</span>
            <span className="fw-semibold">{fmt(serviceTotal)}</span>
          </div>

          {discountAmt > 0 && (
            <div className="d-flex justify-content-between text-danger">
              <span>Discount Amount</span>
              <span className="fw-semibold">- {fmt(discountAmt)}</span>
            </div>
          )}

          {(exclusiveTaxTotal > 0 || exclusiveTaxes.length > 0) && (
            <div>
              <div className="d-flex justify-content-between align-items-center">
                <button
                  type="button"
                  onClick={() => setShowTaxBreakdown((v) => !v)}
                  className="btn btn-link btn-sm p-0 text-decoration-none text-muted"
                >
                  Tax <i className={`ph ph-caret-${showTaxBreakdown ? "up" : "down"} ms-1`} />
                </button>
                <span className="fw-semibold">{fmt(exclusiveTaxTotal)}</span>
              </div>
              {showTaxBreakdown && exclusiveTaxes.length > 0 && (
                <div className="mt-2 ps-3 border-start d-flex flex-column gap-1 small text-muted">
                  {exclusiveTaxes.map((t, idx) => (
                    <div key={idx} className="d-flex justify-content-between">
                      <span>
                        {t.title} ({t.type === "percent" ? `${t.value}%` : fmt(t.value)})
                      </span>
                      <span>{fmt(t.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="d-flex justify-content-between">
            <span className="fw-semibold">Total Payable Amount</span>
            <span className="fw-semibold">{fmt(totalPayable)}</span>
          </div>

          {bedCharges > 0 && (
            <>
              <div className="border-top" />
              <div className="d-flex justify-content-between">
                <span className="text-muted">Bed Total</span>
                <span className="fw-semibold">{fmt(bedCharges)}</span>
              </div>
            </>
          )}

          <div className="border-top pt-2 d-flex justify-content-between align-items-center">
            <span className="fw-bold fs-6">Final Total Amount</span>
            <span className="fw-bold fs-5 text-primary">{fmt(finalTotal)}</span>
          </div>

          {advPaid > 0 && (
            <div className="rounded-3 border bg-body-tertiary p-3 d-flex flex-column gap-2 small">
              <div className="d-flex justify-content-between">
                <span className="text-muted">Advance Paid</span>
                <span className="fw-semibold text-success">{fmt(advPaid)}</span>
              </div>
              {data.status !== "cancelled" && (
                <div className="d-flex justify-content-between align-items-center">
                  <span>
                    Remaining Amount{" "}
                    <span
                      className={`badge ms-2 ${
                        payStatus === 1 ? "bg-success-subtle text-success" : "bg-warning-subtle text-warning"
                      }`}
                    >
                      {payStatus === 1 ? "Paid" : "Pending"}
                    </span>
                  </span>
                  <span className="fw-bold">{fmt(remainingAmount)}</span>
                </div>
              )}
            </div>
          )}

          {/* PHP Refund Detail Box (when cancelled & paid/charge > 0) */}
          {refundAmount !== null && (
            <div className="rounded-3 border p-3 mt-1">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h6 className="mb-0 fw-bold text-body">Refund of {fmt(refundAmount)}</h6>
                <span className="badge bg-success-subtle text-success">Refund Completed</span>
              </div>
              <div className="d-flex flex-column gap-2 small">
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Payment Method</span>
                  <span className="text-primary fw-semibold">{paymentMethodLabel}</span>
                </div>
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Price Paid</span>
                  <span className="fw-semibold">{fmt(paidSoFar)}</span>
                </div>
                {cancelCharge > 0 && (
                  <div className="d-flex justify-content-between">
                    <span className="text-muted">
                      Cancellation Fee (
                      {data.cancellation_type === "fixed"
                        ? fmt(data.cancellation_charge)
                        : `${data.cancellation_charge || 0}%`}
                      )
                    </span>
                    <span className="fw-semibold text-danger">- {fmt(cancelCharge)}</span>
                  </div>
                )}
                <div className="d-flex justify-content-between bg-success-subtle text-success rounded px-3 py-2 mt-1 fw-bold">
                  <span>Refund Amount</span>
                  <span>{fmt(refundAmount)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Encounter Clinical Preview Card (SOAP / Prescriptions / Body Charts when encounter exists) */}
      {data.encounter && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-transparent border-bottom py-3 d-flex justify-content-between align-items-center">
            <h6 className="fw-bold mb-0 text-body">Clinical Encounter #{data.encounter.id}</h6>
            <Link
              href={`/app/encounter/encounter-detail-page/${data.encounter.id}`}
              className="btn btn-sm btn-outline-primary"
            >
              Manage Encounter
            </Link>
          </div>
          <div className="card-body p-4 d-flex flex-column gap-3">
            {data.soap && (
              <div>
                <h6 className="small text-uppercase text-muted fw-bold mb-2">SOAP Summary</h6>
                <div className="row g-2 small">
                  <div className="col-md-6">
                    <div className="p-2 rounded bg-body-tertiary">
                      <strong>Subjective:</strong> {data.soap.subjective || "—"}
                    </div>
                  </div>
                  <div className="col-md-6">
                    <div className="p-2 rounded bg-body-tertiary">
                      <strong>Objective:</strong> {data.soap.objective || "—"}
                    </div>
                  </div>
                  <div className="col-md-6">
                    <div className="p-2 rounded bg-body-tertiary">
                      <strong>Assessment:</strong> {data.soap.assessment || "—"}
                    </div>
                  </div>
                  <div className="col-md-6">
                    <div className="p-2 rounded bg-body-tertiary">
                      <strong>Plan:</strong> {data.soap.plan || "—"}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {data.prescriptions && data.prescriptions.length > 0 && (
              <div>
                <h6 className="small text-uppercase text-muted fw-bold mb-2">Prescriptions</h6>
                <div className="table-responsive">
                  <table className="table table-sm table-bordered mb-0">
                    <thead>
                      <tr>
                        <th>Medicine</th>
                        <th>Frequency</th>
                        <th>Duration</th>
                        <th>Instruction</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.prescriptions.map((p) => (
                        <tr key={p.id}>
                          <td className="fw-semibold">{p.name}</td>
                          <td>{p.frequency}</td>
                          <td>{p.duration} days</td>
                          <td>{p.instruction}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {!data.soap && (!data.prescriptions || data.prescriptions.length === 0) && (
              <div className="small text-muted">
                No SOAP notes or prescriptions recorded yet. Open Encounter Dashboard to add clinical findings.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

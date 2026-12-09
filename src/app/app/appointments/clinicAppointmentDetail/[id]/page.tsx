"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";

export default function ClinicAppointmentDetailPage() {
  const params = useParams();
  const id = Number(params?.id || 0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<any>(null);
  const [currency, setCurrency] = useState("₦");
  const [loading, setLoading] = useState(true);
  const [generatingLink, setGeneratingLink] = useState(false);

  const loadAppointment = useCallback(() => {
    if (!id) return;
    fetch(`/api/backend/appointments?id=${id}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status) {
          setData(d.data);
          setCurrency(d.currency?.symbol || d.currency?.currency_symbol || "₦");
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    loadAppointment();
  }, [loadAppointment]);

  const handleGenerateMeeting = async () => {
    setGeneratingLink(true);
    try {
      const res = await fetch("/api/backend/telemed/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
        <div>
          <Link href="/app/appointments" className="text-muted small text-decoration-none">
            <i className="ph ph-arrow-left me-1" /> Back to Appointments
          </Link>
          <h4 className="fw-bold mb-0 mt-1">Appointment #{data.id} Details</h4>
        </div>
        <div className="d-flex gap-2">
          {data.encounter && (
            <Link
              href={`/app/encounter/encounter-detail-page/${data.encounter.id}`}
              className="btn btn-sm btn-primary"
            >
              <i className="ph ph-stethoscope me-1" /> Open Encounter Dashboard
            </Link>
          )}
          <a
            href={`/api/frontend/invoice/${data.id}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-sm btn-outline-primary"
          >
            <i className="ph ph-file-pdf me-1" /> Download Invoice PDF
          </a>
        </div>
      </div>

      <div className="row g-4">
        {/* Left: Patient, Clinic, Doctor & Clinical Summary */}
        <div className="col-lg-8 d-flex flex-column gap-4">
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="row g-3">
                <div className="col-md-6">
                  <div className="small text-muted text-uppercase fw-semibold mb-2">Patient Information</div>
                  <div className="d-flex align-items-center gap-3">
                    <img
                      src={data.patient?.profile_image || "/img/avatar/avatar.webp"}
                      width={52}
                      height={52}
                      className="rounded-circle object-fit-cover"
                      alt="Patient"
                    />
                    <div>
                      <h6 className="mb-0 fw-bold">{data.patient?.full_name || "Patient"}</h6>
                      <div className="small text-muted">{data.patient?.email}</div>
                      <div className="small text-muted">{data.patient?.mobile}</div>
                    </div>
                  </div>
                </div>
                <div className="col-md-6">
                  <div className="small text-muted text-uppercase fw-semibold mb-2">Doctor & Clinic</div>
                  <div className="d-flex align-items-center gap-3">
                    <img
                      src={data.doctor?.profile_image || "/img/avatar/avatar.webp"}
                      width={52}
                      height={52}
                      className="rounded-circle object-fit-cover"
                      alt="Doctor"
                    />
                    <div>
                      <h6 className="mb-0 fw-bold">Dr. {data.doctor?.full_name || "Doctor"}</h6>
                      <div className="small text-primary fw-semibold">{data.clinic?.name}</div>
                      <div className="small text-muted">{data.clinic?.address}</div>
                    </div>
                  </div>
                </div>
              </div>

              <hr />
              <div className="row g-3 small">
                <div className="col-md-3">
                  <span className="text-muted d-block">Date</span>
                  <strong>{data.appointment_date}</strong>
                </div>
                <div className="col-md-3">
                  <span className="text-muted d-block">Time</span>
                  <strong>{data.appointment_time}</strong>
                </div>
                <div className="col-md-3">
                  <span className="text-muted d-block">Service</span>
                  <strong>{data.service?.name}</strong>
                </div>
                <div className="col-md-3">
                  <span className="text-muted d-block">Status</span>
                  <span className="badge bg-primary text-capitalize">{data.status}</span>
                </div>
              </div>

              {(() => {
                const startUrl = String(data.meet_link || data.start_video_link || data.join_video_link || "");
                const joinUrl = String(data.meet_link || data.join_video_link || data.start_video_link || "");
                const isGoogleMeet =
                  data.meeting_type === "google_meet" ||
                  Boolean(data.meet_link) ||
                  startUrl.includes("meet.google.com");

                if (startUrl) {
                  return (
                    <div className="alert alert-info mt-3 mb-0 d-flex flex-wrap align-items-center justify-content-between gap-2">
                      <div>
                        <i className="ph ph-video-camera me-2" />
                        <strong>
                          Telemed Video Consultation ({isGoogleMeet ? "Google Meet" : "Zoom"})
                        </strong>
                        <div className="small text-muted mt-1 text-break">
                          Patient Join URL: <code>{joinUrl}</code>
                        </div>
                      </div>
                      <div className="d-flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(joinUrl);
                            toast.success("Video consultation link copied!");
                          }}
                          className="btn btn-sm btn-outline-secondary"
                        >
                          <i className="ph ph-copy me-1" /> Copy Link
                        </button>
                        <button
                          type="button"
                          disabled={generatingLink}
                          onClick={handleGenerateMeeting}
                          className="btn btn-sm btn-outline-primary"
                        >
                          {generatingLink ? "Regenerating..." : "Regenerate Link"}
                        </button>
                        <a
                          href={startUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm btn-primary"
                        >
                          {isGoogleMeet ? "Start Google Meet" : "Start Zoom Meeting"}
                        </a>
                      </div>
                    </div>
                  );
                }

                if (data.service?.is_video_consult === 1 && !["cancelled", "checkout"].includes(data.status)) {
                  return (
                    <div className="alert alert-warning mt-3 mb-0 d-flex flex-wrap align-items-center justify-content-between gap-2">
                      <div>
                        <i className="ph ph-video-camera me-2" />
                        <strong>Video Consultation Enabled</strong> — no meeting link generated yet.
                        {data.doctor_google_connected === false && (
                          <div className="small text-muted mt-1">
                            {data.organizer_fallback_ready ? (
                              <span>
                                Doctor has not linked Google Calendar — click <strong>Generate Meeting Link</strong> to create the Google Meet room via the connected Admin / Clinic Organizer account.
                              </span>
                            ) : data.organizer_scope_missing ? (
                              <span className="text-danger">
                                Admin Organizer ({data.organizer_email || "Google Account"}) is connected without Calendar permission (<code>calendar.events</code>). Reconnect under{" "}
                                <Link href="/app/my-profile?tab=google" className="fw-semibold">
                                  My Profile → Google Calendar &amp; Meet
                                </Link>{" "}
                                and tick the Google Calendar permission checkbox.
                              </span>
                            ) : (
                              <span>
                                If using Google Meet, either the doctor or Admin Organizer must connect Google Calendar under{" "}
                                <Link href="/app/my-profile?tab=google" className="fw-semibold">
                                  My Profile → Google Calendar &amp; Meet
                                </Link>
                                .
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={generatingLink}
                        onClick={handleGenerateMeeting}
                        className="btn btn-sm btn-primary"
                      >
                        <i className="ph ph-video-camera-plus me-1" />
                        {generatingLink ? "Generating..." : "Generate Meeting Link"}
                      </button>
                    </div>
                  );
                }
                return null;
              })()}
            </div>
          </div>

          {/* SOAP Record */}
          {data.soap && (
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-transparent fw-bold">SOAP Clinical Notes</div>
              <div className="card-body row g-3 small">
                <div className="col-md-6">
                  <strong className="text-primary">Subjective:</strong>
                  <p className="mb-0 text-muted">{data.soap.subjective || "-"}</p>
                </div>
                <div className="col-md-6">
                  <strong className="text-primary">Objective:</strong>
                  <p className="mb-0 text-muted">{data.soap.objective || "-"}</p>
                </div>
                <div className="col-md-6">
                  <strong className="text-primary">Assessment:</strong>
                  <p className="mb-0 text-muted">{data.soap.assessment || "-"}</p>
                </div>
                <div className="col-md-6">
                  <strong className="text-primary">Plan:</strong>
                  <p className="mb-0 text-muted">{data.soap.plan || "-"}</p>
                </div>
              </div>
            </div>
          )}

          {/* Prescriptions */}
          {data.prescriptions?.length > 0 && (
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-transparent fw-bold">Prescriptions</div>
              <div className="table-responsive">
                <table className="table table-sm mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Medicine</th>
                      <th>Frequency</th>
                      <th>Duration</th>
                      <th>Qty</th>
                      <th>Instruction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.prescriptions.map((p: Record<string, unknown>) => (
                      <tr key={Number(p.id)}>
                        <td className="fw-semibold">{String(p.name)}</td>
                        <td>{String(p.frequency || "-")}</td>
                        <td>{String(p.duration || "-")} days</td>
                        <td>{String(p.quantity || 1)}</td>
                        <td>{String(p.instruction || "-")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Body Charts */}
          {data.bodycharts?.length > 0 && (
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-transparent fw-bold">Annotated Body Charts</div>
              <div className="card-body row g-3">
                {data.bodycharts.map((bc: Record<string, unknown>) => (
                  <div key={Number(bc.id)} className="col-md-6">
                    <div className="border rounded p-2">
                      <img
                        src={String(bc.image_url)}
                        alt={String(bc.name)}
                        className="img-fluid rounded mb-2"
                        style={{ maxHeight: 220, objectFit: "contain", width: "100%" }}
                      />
                      <div className="fw-semibold small">{String(bc.name)}</div>
                      <div className="text-muted" style={{ fontSize: 12 }}>{String(bc.description || "")}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Payment Summary */}
        <div className="col-lg-4">
          <div className="card border-0 shadow-sm">
            <div className="card-header bg-transparent fw-bold">Payment Summary</div>
            <div className="card-body d-flex flex-column gap-2 small">
              <div className="d-flex justify-content-between">
                <span className="text-muted">Service Price</span>
                <strong>{currency}{Number(data.service_price || data.service_amount || 0).toFixed(2)}</strong>
              </div>
              {Number(data.transaction?.inclusive_tax_price || 0) > 0 && (
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Inclusive Tax</span>
                  <strong>{currency}{Number(data.transaction.inclusive_tax_price).toFixed(2)}</strong>
                </div>
              )}
              {Number(data.transaction?.discount_amount || 0) > 0 && (
                <div className="d-flex justify-content-between text-success">
                  <span>Discount</span>
                  <strong>-{currency}{Number(data.transaction.discount_amount).toFixed(2)}</strong>
                </div>
              )}
              {Number(data.billing?.bed_charges || 0) > 0 && (
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Bed Charges</span>
                  <strong>{currency}{Number(data.billing.bed_charges).toFixed(2)}</strong>
                </div>
              )}
              <hr className="my-1" />
              <div className="d-flex justify-content-between fs-6">
                <span className="fw-bold">Total Amount</span>
                <span className="fw-bold text-primary">
                  {currency}{Number(data.billing?.final_total_amount || data.total_amount || 0).toFixed(2)}
                </span>
              </div>
              <div className="d-flex justify-content-between mt-2">
                <span className="text-muted">Method</span>
                <span className="text-uppercase fw-semibold">{String(data.transaction?.transaction_type || "cash")}</span>
              </div>
              <div className="d-flex justify-content-between">
                <span className="text-muted">Payment Status</span>
                <span
                  className={`badge ${
                    Number(data.transaction?.payment_status) === 1 ? "bg-success" : "bg-warning text-dark"
                  }`}
                >
                  {Number(data.transaction?.payment_status) === 1 ? "Paid" : "Pending"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

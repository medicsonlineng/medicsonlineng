"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";

const EVENT_PLACEHOLDERS = [
  "{{appointment_id}}",
  "{{patient_name}}",
  "{{doctor_name}}",
  "{{clinic_name}}",
  "{{service_name}}",
  "{{appointment_date}}",
  "{{appointment_time}}",
  "{{appointment_desc}}",
];

interface DoctorGoogleSyncStatus {
  id: number;
  name: string;
  email: string;
  connected: boolean;
  scope_missing?: boolean;
  google_email: string | null;
}

interface OrganizerStatusSummary {
  connected: boolean;
  scope_ok: boolean;
  scope_missing: boolean;
  email: string | null;
}

export function TelemedTab({
  values,
  setVal,
  setMultiple,
  onSavePairs,
  saving,
}: {
  values: Record<string, string>;
  setVal: (k: string, v: string) => void;
  setMultiple: (patch: Record<string, string>) => void;
  onSavePairs: (pairs: Record<string, string>, message?: string) => Promise<void>;
  saving: boolean;
}) {
  const [testingZoom, setTestingZoom] = useState(false);
  const [zoomResult, setZoomResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [doctorStatuses, setDoctorStatuses] = useState<DoctorGoogleSyncStatus[]>([]);
  const [myGoogleStatus, setMyGoogleStatus] = useState<{
    connected: boolean;
    calendar_scope_missing?: boolean;
    google_email?: string | null;
  }>({
    connected: false,
    calendar_scope_missing: false,
    google_email: null,
  });
  const [organizerStatus, setOrganizerStatus] = useState<OrganizerStatusSummary | null>(null);

  useEffect(() => {
    fetch("/api/backend/telemed/google", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.status) {
          setDoctorStatuses(Array.isArray(d.doctor_statuses) ? d.doctor_statuses : []);
          setMyGoogleStatus({
            connected: Boolean(d.connected),
            calendar_scope_missing: Boolean(d.calendar_scope_missing),
            google_email: d.google_email || null,
          });
          if (d.organizer_status) setOrganizerStatus(d.organizer_status);
        }
      })
      .catch(() => undefined);
  }, []);

  const googleMeetEnabled = (values.google_meet_method || "0") === "1";
  const zoomEnabled = (values.is_zoom || "0") === "1";

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";
  const oauthCallbackUrl = `${origin}/api/backend/telemed/google`;

  const toggleGoogleMeet = (checked: boolean) => {
    if (checked) {
      setMultiple({ google_meet_method: "1", is_zoom: "0" });
    } else {
      setMultiple({
        google_meet_method: "0",
        google_clientid: "",
        google_secret_key: "",
        google_appname: "",
        google_event: "",
        content: "",
      });
    }
  };

  const toggleZoom = (checked: boolean) => {
    if (checked) {
      setMultiple({ is_zoom: "1", google_meet_method: "0" });
    } else {
      setMultiple({
        is_zoom: "0",
        account_id: "",
        client_id: "",
        client_secret: "",
      });
    }
  };

  const appendPlaceholder = (field: "google_event" | "content", token: string) => {
    const prev = values[field] || "";
    setVal(field, prev ? `${prev} ${token}` : token);
  };

  const handleTestZoom = async () => {
    setTestingZoom(true);
    setZoomResult(null);
    try {
      const res = await fetch("/api/backend/telemed/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test_zoom",
          account_id: values.account_id || "",
          client_id: values.client_id || "",
          client_secret: values.client_secret || "",
        }),
      });
      const d = await res.json();
      setZoomResult({ ok: Boolean(d.status), message: d.message || "Zoom check complete." });
      if (d.status) toast.success(d.message);
      else toast.error(d.message || "Zoom check failed.");
    } catch {
      toast.error("Network error testing Zoom connection.");
    } finally {
      setTestingZoom(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (googleMeetEnabled) {
      if (
        !(values.google_clientid || "").trim() ||
        !(values.google_secret_key || "").trim() ||
        !(values.google_appname || "").trim() ||
        !(values.google_event || "").trim()
      ) {
        toast.error(
          "Please fill Google Client ID, Google Client Secret Key, App Name, and Event Title."
        );
        return;
      }
    }
    if (zoomEnabled) {
      if (
        !(values.account_id || "").trim() ||
        !(values.client_id || "").trim() ||
        !(values.client_secret || "").trim()
      ) {
        toast.error("Please fill Zoom Account ID, Client ID, and Client Secret.");
        return;
      }
    }

    await onSavePairs(
      {
        google_meet_method: googleMeetEnabled ? "1" : "0",
        google_clientid: values.google_clientid || "",
        google_secret_key: values.google_secret_key || "",
        google_appname: values.google_appname || "",
        google_event: values.google_event || "",
        content: values.content || "",
        google_meet_organizer_fallback: values.google_meet_organizer_fallback === "0" ? "0" : "1",
        google_meet_open_access: values.google_meet_open_access === "1" ? "1" : "0",
        is_zoom: zoomEnabled ? "1" : "0",
        account_id: values.account_id || "",
        client_id: values.client_id || "",
        client_secret: values.client_secret || "",
      },
      "Telemed video consultation settings saved!"
    );
  };

  return (
    <form onSubmit={handleSubmit} className="d-flex flex-column gap-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-2 border-bottom">
        <div>
          <h6 className="fw-bold mb-1">Telemed Service Settings (Google Meet &amp; Zoom)</h6>
          <small className="text-muted">
            Configure your active video consultation provider matching PHP Online Service Settings.
          </small>
        </div>
        <Link href="/app/my-profile?tab=google" className="btn btn-sm btn-outline-primary">
          <i className="ph ph-plugs-connected me-1" />
          {myGoogleStatus.connected ? `Connected (${myGoogleStatus.google_email || "Google"})` : "Connect Doctor Google Calendar"}
        </Link>
      </div>

      {/* Google Meet Toggle Block — exact OnlineServicePage.vue layout */}
      <div className="border rounded-3 overflow-hidden">
        <div className="d-flex justify-content-between align-items-center px-3 py-3 bg-body-tertiary">
          <div className="d-flex align-items-center gap-2">
            <span
              className="rounded-circle bg-primary-subtle text-primary d-inline-flex align-items-center justify-content-center"
              style={{ width: 34, height: 34 }}
            >
              <i className="ph ph-video-camera fs-5" />
            </span>
            <div>
              <label htmlFor="category-google_meet_method" className="fw-semibold mb-0 d-block">
                Google Meet
              </label>
              <small className="text-muted">Create Google Calendar + Meet links on telemed bookings</small>
            </div>
          </div>
          <div className="form-check form-switch m-0">
            <input
              id="category-google_meet_method"
              type="checkbox"
              className="form-check-input"
              checked={googleMeetEnabled}
              onChange={(e) => toggleGoogleMeet(e.target.checked)}
            />
          </div>
        </div>

        {googleMeetEnabled && (
          <div className="p-4 border-top bg-body">
            <div className="alert alert-info py-2 px-3 small mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <strong>OAuth Authorized Redirect URI:</strong>{" "}
                <code className="ms-1">{oauthCallbackUrl}</code>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-outline-primary py-0 px-2"
                onClick={() => {
                  navigator.clipboard?.writeText(oauthCallbackUrl);
                  toast.success("Copied OAuth redirect URI!");
                }}
              >
                <i className="ph ph-copy me-1" /> Copy URI
              </button>
            </div>

            <div className="alert alert-warning py-2 px-3 small mb-3">
              <strong>Google OAuth Consent &amp; Verification Note:</strong> Google Calendar (<code>calendar.events</code>) is a sensitive scope. If doctors see{" "}
              <em>&ldquo;Access blocked: medicsonline.ng has not completed the Google verification process&rdquo;</em>, open{" "}
              <strong>Google Cloud Console → Google Auth Platform → Audience</strong> and either:
              <ul className="mb-0 mt-1 ps-3">
                <li>
                  Add each connecting doctor&apos;s Google email under <strong>Test users</strong> while Publishing Status is <strong>Testing</strong>, or switch User Type to <strong>Internal</strong> if all staff use Workspace emails.
                </li>
                <li>
                  Enable the <strong>Clinic / Admin Organizer Fallback</strong> below and connect one Test User / Organizer Google account in My Profile so all doctors receive real Google Meet rooms (with Doctor &amp; Patient invited as attendees) while public App Verification completes.
                </li>
              </ul>
            </div>

            <div className="border rounded-3 p-3 mb-3 bg-body-tertiary d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <label htmlFor="google_meet_organizer_fallback" className="fw-semibold small mb-0 d-block">
                  Use Clinic / Admin Organizer Calendar Fallback
                </label>
                <small className="text-muted">
                  If an individual doctor hasn&apos;t connected Google Calendar yet, auto-create the Google Meet event via the Clinic Admin or Platform Admin&apos;s connected Google account (inviting both Doctor &amp; Patient as attendees).
                </small>
              </div>
              <div className="form-check form-switch m-0">
                <input
                  id="google_meet_organizer_fallback"
                  type="checkbox"
                  className="form-check-input"
                  checked={(values.google_meet_organizer_fallback ?? "1") !== "0"}
                  onChange={(e) => setVal("google_meet_organizer_fallback", e.target.checked ? "1" : "0")}
                />
              </div>
            </div>

            {organizerStatus?.connected && organizerStatus.scope_missing && (
              <div className="alert alert-danger py-2 px-3 small mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
                <div>
                  <i className="ph ph-warning-circle me-1" />
                  <strong>Organizer Calendar Permission Missing:</strong> Admin/Clinic account (
                  <strong>{organizerStatus.email || "Connected Google Account"}</strong>) connected without ticking the{" "}
                  <code>calendar.events</code> permission box, so Google Meet creation for unlinked doctors will fail until reconnected.
                </div>
                <Link href="/app/my-profile?tab=google" className="btn btn-sm btn-danger">
                  Reconnect &amp; Grant Calendar Box
                </Link>
              </div>
            )}

            {organizerStatus?.connected && organizerStatus.scope_ok && (
              <div className="alert alert-success py-2 px-3 small mb-3">
                <i className="ph ph-check-circle me-1" />
                <strong>Organizer Fallback Ready:</strong> Unlinked doctors will auto-generate Google Meet links using{" "}
                <strong>{organizerStatus.email || "Connected Admin Organizer"}</strong>.
              </div>
            )}

            <div className="border rounded-3 p-3 mb-3 bg-body-tertiary d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <label htmlFor="google_meet_open_access" className="fw-semibold small mb-0 d-block">
                  Workspace Meet Open Access (<code>accessType: OPEN</code>)
                </label>
                <small className="text-muted">
                  For Google Workspace organizers only: requests <code>meetings.space.settings</code> so unlinked doctors &amp; patients can join without knocking when Workspace Admin allows hostless entry.
                </small>
              </div>
              <div className="form-check form-switch m-0">
                <input
                  id="google_meet_open_access"
                  type="checkbox"
                  className="form-check-input"
                  checked={(values.google_meet_open_access || "0") === "1"}
                  onChange={(e) => setVal("google_meet_open_access", e.target.checked ? "1" : "0")}
                />
              </div>
            </div>

            {organizerStatus?.connected &&
              organizerStatus.email?.toLowerCase().endsWith("@gmail.com") && (
                <div className="alert alert-secondary py-2 px-3 small mb-3">
                  <div className="fw-semibold mb-1">
                    <i className="ph ph-info me-1" />
                    Important: Host Joining Rule on Personal <code>@gmail.com</code> Accounts ({organizerStatus.email})
                  </div>
                  <div>
                    Google requires a personal <code>@gmail.com</code> organizer to join or admit guests if they aren&apos;t signed in as the host — free Gmail does not support disabling <em>&ldquo;Host must join first&rdquo;</em> via API. For completely host-free consultations by unlinked doctors:
                    <ul className="mb-0 mt-1 ps-3">
                      <li>
                        Add each doctor&apos;s Gmail in <strong>Google Cloud Console → Test users</strong> so doctors connect Google directly (each doctor becomes host of their own meetings), <strong>OR</strong>
                      </li>
                      <li>
                        Use a <strong>Google Workspace</strong> organizer account (with <em>Host must join before anyone else</em> turned OFF in Workspace Admin), <strong>OR</strong>
                      </li>
                      <li>
                        Switch to <strong>Zoom</strong> below (uses <code>join_before_host: true</code> automatically and needs no per-doctor OAuth linking).
                      </li>
                    </ul>
                  </div>
                </div>
              )}

            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">
                  Google Client ID <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  required
                  placeholder="xxxxxx.apps.googleusercontent.com"
                  value={values.google_clientid || ""}
                  onChange={(e) => setVal("google_clientid", e.target.value)}
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold">
                  Google Client Secret Key <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  required
                  placeholder="GOCSPX-..."
                  value={values.google_secret_key || ""}
                  onChange={(e) => setVal("google_secret_key", e.target.value)}
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold">
                  Google App Name <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  required
                  placeholder="MedicsOnline Telemed"
                  value={values.google_appname || ""}
                  onChange={(e) => setVal("google_appname", e.target.value)}
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold">
                  Google Event Title <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  required
                  placeholder="{{service_name}} — {{patient_name}}"
                  value={values.google_event || ""}
                  onChange={(e) => setVal("google_event", e.target.value)}
                />
              </div>

              <div className="col-12">
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
                  <label className="form-label small fw-semibold mb-0">
                    Google Event Description / Content
                  </label>
                  <div className="d-flex flex-wrap gap-1">
                    {EVENT_PLACEHOLDERS.map((tok) => (
                      <button
                        key={tok}
                        type="button"
                        onClick={() => appendPlaceholder("content", tok)}
                        className="badge border-0 bg-primary-subtle text-primary cursor-pointer"
                        title="Insert placeholder into description"
                      >
                        + {tok}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={4}
                  className="form-control"
                  placeholder="Appointment #{{appointment_id}} for {{patient_name}} with {{doctor_name}} at {{clinic_name}} on {{appointment_date}} at {{appointment_time}}."
                  value={values.content || ""}
                  onChange={(e) => setVal("content", e.target.value)}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Zoom Toggle Block — exact OnlineServicePage.vue layout */}
      <div className="border rounded-3 overflow-hidden">
        <div className="d-flex justify-content-between align-items-center px-3 py-3 bg-body-tertiary">
          <div className="d-flex align-items-center gap-2">
            <span
              className="rounded-circle bg-info-subtle text-info d-inline-flex align-items-center justify-content-center"
              style={{ width: 34, height: 34 }}
            >
              <i className="ph ph-monitor-play fs-5" />
            </span>
            <div>
              <label htmlFor="category-is_zoom" className="fw-semibold mb-0 d-block">
                Zoom Video Conferencing
              </label>
              <small className="text-muted">Server-to-Server OAuth Zoom meetings with host &amp; patient join URLs</small>
            </div>
          </div>
          <div className="form-check form-switch m-0">
            <input
              id="category-is_zoom"
              type="checkbox"
              className="form-check-input"
              checked={zoomEnabled}
              onChange={(e) => toggleZoom(e.target.checked)}
            />
          </div>
        </div>

        {zoomEnabled && (
          <div className="p-4 border-top bg-body">
            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">
                  Account ID <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  required
                  placeholder="Zoom Server-to-Server Account ID"
                  value={values.account_id || ""}
                  onChange={(e) => setVal("account_id", e.target.value)}
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold">
                  Client ID <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  required
                  placeholder="Zoom OAuth Client ID"
                  value={values.client_id || ""}
                  onChange={(e) => setVal("client_id", e.target.value)}
                />
              </div>

              <div className="col-md-6">
                <label className="form-label small fw-semibold">
                  Client Secret <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  className="form-control"
                  required
                  placeholder="Zoom OAuth Client Secret"
                  value={values.client_secret || ""}
                  onChange={(e) => setVal("client_secret", e.target.value)}
                />
              </div>

              <div className="col-md-6 d-flex align-items-end">
                <button
                  type="button"
                  onClick={handleTestZoom}
                  disabled={testingZoom}
                  className="btn btn-outline-info"
                >
                  <i className="ph ph-plugs me-1" />
                  {testingZoom ? "Verifying Zoom..." : "Test Zoom OAuth Connection"}
                </button>
              </div>
            </div>

            {zoomResult && (
              <div
                className={`alert ${zoomResult.ok ? "alert-success" : "alert-danger"} py-2 px-3 small mt-3 mb-0`}
              >
                {zoomResult.message}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Doctor Google Calendar & Meet Sync Readiness Overview */}
      {googleMeetEnabled && doctorStatuses.length > 0 && (
        <div className="border rounded-3 p-3">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h6 className="fw-semibold mb-0">Doctor Google Calendar &amp; Meet Sync Status</h6>
              <small className="text-muted">
                Doctors must connect their Google Calendar once in My Profile → Google Calendar &amp; Meet to auto-generate Google Meet links.
              </small>
            </div>
            <span className="badge bg-primary-subtle text-primary">
              {doctorStatuses.filter((d) => d.connected).length} / {doctorStatuses.length} Connected
            </span>
          </div>
          <div className="table-responsive" style={{ maxHeight: 240 }}>
            <table className="table table-sm table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Google Calendar Account</th>
                  <th>Meet Sync</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {doctorStatuses.map((doc) => (
                  <tr key={doc.id}>
                    <td className="small fw-semibold">
                      {doc.name}
                      <div className="text-muted fw-normal" style={{ fontSize: 11 }}>{doc.email}</div>
                    </td>
                    <td className="small">{doc.google_email || (doc.connected ? "Connected" : "-")}</td>
                    <td>
                      <span
                        className={`badge ${
                          doc.scope_missing
                            ? "bg-danger-subtle text-danger"
                            : doc.connected
                            ? "bg-success-subtle text-success"
                            : "bg-warning-subtle text-warning"
                        }`}
                      >
                        {doc.scope_missing ? "Missing Calendar Scope" : doc.connected ? "Connected" : "Not Connected"}
                      </span>
                    </td>
                    <td className="text-end">
                      {doc.connected ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger py-0 px-2"
                          onClick={async () => {
                            const res = await fetch("/api/backend/telemed/google", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "disconnect_doctor", doctor_id: doc.id }),
                            });
                            const j = await res.json();
                            if (j.status) {
                              toast.success(j.message);
                              setDoctorStatuses((prev) =>
                                prev.map((x) => (x.id === doc.id ? { ...x, connected: false, google_email: null } : x))
                              );
                            } else {
                              toast.error(j.message || "Unable to disconnect doctor.");
                            }
                          }}
                        >
                          Disconnect
                        </button>
                      ) : (
                        <span className="small text-muted">Doctor signs in via My Profile</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="pt-2 d-flex justify-content-end">
        <button type="submit" disabled={saving} className="btn btn-primary px-4">
          <i className="ph ph-floppy-disk me-1" />
          {saving ? "Saving..." : "Save Telemed Settings"}
        </button>
      </div>
    </form>
  );
}

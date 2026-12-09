"use client";

import React, { useEffect, useRef, useState } from "react";

const DEFAULT_EVENT_TITLE = "{{service_name}}";
const DEFAULT_QUILL_CONTENT = [
  "<p>New appointment</p>",
  "<p>Your have new appointment on</p>",
  "<p>Date: {{appointment_date}}, Time: {{appointment_time}}, Patient: {{patient_name}}</p>",
  "<p>Clinic: {{clinic_name}}</p>",
  "<p>Appointment Description: {{appointment_desc}}</p>",
  "<p>Thank you.</p>",
].join("");

type FieldErrors = Partial<
  Record<
    | "google_clientid"
    | "google_secret_key"
    | "google_appname"
    | "google_event"
    | "account_id"
    | "client_id"
    | "client_secret",
    string
  >
>;

/**
 * Renders the PHP OnlineServicePage.vue Telemed Service Setting form cleanly in Light and Dark themes.
 */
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
  const [errors, setErrors] = useState<FieldErrors>({});
  const editorRef = useRef<HTMLDivElement | null>(null);
  const initializedDefaults = useRef(false);

  const googleMeetEnabled = String(values.google_meet_method || "0") === "1";
  const zoomEnabled = String(values.is_zoom || "0") === "1";

  useEffect(() => {
    if (initializedDefaults.current) return;
    if (Object.keys(values).length === 0) return;
    initializedDefaults.current = true;
    const patch: Record<string, string> = {};
    if (!values.google_event) patch.google_event = DEFAULT_EVENT_TITLE;
    if (!values.content) patch.content = DEFAULT_QUILL_CONTENT;
    if (Object.keys(patch).length > 0) {
      setMultiple(patch);
    }
  }, [values, setMultiple]);

  useEffect(() => {
    const el = editorRef.current;
    if (!el || !googleMeetEnabled) return;
    const nextHtml = values.content || DEFAULT_QUILL_CONTENT;
    if (document.activeElement !== el && el.innerHTML !== nextHtml) {
      el.innerHTML = nextHtml;
    }
  }, [googleMeetEnabled, values.content]);

  const handleGoogleMeetChange = (checked: boolean) => {
    setErrors({});
    if (checked) {
      setMultiple({ google_meet_method: "1", is_zoom: "0" });
    } else {
      setMultiple({ google_meet_method: "0", is_zoom: "1" });
    }
  };

  const handleZoomChange = (checked: boolean) => {
    setErrors({});
    if (checked) {
      setMultiple({ is_zoom: "1", google_meet_method: "0" });
    } else {
      setMultiple({ is_zoom: "0", google_meet_method: "1" });
    }
  };

  const execFormat = (command: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false);
    if (editorRef.current) {
      setVal("content", editorRef.current.innerHTML);
    }
  };

  const validate = (): boolean => {
    const nextErrors: FieldErrors = {};
    if (googleMeetEnabled) {
      if (!(values.google_clientid || "").trim()) {
        nextErrors.google_clientid = "Must be a valid Google Client ID";
      }
      if (!(values.google_secret_key || "").trim()) {
        nextErrors.google_secret_key = "Must be a valid Google SecretKey";
      }
      if (!(values.google_appname || "").trim()) {
        nextErrors.google_appname = "Must be a valid Google Appname";
      }
    }
    if (zoomEnabled) {
      if (!(values.account_id || "").trim()) {
        nextErrors.account_id = "Zoom Account ID is Required";
      }
      if (!(values.client_id || "").trim()) {
        nextErrors.client_id = "Zoom Client ID is Required";
      }
      if (!(values.client_secret || "").trim()) {
        nextErrors.client_secret = "Zoom Client Secret key is Required";
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const payload: Record<string, string> = {
      is_telemed_setting: values.is_telemed_setting === "0" ? "0" : "1",
      google_meet_method: googleMeetEnabled ? "1" : "0",
      is_zoom: zoomEnabled ? "1" : "0",
    };

    const rawContent = (editorRef.current?.innerHTML ?? values.content ?? "").trim();
    if (rawContent) {
      payload.content = rawContent;
      payload.google_event = (values.google_event || DEFAULT_EVENT_TITLE).trim();
    } else if ((values.google_event || "").trim()) {
      payload.google_event = (values.google_event || "").trim();
    }

    const optionalFields = [
      "google_clientid",
      "google_secret_key",
      "google_appname",
      "account_id",
      "client_id",
      "client_secret",
    ] as const;

    for (const key of optionalFields) {
      const v = (values[key] || "").trim();
      if (v !== "") {
        payload[key] = v;
      }
    }

    await onSavePairs(payload, "Telemed Service Setting updated successfully.");
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4 className="mb-0 d-flex align-items-center gap-2">
          <i className="fa-solid fa-coins ph ph-coins" />
          <span>Telemed Service Setting</span>
        </h4>
      </div>

      <div className="row g-3">
        {/* Google Meet Switch Row */}
        <div className="col-12">
          <div className="form-group border-bottom pb-3">
            <div className="d-flex justify-content-between align-items-center">
              <label className="form-label m-0" htmlFor="google_meet">
                Google Meet Configuration
              </label>
              <div className="form-check form-switch m-0">
                <input
                  className="form-check-input"
                  name="google_meet_method"
                  id="google_meet"
                  type="checkbox"
                  checked={googleMeetEnabled}
                  onChange={(e) => handleGoogleMeetChange(e.target.checked)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Google Meet Fields */}
        {googleMeetEnabled && (
          <>
            <div className="col-md-4">
              <div className="form-group">
                <label className="form-label" htmlFor="google_clientid">
                  Google Meet Client ID
                </label>
                <input
                  type="text"
                  className="form-control"
                  id="google_clientid"
                  name="google_clientid"
                  placeholder="Google Meet Client ID"
                  value={values.google_clientid || ""}
                  onChange={(e) => setVal("google_clientid", e.target.value)}
                />
                {errors.google_clientid && <p className="text-danger small mt-1 mb-0">{errors.google_clientid}</p>}
              </div>
            </div>

            <div className="col-md-4">
              <div className="form-group">
                <label className="form-label" htmlFor="google_secret_key">
                  Google Meet Client Secret
                </label>
                <input
                  type="text"
                  className="form-control"
                  id="google_secret_key"
                  name="google_secret_key"
                  placeholder="Google Meet Client Secret"
                  value={values.google_secret_key || ""}
                  onChange={(e) => setVal("google_secret_key", e.target.value)}
                />
                {errors.google_secret_key && <p className="text-danger small mt-1 mb-0">{errors.google_secret_key}</p>}
              </div>
            </div>

            <div className="col-md-4">
              <div className="form-group">
                <label className="form-label" htmlFor="google_appname">
                  App Name
                </label>
                <input
                  type="text"
                  className="form-control"
                  id="google_appname"
                  name="google_appname"
                  placeholder="App Name"
                  value={values.google_appname || ""}
                  onChange={(e) => setVal("google_appname", e.target.value)}
                />
                {errors.google_appname && <p className="text-danger small mt-1 mb-0">{errors.google_appname}</p>}
              </div>
            </div>

            <div className="col-12">
              <div className="form-group">
                <label className="form-label" htmlFor="google_event">
                  Google Event title
                </label>
                <input
                  type="text"
                  className="form-control"
                  id="google_event"
                  name="google_event"
                  value={values.google_event ?? DEFAULT_EVENT_TITLE}
                  onChange={(e) => setVal("google_event", e.target.value)}
                />
                {errors.google_event && <p className="text-danger small mt-1 mb-0">{errors.google_event}</p>}
              </div>
            </div>

            <div className="col-12">
              <div className="form-group">
                <label className="form-label" htmlFor="google_event_description">
                  Google Event Description
                </label>
                <div className="border rounded overflow-hidden bg-body">
                  <div className="d-flex flex-wrap align-items-center gap-1 px-2 py-1 border-bottom bg-body-tertiary">
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-body text-decoration-none fw-bold px-2 py-1"
                      title="Bold"
                      onClick={() => execFormat("bold")}
                    >
                      B
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-body text-decoration-none fst-italic px-2 py-1"
                      title="Italic"
                      onClick={() => execFormat("italic")}
                    >
                      I
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-body text-decoration-underline px-2 py-1"
                      title="Underline"
                      onClick={() => execFormat("underline")}
                    >
                      U
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-body text-decoration-line-through px-2 py-1"
                      title="Strike"
                      onClick={() => execFormat("strikeThrough")}
                    >
                      S
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-body text-decoration-none px-2 py-1"
                      title="Ordered List"
                      onClick={() => execFormat("insertOrderedList")}
                    >
                      <i className="ph ph-list-numbers" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-body text-decoration-none px-2 py-1"
                      title="Bullet List"
                      onClick={() => execFormat("insertUnorderedList")}
                    >
                      <i className="ph ph-list-bullets" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-link text-body text-decoration-none px-2 py-1"
                      title="Clear Formatting"
                      onClick={() => execFormat("removeFormat")}
                    >
                      <i className="ph ph-eraser" />
                    </button>
                  </div>
                  <div
                    id="google_event_description"
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    className="p-3 small"
                    style={{ minHeight: 165, outline: "none" }}
                    onInput={(e) => setVal("content", (e.currentTarget as HTMLDivElement).innerHTML)}
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {/* Zoom Switch Row */}
        <div className="col-12">
          <div className="form-group border-bottom pb-3">
            <div className="d-flex justify-content-between align-items-center">
              <label className="form-label m-0" htmlFor="category-zoom">
                Zoom
              </label>
              <div className="form-check form-switch m-0">
                <input
                  className="form-check-input"
                  name="is_zoom"
                  id="category-zoom"
                  type="checkbox"
                  checked={zoomEnabled}
                  onChange={(e) => handleZoomChange(e.target.checked)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Zoom Fields */}
        {zoomEnabled && (
          <>
            <div className="col-md-4">
              <div className="form-group">
                <label className="form-label" htmlFor="account_id">
                  Account ID
                </label>
                <input
                  type="text"
                  className="form-control"
                  id="account_id"
                  name="account_id"
                  value={values.account_id || ""}
                  onChange={(e) => setVal("account_id", e.target.value)}
                />
                {errors.account_id && <p className="text-danger small mt-1 mb-0">{errors.account_id}</p>}
              </div>
            </div>

            <div className="col-md-4">
              <div className="form-group">
                <label className="form-label" htmlFor="client_id">
                  Client ID
                </label>
                <input
                  type="text"
                  className="form-control"
                  id="client_id"
                  name="client_id"
                  value={values.client_id || ""}
                  onChange={(e) => setVal("client_id", e.target.value)}
                />
                {errors.client_id && <p className="text-danger small mt-1 mb-0">{errors.client_id}</p>}
              </div>
            </div>

            <div className="col-md-4">
              <div className="form-group">
                <label className="form-label" htmlFor="client_secret">
                  Client Secret Key
                </label>
                <input
                  type="text"
                  className="form-control"
                  id="client_secret"
                  name="client_secret"
                  value={values.client_secret || ""}
                  onChange={(e) => setVal("client_secret", e.target.value)}
                />
                {errors.client_secret && <p className="text-danger small mt-1 mb-0">{errors.client_secret}</p>}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="d-grid d-md-block setting-footer mt-4">
        <button type="submit" disabled={saving} className="btn btn-primary" name="submit">
          {saving ? (
            <>
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
              Loading...
            </>
          ) : (
            "Submit"
          )}
        </button>
      </div>
    </form>
  );
}

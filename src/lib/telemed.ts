import { connectDB } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { BRAND_NAME, getSettingsMap, resolveGoogleOAuthConfig } from "@/lib/settings";
import { Appointment, Clinic, ClinicsService, User } from "@/models";

export interface TelemedMeetingResult {
  provider: "zoom" | "google_meet";
  start_video_link: string;
  join_video_link: string;
  meet_link?: string | null;
  google_event_id?: string | null;
  google_organizer_user_id?: number | null;
}

interface StoredGoogleToken {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  created_at?: number;
  google_email?: string;
}

export function applyTelemedPlaceholders(
  template: string,
  vars: Record<string, string | number | undefined>
): string {
  return String(template || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) =>
    vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ""
  );
}

/**
 * Formats clinic/appointment local date & time (Y-m-d + H:i[:s]) for Google Calendar API with timeZone.
 */
function buildCalendarWindow(
  dateStr: string,
  timeStr: string,
  durationMinutes = 30
): { startLocal: string; endLocal: string; startIso: string } {
  const cleanDate = String(dateStr || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const hhmmss = String(timeStr || "09:00").trim();
  const normalizedTime = /^\d{2}:\d{2}$/.test(hhmmss) ? `${hhmmss}:00` : hhmmss.slice(0, 8);
  const startLocal = `${cleanDate}T${normalizedTime}`;

  const [y, m, d] = cleanDate.split("-").map(Number);
  const [hh, mm, ss] = normalizedTime.split(":").map(Number);
  const baseMs = Date.UTC(y || 2025, (m || 1) - 1, d || 1, hh || 9, mm || 0, ss || 0);
  const endDt = new Date(baseMs + Math.max(5, Number(durationMinutes || 30)) * 60_000);
  const endLocal = [
    `${endDt.getUTCFullYear()}-${String(endDt.getUTCMonth() + 1).padStart(2, "0")}-${String(endDt.getUTCDate()).padStart(2, "0")}`,
    `${String(endDt.getUTCHours()).padStart(2, "0")}:${String(endDt.getUTCMinutes()).padStart(2, "0")}:${String(endDt.getUTCSeconds()).padStart(2, "0")}`,
  ].join("T");

  return {
    startLocal,
    endLocal,
    startIso: `${startLocal}Z`,
  };
}

/**
 * Verifies Zoom Server-to-Server OAuth credentials.
 */
export async function verifyZoomCredentials(
  accountId: string,
  clientId: string,
  clientSecret: string
): Promise<{ ok: boolean; token?: string; message: string }> {
  if (!accountId || !clientId || !clientSecret) {
    return { ok: false, message: "Zoom Account ID, Client ID, and Client Secret are required." };
  }
  try {
    const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const tokenRes = await fetch(
      `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`,
      {
        method: "POST",
        headers: { Authorization: `Basic ${authHeader}` },
      }
    );
    const json = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      reason?: string;
      error?: string;
    };
    if (!tokenRes.ok || !json.access_token) {
      return {
        ok: false,
        message: json.reason || json.error || `Zoom OAuth rejected credentials (HTTP ${tokenRes.status}).`,
      };
    }
    return { ok: true, token: json.access_token, message: "Zoom Server-to-Server OAuth connected successfully!" };
  } catch (err) {
    return { ok: false, message: (err as Error)?.message || "Zoom connection error." };
  }
}

/**
 * Resolves & refreshes doctor's Google OAuth2 access token matching PHP SettingController::storeToken / getClient.
 */
export async function resolveGoogleAccessTokenForDoctor(doctorId?: number): Promise<string | null> {
  if (!doctorId) return null;
  await connectDB();
  const doc = await User.findOne({ id: doctorId }).lean<{
    google_access_token?: string;
    is_telmet?: number;
  }>();
  if (!doc?.google_access_token) return null;

  let parsed: StoredGoogleToken = {};
  try {
    const raw = JSON.parse(doc.google_access_token);
    if (typeof raw === "object" && raw !== null) parsed = raw as StoredGoogleToken;
  } catch {
    return doc.google_access_token;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const createdAt = Number(parsed.created_at || 0);
  const expiresIn = Number(parsed.expires_in || 3600);
  const isExpired = !parsed.access_token || (createdAt > 0 && nowSec >= createdAt + expiresIn - 60);

  if (!isExpired && parsed.access_token) {
    return parsed.access_token;
  }

  if (!parsed.refresh_token) return parsed.access_token || null;

  const settings = await getSettingsMap();
  const { clientId, clientSecret } = resolveGoogleOAuthConfig(settings, "telemed");
  if (!clientId || !clientSecret) return parsed.access_token || null;

  try {
    const refreshRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: parsed.refresh_token,
        grant_type: "refresh_token",
      }),
    });
    if (!refreshRes.ok) return parsed.access_token || null;
    const fresh = (await refreshRes.json()) as { access_token?: string; expires_in?: number };
    if (!fresh.access_token) return parsed.access_token || null;

    const updatedToken: StoredGoogleToken = {
      ...parsed,
      access_token: fresh.access_token,
      refresh_token: parsed.refresh_token,
      expires_in: Number(fresh.expires_in || 3600),
      created_at: nowSec,
    };
    await User.updateOne(
      { id: doctorId },
      { $set: { google_access_token: JSON.stringify(updatedToken), is_telmet: 1 } }
    );
    return fresh.access_token;
  } catch {
    return parsed.access_token || null;
  }
}

/**
 * Resolves Doctor's Google Calendar token first, or falls back to Clinic Admin / Super Admin organizer calendar
 * when `google_meet_organizer_fallback === "1"` is enabled in Admin Telemed Settings.
 */
export async function resolveGoogleCalendarTokenWithFallback(opts: {
  doctorId?: number;
  clinicId?: number;
}): Promise<{ token: string | null; organizerUserId: number | null }> {
  if (opts.doctorId) {
    const docToken = await resolveGoogleAccessTokenForDoctor(opts.doctorId);
    if (docToken) {
      return { token: docToken, organizerUserId: opts.doctorId };
    }
  }

  const settings = await getSettingsMap();
  if (settings.google_meet_organizer_fallback !== "1") {
    return { token: null, organizerUserId: null };
  }

  await connectDB();
  if (opts.clinicId) {
    const clinicDoc = await Clinic.findOne({ id: opts.clinicId }).select("vendor_id").lean<{ vendor_id?: number }>();
    if (clinicDoc?.vendor_id) {
      const vendorToken = await resolveGoogleAccessTokenForDoctor(Number(clinicDoc.vendor_id));
      if (vendorToken) {
        return { token: vendorToken, organizerUserId: Number(clinicDoc.vendor_id) };
      }
    }
  }

  const organizer = await User.findOne({
    is_telmet: 1,
    google_access_token: { $ne: null },
    user_type: { $in: ["admin", "demo_admin", "vendor"] },
    deleted_at: null,
  })
    .select("id")
    .sort({ id: 1 })
    .lean<{ id: number }>();

  if (organizer?.id) {
    const orgToken = await resolveGoogleAccessTokenForDoctor(Number(organizer.id));
    if (orgToken) {
      return { token: orgToken, organizerUserId: Number(organizer.id) };
    }
  }

  return { token: null, organizerUserId: null };
}

/**
 * Generates a Zoom Server-to-Server OAuth video meeting matching KiviCare getzoomVideoUrl().
 */
export async function createZoomMeeting(opts: {
  topic: string;
  startTimeIso: string;
  durationMinutes: number;
  agenda?: string;
  timeZone?: string;
}): Promise<TelemedMeetingResult | null> {
  try {
    const settings = await getSettingsMap();
    if (settings.is_zoom !== "1") return null;
    const check = await verifyZoomCredentials(
      settings.account_id || "",
      settings.client_id || "",
      settings.client_secret || ""
    );
    if (!check.ok || !check.token) return null;

    const meetingRes = await fetch("https://api.zoom.us/v2/users/me/meetings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${check.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        topic: opts.topic || "MedicsOnline Video Consultation",
        type: 2,
        start_time: opts.startTimeIso,
        timezone: opts.timeZone || settings.default_time_zone || "UTC",
        duration: opts.durationMinutes || 30,
        agenda: opts.agenda || "Online medical consultation via MedicsOnline",
        settings: {
          host_video: true,
          participant_video: true,
          join_before_host: true,
          mute_upon_entry: false,
        },
      }),
    });

    if (!meetingRes.ok) return null;
    const meeting = (await meetingRes.json()) as { start_url?: string; join_url?: string };
    if (meeting.start_url && meeting.join_url) {
      return {
        provider: "zoom",
        start_video_link: meeting.start_url,
        join_video_link: meeting.join_url,
      };
    }
    return null;
  } catch (err) {
    console.warn("[Telemed] Zoom creation fallback:", err);
    return null;
  }
}

/**
 * Creates a Google Calendar + Hangouts Meet link using doctor's OAuth token.
 */
export async function createGoogleMeetEvent(opts: {
  accessToken?: string;
  summary: string;
  description?: string;
  startTimeIso: string;
  endTimeIso: string;
  timeZone?: string;
  attendeeEmails?: string[];
}): Promise<TelemedMeetingResult | null> {
  try {
    if (!opts.accessToken) return null;
    const tz = opts.timeZone || "UTC";
    const res = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${opts.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          summary: opts.summary,
          description: opts.description || opts.summary,
          start: { dateTime: opts.startTimeIso, timeZone: tz },
          end: { dateTime: opts.endTimeIso, timeZone: tz },
          attendees: Array.from(new Set((opts.attendeeEmails || []).filter(Boolean))).map((email) => ({ email })),
          conferenceData: {
            createRequest: {
              requestId: `medicsonline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
        }),
      }
    );
    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      console.warn("[Telemed] Google Calendar insert failed:", res.status, errTxt.slice(0, 200));
      return null;
    }
    const data = (await res.json()) as {
      id?: string;
      hangoutLink?: string;
      conferenceData?: { entryPoints?: Array<{ uri?: string; entryPointType?: string }> };
    };
    const videoEntry = data.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri;
    const link = data.hangoutLink || videoEntry || "";
    if (link) {
      return {
        provider: "google_meet",
        start_video_link: link,
        join_video_link: link,
        meet_link: link,
        google_event_id: data.id || null,
      };
    }
    return null;
  } catch (err) {
    console.warn("[Telemed] Google Meet exception:", err);
    return null;
  }
}

export async function updateGoogleMeetEvent(opts: {
  doctorId: number;
  eventId: string;
  startLocal: string;
  endLocal: string;
  timeZone?: string;
  summary?: string;
}): Promise<boolean> {
  try {
    const token = await resolveGoogleAccessTokenForDoctor(opts.doctorId);
    if (!token || !opts.eventId) return false;
    const tz = opts.timeZone || "UTC";
    const body: Record<string, unknown> = {
      start: { dateTime: opts.startLocal, timeZone: tz },
      end: { dateTime: opts.endLocal, timeZone: tz },
    };
    if (opts.summary) body.summary = opts.summary;

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(opts.eventId)}?sendUpdates=all`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function cancelGoogleMeetEvent(opts: {
  doctorId: number;
  eventId: string;
}): Promise<boolean> {
  try {
    const token = await resolveGoogleAccessTokenForDoctor(opts.doctorId);
    if (!token || !opts.eventId) return false;
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(opts.eventId)}?sendUpdates=all`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    return res.ok || res.status === 404 || res.status === 410;
  } catch {
    return false;
  }
}

export async function provisionTelemedLink(opts: {
  appointmentId: number;
  serviceName: string;
  startTimeIso: string;
  durationMinutes: number;
  doctorId?: number;
  clinicId?: number;
  doctorAccessToken?: string;
  patientName?: string;
  patientEmail?: string;
  doctorName?: string;
  doctorEmail?: string;
  clinicName?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  description?: string;
  sendEmail?: boolean;
}): Promise<TelemedMeetingResult | null> {
  const settings = await getSettingsMap();
  if (settings.is_telemed_setting === "0") return null;

  const tz = settings.default_time_zone || "Africa/Lagos";
  const datePart = opts.appointmentDate || opts.startTimeIso.slice(0, 10);
  const timePart = opts.appointmentTime || opts.startTimeIso.slice(11, 16);
  const window = buildCalendarWindow(datePart, timePart, opts.durationMinutes || 30);

  const vars = {
    appointment_id: opts.appointmentId,
    service_name: opts.serviceName,
    patient_name: opts.patientName || "Patient",
    doctor_name: opts.doctorName || "Doctor",
    clinic_name: opts.clinicName || BRAND_NAME,
    appointment_date: datePart,
    appointment_time: timePart,
    appointment_desc: opts.description || `${opts.serviceName} at ${opts.clinicName || BRAND_NAME}`,
  };

  const summary =
    applyTelemedPlaceholders(
      settings.google_event || "{{service_name}} - Appointment #{{appointment_id}} ({{patient_name}})",
      vars
    ) || `${BRAND_NAME} Consultation #${opts.appointmentId} - ${opts.serviceName}`;
  const agenda =
    applyTelemedPlaceholders(
      settings.content || "Telemedicine consultation with Dr. {{doctor_name}} at {{clinic_name}} on {{appointment_date}} {{appointment_time}}.",
      vars
    ) || `Online consultation for ${opts.serviceName}`;

  let result: TelemedMeetingResult | null = null;

  if (settings.google_meet_method === "1") {
    let token = opts.doctorAccessToken || null;
    let organizerUserId: number | null = opts.doctorId || null;
    if (!token) {
      const resolved = await resolveGoogleCalendarTokenWithFallback({
        doctorId: opts.doctorId,
        clinicId: opts.clinicId,
      });
      token = resolved.token;
      organizerUserId = resolved.organizerUserId;
    }
    if (token) {
      result = await createGoogleMeetEvent({
        accessToken: token,
        summary,
        description: agenda,
        startTimeIso: window.startLocal,
        endTimeIso: window.endLocal,
        timeZone: tz,
        attendeeEmails: [opts.patientEmail || "", opts.doctorEmail || ""].filter(Boolean),
      });
      if (result) {
        result.google_organizer_user_id = organizerUserId;
      }
    }
  }

  if (!result && settings.is_zoom === "1") {
    result = await createZoomMeeting({
      topic: summary,
      agenda,
      startTimeIso: window.startIso,
      durationMinutes: opts.durationMinutes,
      timeZone: tz,
    });
  }

  // Match PHP Mail::to([$doctorEmail, $patientEmail])->send(new AppointmentConfirmation)
  if (result && opts.sendEmail !== false) {
    const providerLabel = result.provider === "google_meet" ? "Google Meet" : "Zoom Video";
    const recipients = Array.from(
      new Set([opts.patientEmail || "", opts.doctorEmail || ""].map((e) => e.trim()).filter(Boolean))
    );
    await Promise.all(
      recipients.map((email) => {
        const isDoc = opts.doctorEmail && email.toLowerCase() === opts.doctorEmail.toLowerCase();
        const url = isDoc ? result.start_video_link : result.join_video_link;
        return sendMail({
          to: email,
          subject: `${BRAND_NAME} — ${providerLabel} Consultation Link (#${opts.appointmentId})`,
          html: `<p>Hello <strong>${isDoc ? `Dr. ${vars.doctor_name}` : vars.patient_name}</strong>,</p>
            <p>${isDoc ? "A patient video consultation" : "Your video consultation"} link for <strong>${opts.serviceName}</strong> (${vars.appointment_date} ${vars.appointment_time} ${tz}) is ready:</p>
            <p><a href="${url}" style="display:inline-block;padding:10px 18px;background:#5670CC;color:#fff;text-decoration:none;border-radius:6px;">${isDoc ? `Start ${providerLabel}` : `Join ${providerLabel}`}</a></p>
            <p><strong>${summary}</strong></p>
            <p>${agenda}</p>`,
        }).catch(() => undefined);
      })
    );
  }

  return result;
}

/**
 * Convenience lifecycle helper: fetches an appointment & provisions its Google Meet / Zoom link safely.
 */
export async function provisionAppointmentTelemed(
  appointmentId: number,
  options?: { force?: boolean; cancelPrevious?: boolean; sendEmail?: boolean }
): Promise<{
  ok: boolean;
  meeting?: TelemedMeetingResult;
  reason?: string;
}> {
  await connectDB();
  const appt = await Appointment.findOne({ id: appointmentId, deleted_at: null }).lean<Record<string, unknown>>();
  if (!appt) return { ok: false, reason: "Appointment not found." };
  if (String(appt.status) === "cancelled") {
    return { ok: false, reason: "Cannot provision link for a cancelled appointment." };
  }

  const existingLink = String(appt.meet_link || appt.join_video_link || appt.start_video_link || "").trim();
  if (existingLink && !options?.force) {
    return {
      ok: true,
      meeting: {
        provider: appt.meeting_type === "google_meet" || existingLink.includes("meet.google.com") ? "google_meet" : "zoom",
        start_video_link: String(appt.start_video_link || existingLink),
        join_video_link: String(appt.join_video_link || existingLink),
        meet_link: appt.meet_link ? String(appt.meet_link) : existingLink.includes("meet.google.com") ? existingLink : null,
        google_event_id: appt.google_event_id ? String(appt.google_event_id) : null,
      },
    };
  }

  const [settings, patient, doctor, clinic, service] = await Promise.all([
    getSettingsMap(),
    User.findOne({ id: Number(appt.user_id) }).lean<Record<string, unknown>>(),
    User.findOne({ id: Number(appt.doctor_id) }).lean<Record<string, unknown>>(),
    Clinic.findOne({ id: Number(appt.clinic_id) }).lean<Record<string, unknown>>(),
    ClinicsService.findOne({ id: Number(appt.service_id) }).lean<Record<string, unknown>>(),
  ]);

  if (settings.is_telemed_setting === "0") {
    return { ok: false, reason: "Telemedicine module is disabled in Module Settings." };
  }
  const isVideoService = Number(service?.is_video_consultancy ?? service?.is_video_consult ?? 0) === 1;
  if (!isVideoService && !options?.force) {
    return { ok: false, reason: "Selected service does not have Video Consultancy enabled." };
  }

  if (options?.cancelPrevious && appt.google_event_id && (appt.google_organizer_user_id || appt.doctor_id)) {
    await cancelGoogleMeetEvent({
      doctorId: Number(appt.google_organizer_user_id || appt.doctor_id),
      eventId: String(appt.google_event_id),
    });
  }

  const dateStr = String(appt.appointment_date || new Date().toISOString().slice(0, 10));
  const timeStr = String(appt.appointment_time || "09:00").slice(0, 5);
  const startIso = new Date(`${dateStr}T${timeStr}:00Z`).toISOString();

  const meeting = await provisionTelemedLink({
    appointmentId,
    serviceName: String(service?.name || "Video Consultation"),
    startTimeIso: startIso,
    durationMinutes: Number(appt.duration || service?.duration_min || 30),
    doctorId: Number(appt.doctor_id || 0),
    clinicId: Number(appt.clinic_id || 0),
    patientName: patient ? `${patient.first_name || ""} ${patient.last_name || ""}`.trim() : undefined,
    patientEmail: patient?.email ? String(patient.email) : undefined,
    doctorName: doctor ? `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() : undefined,
    doctorEmail: doctor?.email ? String(doctor.email) : undefined,
    clinicName: clinic?.name ? String(clinic.name) : undefined,
    appointmentDate: dateStr,
    appointmentTime: timeStr,
    description: appt.appointment_extra_info ? String(appt.appointment_extra_info) : undefined,
    sendEmail: options?.sendEmail,
  });

  if (!meeting) {
    if (settings.google_meet_method === "1") {
      const hasToken = Boolean(doctor?.is_telmet === 1 && doctor?.google_access_token);
      if (!hasToken) {
        const docName = doctor ? `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() : `#${appt.doctor_id}`;
        return {
          ok: false,
          reason:
            settings.google_meet_organizer_fallback === "1"
              ? `Neither Dr. ${docName} nor any Clinic/Admin Organizer account has connected Google Calendar yet. Connect an approved Test User/Organizer Google account in My Profile -> Google Calendar & Meet.`
              : `Dr. ${docName} has not connected Google Calendar in My Profile -> Google Calendar & Meet (or enable Clinic/Admin Organizer Fallback in Telemed Settings).`,
        };
      }
      return {
        ok: false,
        reason: "Google Calendar API did not return a Meet link. Ensure Calendar API is enabled and reconnect Google Calendar if needed.",
      };
    }
    return {
      ok: false,
      reason: "Unable to generate video link. Enable Google Meet or Zoom under Settings -> Telemed Service.",
    };
  }

  await Appointment.updateOne(
    { id: appointmentId },
    {
      $set: {
        start_video_link: meeting.start_video_link,
        join_video_link: meeting.join_video_link,
        meet_link: meeting.provider === "google_meet" ? (meeting.meet_link || meeting.join_video_link) : null,
        meeting_type: meeting.provider,
        google_event_id: meeting.google_event_id || null,
        google_organizer_user_id: meeting.google_organizer_user_id || null,
        updated_at: new Date(),
      },
    }
  );

  return { ok: true, meeting };
}

export async function syncAppointmentTelemedReschedule(appointmentId: number): Promise<void> {
  try {
    await connectDB();
    const appt = await Appointment.findOne({ id: appointmentId, deleted_at: null }).lean<Record<string, unknown>>();
    const ownerUserId = Number(appt?.google_organizer_user_id || appt?.doctor_id || 0);
    if (!appt?.google_event_id || !ownerUserId) return;
    const settings = await getSettingsMap();
    const tz = settings.default_time_zone || "Africa/Lagos";
    const dateStr = String(appt.appointment_date || "").slice(0, 10);
    const timeStr = String(appt.appointment_time || "09:00").slice(0, 5);
    if (!dateStr) return;
    const win = buildCalendarWindow(dateStr, timeStr, Number(appt.duration || 30));
    await updateGoogleMeetEvent({
      doctorId: ownerUserId,
      eventId: String(appt.google_event_id),
      startLocal: win.startLocal,
      endLocal: win.endLocal,
      timeZone: tz,
    });
  } catch (err) {
    console.warn("[Telemed] Reschedule sync skipped:", err);
  }
}

export async function cancelAppointmentTelemedEvent(appointmentId: number): Promise<void> {
  try {
    await connectDB();
    const appt = await Appointment.findOne({ id: appointmentId }).lean<Record<string, unknown>>();
    const ownerUserId = Number(appt?.google_organizer_user_id || appt?.doctor_id || 0);
    if (!appt?.google_event_id || !ownerUserId) return;
    await cancelGoogleMeetEvent({
      doctorId: ownerUserId,
      eventId: String(appt.google_event_id),
    });
  } catch (err) {
    console.warn("[Telemed] Cancel event skipped:", err);
  }
}

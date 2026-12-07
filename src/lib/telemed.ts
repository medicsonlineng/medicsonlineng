import { connectDB } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { BRAND_NAME, getSettingsMap, resolveGoogleOAuthConfig } from "@/lib/settings";
import { User } from "@/models";

export interface TelemedMeetingResult {
  provider: "zoom" | "google_meet";
  start_video_link: string;
  join_video_link: string;
}

interface StoredGoogleToken {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  created_at?: number;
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
 * Generates a Zoom Server-to-Server OAuth video meeting matching KiviCare getzoomVideoUrl().
 */
export async function createZoomMeeting(opts: {
  topic: string;
  startTimeIso: string;
  durationMinutes: number;
  agenda?: string;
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
  attendeeEmails?: string[];
}): Promise<TelemedMeetingResult | null> {
  try {
    if (!opts.accessToken) return null;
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
          start: { dateTime: opts.startTimeIso },
          end: { dateTime: opts.endTimeIso },
          attendees: (opts.attendeeEmails || []).filter(Boolean).map((email) => ({ email })),
          conferenceData: {
            createRequest: {
              requestId: `medicsonline-${Date.now()}`,
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
        }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { hangoutLink?: string; htmlLink?: string };
    if (data.hangoutLink) {
      return {
        provider: "google_meet",
        start_video_link: data.hangoutLink,
        join_video_link: data.hangoutLink,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function provisionTelemedLink(opts: {
  appointmentId: number;
  serviceName: string;
  startTimeIso: string;
  durationMinutes: number;
  doctorId?: number;
  doctorAccessToken?: string;
  patientName?: string;
  patientEmail?: string;
  doctorName?: string;
  doctorEmail?: string;
  clinicName?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  sendEmail?: boolean;
}): Promise<TelemedMeetingResult | null> {
  const settings = await getSettingsMap();
  if (settings.is_telemed_setting !== "1") return null;

  const vars = {
    appointment_id: opts.appointmentId,
    service_name: opts.serviceName,
    patient_name: opts.patientName || "Patient",
    doctor_name: opts.doctorName || "Doctor",
    clinic_name: opts.clinicName || BRAND_NAME,
    appointment_date: opts.appointmentDate || opts.startTimeIso.slice(0, 10),
    appointment_time: opts.appointmentTime || opts.startTimeIso.slice(11, 16),
  };

  const summary =
    applyTelemedPlaceholders(
      settings.google_event || "{{service_name}} - Appointment #{{appointment_id}} ({{patient_name}})",
      vars
    ) || `MedicsOnline Consultation #${opts.appointmentId} - ${opts.serviceName}`;
  const agenda =
    applyTelemedPlaceholders(
      settings.content || "Telemedicine consultation with Dr. {{doctor_name}} at {{clinic_name}} on {{appointment_date}} {{appointment_time}}.",
      vars
    ) || `Online consultation for ${opts.serviceName}`;

  let result: TelemedMeetingResult | null = null;

  if (settings.google_meet_method === "1") {
    const token = opts.doctorAccessToken || (await resolveGoogleAccessTokenForDoctor(opts.doctorId));
    if (token) {
      const endIso = new Date(
        new Date(opts.startTimeIso).getTime() + (opts.durationMinutes || 30) * 60_000
      ).toISOString();
      result = await createGoogleMeetEvent({
        accessToken: token,
        summary,
        description: agenda,
        startTimeIso: opts.startTimeIso,
        endTimeIso: endIso,
        attendeeEmails: [opts.patientEmail || "", opts.doctorEmail || ""].filter(Boolean),
      });
    }
  }

  if (!result && settings.is_zoom === "1") {
    result = await createZoomMeeting({
      topic: summary,
      agenda,
      startTimeIso: opts.startTimeIso,
      durationMinutes: opts.durationMinutes,
    });
  }

  if (result && opts.sendEmail !== false && opts.patientEmail) {
    const providerLabel = result.provider === "google_meet" ? "Google Meet" : "Zoom Video";
    await sendMail({
      to: opts.patientEmail,
      subject: `${BRAND_NAME} — ${providerLabel} Consultation Link (#${opts.appointmentId})`,
      html: `<p>Hello <strong>${vars.patient_name}</strong>,</p>
        <p>Your video consultation link for <strong>${opts.serviceName}</strong> (${vars.appointment_date} ${vars.appointment_time}) is ready:</p>
        <p><a href="${result.join_video_link}" style="display:inline-block;padding:10px 18px;background:#5670CC;color:#fff;text-decoration:none;border-radius:6px;">Join ${providerLabel} Call</a></p>
        <p>${agenda}</p>`,
    }).catch(() => undefined);
  }

  return result;
}

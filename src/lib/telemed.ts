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
  open_access_applied?: boolean;
}

export interface ProvisionTelemedOptions {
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
  doctorInviteEmail?: string;
  clinicName?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  description?: string;
  sendEmail?: boolean;
}

export interface TelemedProvisionAttempt {
  meeting: TelemedMeetingResult | null;
  errorReason?: string;
}

interface StoredGoogleToken {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  created_at?: number;
  google_email?: string;
  scope?: string;
  calendar_scope_missing?: boolean;
}

const VALID_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function hasCalendarEventsScope(scope?: string | null): boolean {
  const s = String(scope || "");
  return (
    s.includes("https://www.googleapis.com/auth/calendar.events") ||
    s.includes("https://www.googleapis.com/auth/calendar")
  );
}

export function isGoogleTokenMissingScope(rawToken?: unknown): boolean {
  if (!rawToken || typeof rawToken !== "string") return false;
  try {
    const parsed = JSON.parse(rawToken) as StoredGoogleToken;
    if (parsed.calendar_scope_missing === true) return true;
    if (typeof parsed.scope === "string") return !hasCalendarEventsScope(parsed.scope);
    return false;
  } catch {
    return false;
  }
}

export function isGoogleCalendarTokenConnected(
  doc?: { is_telmet?: unknown; google_access_token?: unknown } | null
): boolean {
  return Boolean(
    doc &&
      Number(doc.is_telmet) === 1 &&
      doc.google_access_token &&
      !isGoogleTokenMissingScope(doc.google_access_token)
  );
}

function sanitizeTimeZone(tz?: string): string {
  const candidate = String(tz || "").trim();
  if (candidate && !candidate.includes("(") && !candidate.includes(" ")) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: candidate });
      return candidate;
    } catch {
      // Fallback below
    }
  }
  return "Africa/Lagos";
}

function filterValidEmails(emails?: string[]): string[] {
  return Array.from(
    new Set(
      (emails || [])
        .map((e) => String(e || "").trim())
        .filter((e) => VALID_EMAIL_RE.test(e))
    )
  );
}

export async function inspectGoogleAccessTokenScope(accessToken: string): Promise<string | null> {
  if (!accessToken) return null;
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as { scope?: string };
    return typeof json.scope === "string" ? json.scope : null;
  } catch {
    return null;
  }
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

export async function resolveGoogleTokenDetails(doctorId?: number): Promise<{
  token: string | null;
  scope?: string;
  scopeMissing: boolean;
  googleEmail?: string | null;
}> {
  if (!doctorId) return { token: null, scopeMissing: false, googleEmail: null };
  await connectDB();
  const doc = await User.findOne({ id: doctorId }).lean<{
    google_access_token?: string;
    is_telmet?: number;
  }>();
  if (!doc?.google_access_token) {
    return { token: null, scopeMissing: false, googleEmail: null };
  }

  let parsed: StoredGoogleToken = {};
  try {
    const raw = JSON.parse(doc.google_access_token);
    if (typeof raw === "object" && raw !== null) parsed = raw as StoredGoogleToken;
  } catch {
    return { token: doc.google_access_token, scopeMissing: false, googleEmail: null };
  }

  const googleEmail = parsed.google_email || null;
  const knownScopeMissing =
    parsed.calendar_scope_missing === true ||
    (typeof parsed.scope === "string" && !hasCalendarEventsScope(parsed.scope));

  const nowSec = Math.floor(Date.now() / 1000);
  const createdAt = Number(parsed.created_at || 0);
  const expiresIn = Number(parsed.expires_in || 3600);
  const isExpired = !parsed.access_token || (createdAt > 0 && nowSec >= createdAt + expiresIn - 60);

  if (!isExpired && parsed.access_token) {
    return {
      token: parsed.access_token,
      scope: parsed.scope,
      scopeMissing: knownScopeMissing,
      googleEmail,
    };
  }

  if (!parsed.refresh_token) {
    return {
      token: parsed.access_token || null,
      scope: parsed.scope,
      scopeMissing: knownScopeMissing,
      googleEmail,
    };
  }

  const settings = await getSettingsMap();
  const { clientId, clientSecret } = resolveGoogleOAuthConfig(settings, "telemed");
  if (!clientId || !clientSecret) {
    return {
      token: parsed.access_token || null,
      scope: parsed.scope,
      scopeMissing: knownScopeMissing,
      googleEmail,
    };
  }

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
    if (!refreshRes.ok) {
      return {
        token: parsed.access_token || null,
        scope: parsed.scope,
        scopeMissing: knownScopeMissing,
        googleEmail,
      };
    }
    const fresh = (await refreshRes.json()) as {
      access_token?: string;
      expires_in?: number;
      scope?: string;
    };
    if (!fresh.access_token) {
      return {
        token: parsed.access_token || null,
        scope: parsed.scope,
        scopeMissing: knownScopeMissing,
        googleEmail,
      };
    }

    const finalScope = fresh.scope || parsed.scope;
    const scopeMissingAfterRefresh =
      typeof finalScope === "string" ? !hasCalendarEventsScope(finalScope) : knownScopeMissing;

    const updatedToken: StoredGoogleToken = {
      ...parsed,
      access_token: fresh.access_token,
      refresh_token: parsed.refresh_token,
      expires_in: Number(fresh.expires_in || 3600),
      created_at: nowSec,
      ...(finalScope ? { scope: finalScope } : {}),
      calendar_scope_missing: scopeMissingAfterRefresh,
    };
    await User.updateOne(
      { id: doctorId },
      { $set: { google_access_token: JSON.stringify(updatedToken), is_telmet: 1 } }
    );
    return {
      token: fresh.access_token,
      scope: finalScope,
      scopeMissing: scopeMissingAfterRefresh,
      googleEmail,
    };
  } catch {
    return {
      token: parsed.access_token || null,
      scope: parsed.scope,
      scopeMissing: knownScopeMissing,
      googleEmail,
    };
  }
}

/**
 * Resolves & refreshes doctor's Google OAuth2 access token matching PHP SettingController::storeToken / getClient.
 */
export async function resolveGoogleAccessTokenForDoctor(doctorId?: number): Promise<string | null> {
  const details = await resolveGoogleTokenDetails(doctorId);
  return details.scopeMissing ? null : details.token;
}

async function saveUserTokenScopeMeta(
  userId: number,
  updates: { scope?: string; calendar_scope_missing: boolean }
): Promise<void> {
  try {
    await connectDB();
    const u = await User.findOne({ id: userId }).select("google_access_token").lean<{ google_access_token?: string }>();
    if (!u?.google_access_token) return;
    const parsed = JSON.parse(u.google_access_token) as StoredGoogleToken;
    if (updates.scope !== undefined) parsed.scope = updates.scope;
    parsed.calendar_scope_missing = updates.calendar_scope_missing;
    await User.updateOne(
      { id: userId },
      { $set: { google_access_token: JSON.stringify(parsed) } }
    );
  } catch {
    // Non-fatal metadata update
  }
}

async function markUserCalendarScopeMissing(userId: number): Promise<void> {
  return saveUserTokenScopeMeta(userId, { calendar_scope_missing: true });
}

export async function getOrganizerFallbackSummary(clinicId?: number): Promise<{
  fallback_enabled: boolean;
  connected: boolean;
  scope_ok: boolean;
  scope_missing: boolean;
  email: string | null;
  user_id: number | null;
}> {
  const key = clinicId ? `c:${clinicId}` : "global";
  const now = Date.now();
  const cached = organizerFallbackCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.val;
  }
  const existing = organizerFallbackInFlight.get(key);
  if (existing) return existing;

  const p = computeOrganizerFallbackSummary(clinicId)
    .then((val) => {
      organizerFallbackCache.set(key, { val, expiresAt: Date.now() + ORGANIZER_FALLBACK_TTL_MS });
      return val;
    })
    .finally(() => {
      organizerFallbackInFlight.delete(key);
    });
  organizerFallbackInFlight.set(key, p);
  return p;
}

const ORGANIZER_FALLBACK_TTL_MS = 45_000;
type OrganizerSummaryVal = {
  fallback_enabled: boolean;
  connected: boolean;
  scope_ok: boolean;
  scope_missing: boolean;
  email: string | null;
  user_id: number | null;
};
const organizerFallbackCache = new Map<string, { val: OrganizerSummaryVal; expiresAt: number }>();
const organizerFallbackInFlight = new Map<string, Promise<OrganizerSummaryVal>>();

export function clearOrganizerFallbackCache(): void {
  organizerFallbackCache.clear();
  organizerFallbackInFlight.clear();
}

async function computeOrganizerFallbackSummary(clinicId?: number): Promise<OrganizerSummaryVal> {
  const settings = await getSettingsMap();
  const fallbackEnabled = settings.google_meet_organizer_fallback !== "0";
  await connectDB();

  const candidateIds: number[] = [];
  if (clinicId) {
    const clinicDoc = await Clinic.findOne({ id: clinicId }).select("vendor_id").lean<{ vendor_id?: number }>();
    if (clinicDoc?.vendor_id) candidateIds.push(Number(clinicDoc.vendor_id));
  }
  const admins = await User.find({
    is_telmet: 1,
    google_access_token: { $ne: null },
    user_type: { $in: ["admin", "demo_admin", "vendor"] },
    deleted_at: null,
  })
    .select("id")
    .sort({ id: 1 })
    .limit(10)
    .lean<Array<{ id: number }>>();
  for (const a of admins) {
    if (!candidateIds.includes(Number(a.id))) candidateIds.push(Number(a.id));
  }

  let firstBroken: { userId: number; email: string | null } | null = null;
  for (const uid of candidateIds) {
    const det = await resolveGoogleTokenDetails(uid);
    if (!det.token) continue;
    let scopeMissing = det.scopeMissing;
    if (!scopeMissing && det.scope === undefined) {
      const inspected = await inspectGoogleAccessTokenScope(det.token);
      if (inspected !== null) {
        scopeMissing = !hasCalendarEventsScope(inspected);
        await saveUserTokenScopeMeta(uid, { scope: inspected, calendar_scope_missing: scopeMissing });
      }
    }
    if (!scopeMissing) {
      return {
        fallback_enabled: fallbackEnabled,
        connected: true,
        scope_ok: true,
        scope_missing: false,
        email: det.googleEmail || null,
        user_id: uid,
      };
    }
    if (!firstBroken) firstBroken = { userId: uid, email: det.googleEmail || null };
  }

  if (firstBroken) {
    return {
      fallback_enabled: fallbackEnabled,
      connected: true,
      scope_ok: false,
      scope_missing: true,
      email: firstBroken.email,
      user_id: firstBroken.userId,
    };
  }

  return {
    fallback_enabled: fallbackEnabled,
    connected: false,
    scope_ok: false,
    scope_missing: false,
    email: null,
    user_id: null,
  };
}

/**
 * Resolves Doctor's Google Calendar token first, or falls back to Clinic Admin / Super Admin organizer calendar
 * unless `google_meet_organizer_fallback === "0"` in Admin Telemed Settings.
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
  if (settings.google_meet_organizer_fallback === "0") {
    return { token: null, organizerUserId: null };
  }

  const org = await getOrganizerFallbackSummary(opts.clinicId);
  if (org.user_id && org.scope_ok) {
    const tok = await resolveGoogleAccessTokenForDoctor(org.user_id);
    if (tok) return { token: tok, organizerUserId: org.user_id };
  }

  return { token: null, organizerUserId: null };
}

export interface ZoomMeetingAttempt {
  meeting: TelemedMeetingResult | null;
  errorReason?: string;
}

function stripHtmlTags(html?: string): string {
  return String(html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Generates a Zoom Server-to-Server OAuth video meeting matching KiviCare getzoomVideoUrl().
 */
export async function createZoomMeetingDetailed(opts: {
  topic: string;
  startTimeIso: string;
  durationMinutes: number;
  agenda?: string;
  timeZone?: string;
}): Promise<ZoomMeetingAttempt> {
  try {
    const settings = await getSettingsMap();
    if (settings.is_zoom !== "1") {
      return { meeting: null, errorReason: "Zoom is disabled under Telemed Service Settings." };
    }
    const check = await verifyZoomCredentials(
      settings.account_id || "",
      settings.client_id || "",
      settings.client_secret || ""
    );
    if (!check.ok || !check.token) {
      return { meeting: null, errorReason: check.message };
    }

    const tz = sanitizeTimeZone(opts.timeZone || settings.default_time_zone || "Africa/Lagos");
    const cleanAgenda = stripHtmlTags(opts.agenda) || "Online medical consultation via MedicsOnline";
    const meetingRes = await fetch("https://api.zoom.us/v2/users/me/meetings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${check.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        topic: String(opts.topic || "MedicsOnline Video Consultation").slice(0, 190),
        type: 2,
        start_time: opts.startTimeIso,
        timezone: tz,
        duration: Math.max(5, Number(opts.durationMinutes || 30)),
        agenda: cleanAgenda.slice(0, 1900),
        settings: {
          host_video: true,
          participant_video: true,
          join_before_host: true,
          mute_upon_entry: false,
          audio: "voip",
          auto_recording: "cloud",
        },
      }),
    });

    if (!meetingRes.ok) {
      const errBody = (await meetingRes.json().catch(() => ({}))) as { message?: string; code?: number };
      return {
        meeting: null,
        errorReason: errBody.message || `Zoom API returned HTTP ${meetingRes.status}.`,
      };
    }
    const meeting = (await meetingRes.json()) as { start_url?: string; join_url?: string };
    if (meeting.start_url && meeting.join_url) {
      return {
        meeting: {
          provider: "zoom",
          start_video_link: meeting.start_url,
          join_video_link: meeting.join_url,
        },
      };
    }
    return { meeting: null, errorReason: "Zoom API did not return start_url and join_url." };
  } catch (err) {
    console.warn("[Telemed] Zoom creation fallback:", err);
    return { meeting: null, errorReason: (err as Error)?.message || "Zoom meeting creation error." };
  }
}

export async function createZoomMeeting(opts: {
  topic: string;
  startTimeIso: string;
  durationMinutes: number;
  agenda?: string;
  timeZone?: string;
}): Promise<TelemedMeetingResult | null> {
  const res = await createZoomMeetingDetailed(opts);
  return res.meeting;
}

/**
 * Creates a Google Calendar + Hangouts Meet link using an authorized Google OAuth token and returns detailed errors.
 */
export async function createGoogleMeetEventDetailed(opts: {
  accessToken?: string;
  summary: string;
  description?: string;
  startTimeIso: string;
  endTimeIso: string;
  timeZone?: string;
  attendeeEmails?: string[];
  openAccess?: boolean;
}): Promise<{
  meeting: TelemedMeetingResult | null;
  errorCode?: string;
  errorMessage?: string;
  scopeMissing?: boolean;
}> {
  try {
    if (!opts.accessToken) {
      return { meeting: null, errorCode: "missing_token", errorMessage: "No Google OAuth access token provided." };
    }
    const tz = sanitizeTimeZone(opts.timeZone);
    const attendees = filterValidEmails(opts.attendeeEmails).map((email) => ({ email }));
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
          guestsCanInviteOthers: true,
          guestsCanSeeOtherGuests: true,
          ...(attendees.length ? { attendees } : {}),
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
      let googleReason = "";
      let googleMsg = "";
      try {
        const parsed = JSON.parse(errTxt) as {
          error?: { message?: string; status?: string; errors?: Array<{ reason?: string; message?: string }> };
        };
        googleMsg = String(parsed.error?.message || "");
        googleReason = String(parsed.error?.errors?.[0]?.reason || parsed.error?.status || "");
      } catch {
        googleMsg = errTxt.slice(0, 200);
      }
      console.warn("[Telemed] Google Calendar insert failed:", res.status, googleReason, googleMsg);
      const lower = `${googleReason} ${googleMsg}`.toLowerCase();
      const scopeMissing =
        res.status === 403 &&
        (lower.includes("insufficientpermissions") || lower.includes("insufficient authentication scopes"));
      const apiDisabled =
        res.status === 403 &&
        (lower.includes("accessnotconfigured") || lower.includes("has not been used in project") || lower.includes("it is disabled"));
      return {
        meeting: null,
        scopeMissing,
        errorCode: scopeMissing
          ? "insufficientPermissions"
          : apiDisabled
          ? "accessNotConfigured"
          : res.status === 401
          ? "unauthenticated"
          : googleReason || `http_${res.status}`,
        errorMessage: googleMsg || `Google Calendar API HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as {
      id?: string;
      hangoutLink?: string;
      conferenceData?: {
        conferenceId?: string;
        entryPoints?: Array<{ uri?: string; entryPointType?: string }>;
      };
    };
    const videoEntry = data.conferenceData?.entryPoints?.find((e) => e.entryPointType === "video")?.uri;
    const link = data.hangoutLink || videoEntry || "";
    if (link) {
      let openAccessApplied = false;
      const confId = data.conferenceData?.conferenceId;
      if (opts.openAccess && confId) {
        try {
          const patchRes = await fetch(
            `https://meet.googleapis.com/v2/spaces/${encodeURIComponent(confId)}?updateMask=config.accessType`,
            {
              method: "PATCH",
              headers: {
                Authorization: `Bearer ${opts.accessToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ config: { accessType: "OPEN" } }),
            }
          );
          openAccessApplied = patchRes.ok;
        } catch {
          // Consumer @gmail.com does not allow Meet REST v2 accessType override; non-fatal
        }
      }
      return {
        meeting: {
          provider: "google_meet",
          start_video_link: link,
          join_video_link: link,
          meet_link: link,
          google_event_id: data.id || null,
          open_access_applied: openAccessApplied,
        },
      };
    }
    return {
      meeting: null,
      errorCode: "no_conference_link",
      errorMessage: "Google Calendar created an event without a Google Meet conference URL.",
    };
  } catch (err) {
    console.warn("[Telemed] Google Meet exception:", err);
    return {
      meeting: null,
      errorCode: "exception",
      errorMessage: (err as Error)?.message || "Unexpected Google Calendar request error.",
    };
  }
}

export async function createGoogleMeetEvent(opts: {
  accessToken?: string;
  summary: string;
  description?: string;
  startTimeIso: string;
  endTimeIso: string;
  timeZone?: string;
  attendeeEmails?: string[];
}): Promise<TelemedMeetingResult | null> {
  const res = await createGoogleMeetEventDetailed(opts);
  return res.meeting;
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

export async function provisionTelemedLinkDetailed(
  opts: ProvisionTelemedOptions
): Promise<TelemedProvisionAttempt> {
  const settings = await getSettingsMap();
  if (settings.is_telemed_setting === "0") {
    return { meeting: null, errorReason: "Telemedicine module is disabled in Module Settings." };
  }

  const tz = sanitizeTimeZone(settings.default_time_zone || "Africa/Lagos");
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

  let doctorInviteEmail = opts.doctorInviteEmail || "";
  if (!doctorInviteEmail && opts.doctorId) {
    await connectDB();
    const docMeta = await User.findOne({ id: opts.doctorId })
      .select("google_meet_invite_email")
      .lean<{ google_meet_invite_email?: string }>();
    if (docMeta?.google_meet_invite_email) {
      doctorInviteEmail = String(docMeta.google_meet_invite_email).trim();
    }
  }

  let result: TelemedMeetingResult | null = null;
  let errorReason: string | undefined;

  if (settings.google_meet_method === "1") {
    type Candidate = {
      userId: number;
      roleLabel: string;
      token: string | null;
      scopeMissing: boolean;
      googleEmail?: string | null;
    };
    const candidates: Candidate[] = [];
    const seenIds = new Set<number>();

    if (opts.doctorAccessToken) {
      candidates.push({
        userId: Number(opts.doctorId || 0),
        roleLabel: `Dr. ${vars.doctor_name}`,
        token: opts.doctorAccessToken,
        scopeMissing: false,
        googleEmail: opts.doctorEmail || null,
      });
      if (opts.doctorId) seenIds.add(Number(opts.doctorId));
    } else if (opts.doctorId) {
      seenIds.add(Number(opts.doctorId));
      const det = await resolveGoogleTokenDetails(opts.doctorId);
      if (det.token) {
        candidates.push({
          userId: Number(opts.doctorId),
          roleLabel: `Dr. ${vars.doctor_name}`,
          token: det.token,
          scopeMissing: det.scopeMissing,
          googleEmail: det.googleEmail,
        });
      }
    }

    const fallbackAllowed = settings.google_meet_organizer_fallback !== "0";
    if (fallbackAllowed) {
      await connectDB();
      const orgIds: number[] = [];
      if (opts.clinicId) {
        const cl = await Clinic.findOne({ id: opts.clinicId }).select("vendor_id").lean<{ vendor_id?: number }>();
        if (cl?.vendor_id) orgIds.push(Number(cl.vendor_id));
      }
      const adminOrganizers = await User.find({
        is_telmet: 1,
        google_access_token: { $ne: null },
        user_type: { $in: ["admin", "demo_admin", "vendor"] },
        deleted_at: null,
      })
        .select("id user_type first_name last_name email")
        .sort({ id: 1 })
        .limit(10)
        .lean<Array<{ id: number; user_type?: string; email?: string }>>();

      for (const a of adminOrganizers) {
        if (!orgIds.includes(Number(a.id))) orgIds.push(Number(a.id));
      }

      for (const orgId of orgIds) {
        if (seenIds.has(orgId)) continue;
        seenIds.add(orgId);
        const det = await resolveGoogleTokenDetails(orgId);
        if (det.token) {
          candidates.push({
            userId: orgId,
            roleLabel: "Admin / Clinic Organizer",
            token: det.token,
            scopeMissing: det.scopeMissing,
            googleEmail: det.googleEmail,
          });
        }
      }
    }

    const candidateErrors: string[] = [];
    for (const cand of candidates) {
      const acctLabel = cand.googleEmail ? `${cand.roleLabel} (${cand.googleEmail})` : cand.roleLabel;
      if (cand.scopeMissing) {
        candidateErrors.push(
          `${acctLabel} connected without Google Calendar (calendar.events) permission. Reconnect in My Profile → Google Calendar & Meet and tick the Google Calendar permission checkbox on Google's screen.`
        );
        continue;
      }
      if (!cand.token) continue;

      const attempt = await createGoogleMeetEventDetailed({
        accessToken: cand.token,
        summary,
        description: agenda,
        startTimeIso: window.startLocal,
        endTimeIso: window.endLocal,
        timeZone: tz,
        attendeeEmails: [opts.patientEmail || "", opts.doctorEmail || "", doctorInviteEmail].filter(Boolean),
        openAccess: settings.google_meet_open_access === "1",
      });

      if (attempt.meeting) {
        attempt.meeting.google_organizer_user_id = cand.userId || null;
        result = attempt.meeting;
        break;
      }

      if (attempt.scopeMissing) {
        if (cand.userId) await markUserCalendarScopeMissing(cand.userId);
        candidateErrors.push(
          `${acctLabel} does NOT have Google Calendar (calendar.events) permission granted. Click Reconnect Google Account in My Profile → Google Calendar & Meet and make sure to check the Google Calendar permission box.`
        );
      } else if (attempt.errorCode === "accessNotConfigured") {
        candidateErrors.push(
          `Google Calendar API is disabled in Google Cloud Console for ${acctLabel}. Enable "Google Calendar API" under APIs & Services → Library and retry.`
        );
      } else if (attempt.errorCode === "unauthenticated") {
        candidateErrors.push(
          `Google OAuth session expired or was revoked for ${acctLabel}. Reconnect in My Profile → Google Calendar & Meet.`
        );
      } else if (attempt.errorMessage) {
        candidateErrors.push(`${acctLabel}: ${attempt.errorMessage}`);
      }
    }

    if (!result) {
      if (candidateErrors.length > 0) {
        errorReason = candidateErrors[0];
      } else {
        errorReason = fallbackAllowed
          ? `Neither Dr. ${vars.doctor_name} nor any Clinic/Admin Organizer account has Google Calendar connected yet. Connect an approved Google account in My Profile → Google Calendar & Meet (granting the Calendar permission checkbox).`
          : `Dr. ${vars.doctor_name} has not connected Google Calendar in My Profile → Google Calendar & Meet (or enable Clinic / Admin Organizer Fallback in Telemed Settings).`;
      }
    }
  }

  if (!result && settings.is_zoom === "1") {
    const zoomAttempt = await createZoomMeetingDetailed({
      topic: summary,
      agenda,
      startTimeIso: window.startLocal,
      durationMinutes: opts.durationMinutes,
      timeZone: tz,
    });
    result = zoomAttempt.meeting;
    if (!result && zoomAttempt.errorReason && !errorReason) {
      errorReason = zoomAttempt.errorReason;
    }
  }

  // Match PHP Mail::to([$doctorEmail, $patientEmail])->send(new AppointmentConfirmation)
  if (result && opts.sendEmail !== false) {
    const providerLabel = result.provider === "google_meet" ? "Google Meet" : "Zoom Video";
    const recipients = filterValidEmails([
      opts.patientEmail || "",
      opts.doctorEmail || "",
      doctorInviteEmail,
    ]);
    await Promise.all(
      recipients.map((email) => {
        const lowerEmail = email.toLowerCase();
        const isDoc =
          (opts.doctorEmail && lowerEmail === opts.doctorEmail.trim().toLowerCase()) ||
          (doctorInviteEmail && lowerEmail === doctorInviteEmail.trim().toLowerCase());
        const url = isDoc ? result!.start_video_link : result!.join_video_link;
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

  return { meeting: result, errorReason };
}

export async function provisionTelemedLink(
  opts: ProvisionTelemedOptions
): Promise<TelemedMeetingResult | null> {
  const attempt = await provisionTelemedLinkDetailed(opts);
  return attempt.meeting;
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

  const attempt = await provisionTelemedLinkDetailed({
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
    doctorInviteEmail: doctor?.google_meet_invite_email ? String(doctor.google_meet_invite_email) : undefined,
    clinicName: clinic?.name ? String(clinic.name) : undefined,
    appointmentDate: dateStr,
    appointmentTime: timeStr,
    description: appt.appointment_extra_info ? String(appt.appointment_extra_info) : undefined,
    sendEmail: options?.sendEmail,
  });

  const meeting = attempt.meeting;
  if (!meeting) {
    return {
      ok: false,
      reason:
        attempt.errorReason ||
        "Unable to generate video link. Enable Google Meet or Zoom under Settings -> Telemed Service.",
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
    const tz = sanitizeTimeZone(settings.default_time_zone || "Africa/Lagos");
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

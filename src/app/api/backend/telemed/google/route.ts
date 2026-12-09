import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { assertRecordTenantAccess, hasResourcePermission, isBackendStaff, resolveTenantScope } from "@/lib/rbac";
import {
  getSettingsMap,
  resolveGoogleOAuthConfig,
  resolveGoogleOAuthOrigin,
  resolveRequestOrigin,
  signOAuthState,
  upsertSettings,
  verifyOAuthState,
} from "@/lib/settings";
import {
  clearOrganizerFallbackCache,
  getOrganizerFallbackSummary,
  hasCalendarEventsScope,
  inspectGoogleAccessTokenScope,
  provisionAppointmentTelemed,
  verifyZoomCredentials,
} from "@/lib/telemed";
import { clearBackendCaches } from "@/lib/backend-cache";
import { Appointment, User } from "@/models";

async function inspectAndSyncStoredTokenMeta(
  userId: number,
  rawToken?: string | null
): Promise<{ googleEmail: string | null; scopeMissing: boolean }> {
  if (!rawToken) return { googleEmail: null, scopeMissing: false };
  let parsed: {
    access_token?: string;
    google_email?: string;
    scope?: string;
    calendar_scope_missing?: boolean;
  } | null = null;
  try {
    parsed = JSON.parse(rawToken);
  } catch {
    return { googleEmail: null, scopeMissing: false };
  }
  if (!parsed || typeof parsed !== "object") return { googleEmail: null, scopeMissing: false };

  const googleEmail = parsed.google_email || null;
  if (parsed.calendar_scope_missing === true) {
    return { googleEmail, scopeMissing: true };
  }
  if (typeof parsed.scope === "string") {
    return { googleEmail, scopeMissing: !hasCalendarEventsScope(parsed.scope) };
  }
  // Legacy token saved before scope metadata: verify once via tokeninfo and persist
  if (parsed.access_token) {
    const inspected = await inspectGoogleAccessTokenScope(parsed.access_token);
    if (inspected !== null) {
      const missing = !hasCalendarEventsScope(inspected);
      parsed.scope = inspected;
      parsed.calendar_scope_missing = missing;
      await User.updateOne(
        { id: userId },
        { $set: { google_access_token: JSON.stringify(parsed) } }
      ).catch(() => undefined);
      return { googleEmail, scopeMissing: missing };
    }
  }
  return { googleEmail, scopeMissing: false };
}

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });

  await connectDB();
  const sp = request.nextUrl.searchParams;
  const oauthErr = sp.get("error");
  const settings = await getSettingsMap();
  const origin = resolveRequestOrigin(request);
  const stateData = verifyOAuthState(sp.get("state"));
  const returnOrigin =
    typeof stateData?.ret === "string" && stateData.ret.startsWith("http")
      ? stateData.ret
      : origin;
  const oauthOrigin = resolveGoogleOAuthOrigin(request, settings);
  const callbackUri =
    typeof stateData?.ru === "string" && stateData.ru.startsWith("http")
      ? stateData.ru
      : `${oauthOrigin}/api/backend/telemed/google`;
  const { clientId, clientSecret } = resolveGoogleOAuthConfig(settings, "telemed");

  if (oauthErr) {
    return NextResponse.redirect(`${returnOrigin}/app/my-profile?tab=google&google_error=${encodeURIComponent(oauthErr)}`);
  }

  const code = sp.get("code");
  const shouldRedirect = sp.get("redirect") === "1";

  if (code) {
    if (!clientId || !clientSecret) {
      return NextResponse.redirect(`${returnOrigin}/app/my-profile?tab=google&google_error=missing_credentials`);
    }
    try {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: callbackUri,
          grant_type: "authorization_code",
        }),
      });
      const json = (await tokenRes.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
      };
      if (!tokenRes.ok || !json.access_token) {
        return NextResponse.redirect(`${returnOrigin}/app/my-profile?tab=google&google_error=oauth_failed`);
      }

      const grantedScope = json.scope || (await inspectGoogleAccessTokenScope(json.access_token)) || "";
      const targetUserId = Number(stateData?.uid || session.id);

      if (!hasCalendarEventsScope(grantedScope)) {
        await User.updateOne(
          { id: targetUserId },
          { $set: { google_access_token: null, is_telmet: 0, updated_at: new Date() } }
        );
        return NextResponse.redirect(
          `${returnOrigin}/app/my-profile?tab=google&google_error=missing_calendar_scope`
        );
      }

      // Fetch connected Google email so profile & telemed settings can display it clearly
      let googleEmail: string | undefined;
      try {
        const uiRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: `Bearer ${json.access_token}` },
        });
        if (uiRes.ok) {
          const uiJson = (await uiRes.json()) as { email?: string };
          if (uiJson.email) googleEmail = uiJson.email;
        }
      } catch {
        // Optional email info
      }

      const existingUser = await User.findOne({ id: targetUserId }).lean<{
        google_access_token?: string;
        user_type?: string;
      }>();
      let prevRefresh: string | undefined;
      if (existingUser?.google_access_token) {
        try {
          prevRefresh = (JSON.parse(existingUser.google_access_token) as { refresh_token?: string }).refresh_token;
        } catch {
          prevRefresh = undefined;
        }
      }

      const payload = JSON.stringify({
        access_token: json.access_token,
        refresh_token: json.refresh_token || prevRefresh,
        expires_in: Number(json.expires_in || 3600),
        created_at: Math.floor(Date.now() / 1000),
        scope: grantedScope,
        calendar_scope_missing: false,
        ...(googleEmail ? { google_email: googleEmail } : {}),
      });

      await User.updateOne(
        { id: targetUserId },
        { $set: { google_access_token: payload, is_telmet: 1, updated_at: new Date() } }
      );
      if (
        settings.google_meet_organizer_fallback === undefined &&
        ["admin", "demo_admin", "vendor"].includes(String(existingUser?.user_type || ""))
      ) {
        await upsertSettings({ google_meet_organizer_fallback: "1" }, session.id);
      }
      return NextResponse.redirect(`${returnOrigin}/app/my-profile?tab=google&google_connected=1`);
    } catch {
      return NextResponse.redirect(`${returnOrigin}/app/my-profile?tab=google&google_error=oauth_exception`);
    }
  }

  if (shouldRedirect) {
    if (!clientId) {
      return NextResponse.redirect(`${origin}/app/my-profile?tab=google&google_error=missing_credentials`);
    }
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", callbackUri);
    authUrl.searchParams.set("response_type", "code");
    const scopes = [
      "https://www.googleapis.com/auth/calendar.events",
      "https://www.googleapis.com/auth/userinfo.email",
      ...(settings.google_meet_open_access === "1"
        ? ["https://www.googleapis.com/auth/meetings.space.settings"]
        : []),
    ];
    authUrl.searchParams.set("scope", scopes.join(" "));
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "select_account consent");
    authUrl.searchParams.set(
      "state",
      signOAuthState({ ru: callbackUri, ret: origin, uid: session.id })
    );
    return NextResponse.redirect(authUrl.toString());
  }

  const uDoc = await User.findOne({ id: session.id }).lean<{
    google_access_token?: string;
    is_telmet?: number;
  }>();
  const selfMeta = await inspectAndSyncStoredTokenMeta(session.id, uDoc?.google_access_token);
  const googleEmail = selfMeta.googleEmail;

  const scope = await resolveTenantScope(session);
  let doctorStatuses: Array<{
    id: number;
    name: string;
    email: string;
    connected: boolean;
    scope_missing: boolean;
    google_email: string | null;
  }> = [];

  if (scope.isSuperAdmin || scope.isVendor) {
    const dFilter: Record<string, unknown> = { user_type: "doctor", status: 1, deleted_at: null };
    if (!scope.isSuperAdmin) {
      dFilter.id = { $in: scope.doctorIds.length ? scope.doctorIds : [-1] };
    }
    const docs = await User.find(dFilter)
      .select("id first_name last_name email is_telmet google_access_token")
      .sort({ id: 1 })
      .limit(100)
      .lean<Array<Record<string, unknown>>>();

    doctorStatuses = await Promise.all(
      docs.map(async (d) => {
        const docId = Number(d.id);
        const isConn = Boolean(Number(d.is_telmet) === 1 && d.google_access_token);
        const meta = isConn
          ? await inspectAndSyncStoredTokenMeta(docId, String(d.google_access_token))
          : { googleEmail: null, scopeMissing: false };
        return {
          id: docId,
          name: `Dr. ${d.first_name || ""} ${d.last_name || ""}`.trim(),
          email: String(d.email || ""),
          connected: isConn,
          scope_missing: meta.scopeMissing,
          google_email: meta.googleEmail,
        };
      })
    );
  }

  const organizerSummary = await getOrganizerFallbackSummary();
  const hasClientConfig = Boolean(clientId && clientSecret);
  return NextResponse.json({
    status: true,
    connected: Boolean(uDoc?.is_telmet === 1 && uDoc?.google_access_token),
    calendar_scope_missing: selfMeta.scopeMissing,
    google_email: googleEmail,
    has_client_config: hasClientConfig,
    google_meet_enabled: settings.google_meet_method === "1",
    google_meet_organizer_fallback: organizerSummary.fallback_enabled,
    organizer_status: organizerSummary,
    zoom_enabled: settings.is_zoom === "1",
    doctor_statuses: doctorStatuses,
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session || !isBackendStaff(session)) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const body = await request.json();
  const action = String(body.action || "");

  if (action === "disconnect") {
    await User.updateOne(
      { id: session.id },
      { $set: { google_access_token: null, is_telmet: 0, updated_at: new Date() } }
    );
    clearOrganizerFallbackCache();
    clearBackendCaches();
    return NextResponse.json({ status: true, message: "Google account disconnected." });
  }

  if (action === "disconnect_doctor") {
    const scope = await resolveTenantScope(session);
    const doctorId = Number(body.doctor_id || 0);
    if (!doctorId) {
      return NextResponse.json({ status: false, message: "doctor_id is required." }, { status: 422 });
    }
    if (!scope.isSuperAdmin && !(scope.isVendor && scope.doctorIds.includes(doctorId))) {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }
    await User.updateOne(
      { id: doctorId },
      { $set: { google_access_token: null, is_telmet: 0, updated_at: new Date() } }
    );
    clearOrganizerFallbackCache();
    clearBackendCaches();
    return NextResponse.json({ status: true, message: "Doctor Google Calendar disconnected." });
  }

  if (action === "test_zoom") {
    const settings = await getSettingsMap();
    const accountId = "account_id" in body ? String(body.account_id ?? "") : String(settings.account_id || "");
    const clientId = "client_id" in body ? String(body.client_id ?? "") : String(settings.client_id || "");
    const clientSecret = "client_secret" in body ? String(body.client_secret ?? "") : String(settings.client_secret || "");
    const res = await verifyZoomCredentials(accountId, clientId, clientSecret);
    return NextResponse.json({ status: res.ok, message: res.message }, { status: res.ok ? 200 : 422 });
  }

  if (action === "generate_meeting") {
    if (!hasResourcePermission(session, "appointments", "edit")) {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }
    const appointmentId = Number(body.appointment_id || 0);
    if (!appointmentId) {
      return NextResponse.json({ status: false, message: "appointment_id required." }, { status: 422 });
    }
    const appt = await Appointment.findOne({ id: appointmentId, deleted_at: null }).lean<Record<string, unknown>>();
    if (!appt) return NextResponse.json({ status: false, message: "Appointment not found." }, { status: 404 });
    const scope = await resolveTenantScope(session);
    if (!(await assertRecordTenantAccess("appointments", appt, scope, session))) {
      return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
    }

    const res = await provisionAppointmentTelemed(appointmentId, {
      force: true,
      cancelPrevious: true,
      sendEmail: true,
    });

    if (!res.ok || !res.meeting) {
      return NextResponse.json(
        {
          status: false,
          message:
            res.reason ||
            "Unable to generate video link. Ensure Telemed & either Zoom S2S credentials or Doctor Google Calendar OAuth are configured in Settings / My Profile.",
        },
        { status: 422 }
      );
    }

    clearBackendCaches();
    return NextResponse.json({
      status: true,
      data: res.meeting,
      message: `${res.meeting.provider === "google_meet" ? "Google Meet" : "Zoom"} link generated!`,
    });
  }

  return NextResponse.json({ status: false, message: "Unsupported action." }, { status: 400 });
}

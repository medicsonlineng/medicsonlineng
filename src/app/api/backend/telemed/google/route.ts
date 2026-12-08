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
  verifyOAuthState,
} from "@/lib/settings";
import { provisionTelemedLink, verifyZoomCredentials } from "@/lib/telemed";
import { Appointment, Clinic, ClinicsService, User } from "@/models";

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
    return NextResponse.redirect(`${returnOrigin}/app/my-profile?google_error=${encodeURIComponent(oauthErr)}`);
  }

  const code = sp.get("code");
  const shouldRedirect = sp.get("redirect") === "1";

  if (code) {
    if (!clientId || !clientSecret) {
      return NextResponse.redirect(`${returnOrigin}/app/my-profile?google_error=missing_credentials`);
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
      };
      if (!tokenRes.ok || !json.access_token) {
        return NextResponse.redirect(`${returnOrigin}/app/my-profile?google_error=oauth_failed`);
      }

      const existingUser = await User.findOne({ id: session.id }).lean<{ google_access_token?: string }>();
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
      });

      await User.updateOne(
        { id: session.id },
        { $set: { google_access_token: payload, is_telmet: 1, updated_at: new Date() } }
      );
      return NextResponse.redirect(`${returnOrigin}/app/my-profile?google_connected=1`);
    } catch {
      return NextResponse.redirect(`${returnOrigin}/app/my-profile?google_error=oauth_exception`);
    }
  }

  if (shouldRedirect) {
    if (!clientId) {
      return NextResponse.redirect(`${origin}/app/my-profile?google_error=missing_credentials`);
    }
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", callbackUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "https://www.googleapis.com/auth/calendar.events");
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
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
  const hasClientConfig = Boolean(clientId && clientSecret);
  return NextResponse.json({
    status: true,
    connected: Boolean(uDoc?.is_telmet === 1 && uDoc?.google_access_token),
    has_client_config: hasClientConfig,
    google_meet_enabled: settings.google_meet_method === "1",
    zoom_enabled: settings.is_zoom === "1",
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
    return NextResponse.json({ status: true, message: "Google account disconnected." });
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

    const [patient, doctor, clinic, service] = await Promise.all([
      User.findOne({ id: Number(appt.user_id) }).lean<Record<string, unknown>>(),
      User.findOne({ id: Number(appt.doctor_id) }).lean<Record<string, unknown>>(),
      Clinic.findOne({ id: Number(appt.clinic_id) }).lean<Record<string, unknown>>(),
      ClinicsService.findOne({ id: Number(appt.service_id) }).lean<Record<string, unknown>>(),
    ]);

    const dateStr = String(appt.appointment_date || new Date().toISOString().slice(0, 10));
    const timeStr = String(appt.appointment_time || "09:00").slice(0, 5);
    const startIso = new Date(`${dateStr}T${timeStr}:00Z`).toISOString();

    const meeting = await provisionTelemedLink({
      appointmentId,
      serviceName: String(service?.name || "Video Consultation"),
      startTimeIso: startIso,
      durationMinutes: Number(appt.duration || service?.duration_min || 30),
      doctorId: Number(appt.doctor_id || 0),
      patientName: patient ? `${patient.first_name || ""} ${patient.last_name || ""}`.trim() : undefined,
      patientEmail: patient?.email ? String(patient.email) : undefined,
      doctorName: doctor ? `${doctor.first_name || ""} ${doctor.last_name || ""}`.trim() : undefined,
      doctorEmail: doctor?.email ? String(doctor.email) : undefined,
      clinicName: clinic?.name ? String(clinic.name) : undefined,
      appointmentDate: dateStr,
      appointmentTime: timeStr,
    });

    if (!meeting) {
      return NextResponse.json(
        {
          status: false,
          message:
            "Unable to generate video link. Ensure Telemed & either Zoom S2S credentials or Doctor Google Calendar OAuth are configured in Settings / My Profile.",
        },
        { status: 422 }
      );
    }

    await Appointment.updateOne(
      { id: appointmentId },
      {
        $set: {
          start_video_link: meeting.start_video_link,
          join_video_link: meeting.join_video_link,
          meeting_type: meeting.provider,
          updated_at: new Date(),
        },
      }
    );

    return NextResponse.json({
      status: true,
      data: meeting,
      message: `${meeting.provider === "google_meet" ? "Google Meet" : "Zoom"} link generated!`,
    });
  }

  return NextResponse.json({ status: false, message: "Unsupported action." }, { status: 400 });
}

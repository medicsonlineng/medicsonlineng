import { getSettingsMap } from "@/lib/settings";

export interface TelemedMeetingResult {
  provider: "zoom" | "google_meet";
  start_video_link: string;
  join_video_link: string;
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
    const accountId = settings.account_id;
    const clientId = settings.client_id;
    const clientSecret = settings.client_secret;
    if (!accountId || !clientId || !clientSecret) return null;

    const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const tokenRes = await fetch(
      `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`,
      {
        method: "POST",
        headers: { Authorization: `Basic ${authHeader}` },
      }
    );
    if (!tokenRes.ok) return null;
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) return null;

    const meetingRes = await fetch("https://api.zoom.us/v2/users/me/meetings", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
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
 * Creates a Google Calendar + Hangouts Meet link when doctor/system has OAuth access token.
 */
export async function createGoogleMeetEvent(opts: {
  accessToken?: string;
  summary: string;
  startTimeIso: string;
  endTimeIso: string;
  attendeeEmails?: string[];
}): Promise<TelemedMeetingResult | null> {
  try {
    if (!opts.accessToken) return null;
    const res = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${opts.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          summary: opts.summary,
          start: { dateTime: opts.startTimeIso },
          end: { dateTime: opts.endTimeIso },
          attendees: (opts.attendeeEmails || []).map((email) => ({ email })),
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
  doctorAccessToken?: string;
}): Promise<TelemedMeetingResult | null> {
  const settings = await getSettingsMap();
  if (settings.is_telemed_setting !== "1") return null;

  if (settings.google_meet_method === "1" && opts.doctorAccessToken) {
    const endIso = new Date(
      new Date(opts.startTimeIso).getTime() + (opts.durationMinutes || 30) * 60_000
    ).toISOString();
    const gm = await createGoogleMeetEvent({
      accessToken: opts.doctorAccessToken,
      summary: `MedicsOnline Consultation #${opts.appointmentId} - ${opts.serviceName}`,
      startTimeIso: opts.startTimeIso,
      endTimeIso: endIso,
    });
    if (gm) return gm;
  }

  if (settings.is_zoom === "1") {
    const zm = await createZoomMeeting({
      topic: `MedicsOnline #${opts.appointmentId} - ${opts.serviceName}`,
      startTimeIso: opts.startTimeIso,
      durationMinutes: opts.durationMinutes,
    });
    if (zm) return zm;
  }
  return null;
}

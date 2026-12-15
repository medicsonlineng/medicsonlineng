import { NextRequest, NextResponse } from "next/server";
import {
  getSettingsMap,
  resolveGoogleOAuthConfig,
  resolveGoogleOAuthOrigin,
  resolveRequestOrigin,
  signOAuthState,
  verifyOAuthState,
} from "@/lib/settings";
import { setSessionCookie } from "@/lib/auth";
import { appendRedirectParam, sanitizeRedirectPath } from "@/lib/redirect";

export async function GET(request: NextRequest) {
  const settings = await getSettingsMap();
  const requestOrigin = resolveRequestOrigin(request);

  // Support cross-host session handoff when initiating Google Sign-In from a vercel.app preview host
  const handoffToken = request.nextUrl.searchParams.get("handoff");
  if (handoffToken) {
    const data = verifyOAuthState(handoffToken);
    const jwt = typeof data?.t === "string" ? data.t : "";
    const dest = sanitizeRedirectPath(data?.dest, "/", requestOrigin);
    if (jwt) {
      const res = NextResponse.redirect(`${requestOrigin}${dest}`);
      setSessionCookie(res, jwt, true);
      return res;
    }
    return NextResponse.redirect(`${requestOrigin}/login?error=Google+session+expired`);
  }

  const safeRedirect = sanitizeRedirectPath(
    request.nextUrl.searchParams.get("redirect") || request.nextUrl.searchParams.get("next"),
    "/",
    requestOrigin
  );

  if (settings.is_google_login === "0") {
    return NextResponse.redirect(
      appendRedirectParam(
        `${requestOrigin}/login?error=${encodeURIComponent("Google Sign-In is disabled in Admin Settings.")}`,
        safeRedirect,
        requestOrigin
      )
    );
  }

  const { clientId, clientSecret } = resolveGoogleOAuthConfig(settings, "login");
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      appendRedirectParam(
        `${requestOrigin}/login?error=${encodeURIComponent("Google OAuth Client ID or Secret is not configured in Admin -> Settings -> Integrations.")}`,
        safeRedirect,
        requestOrigin
      )
    );
  }

  const oauthOrigin = resolveGoogleOAuthOrigin(request, settings);
  const redirectUri = `${oauthOrigin}/api/auth/google/callback`;
  const state = signOAuthState({
    ru: redirectUri,
    ret: requestOrigin,
    rd: safeRedirect,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    include_granted_scopes: "true",
    prompt: "select_account",
    state,
  });
  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

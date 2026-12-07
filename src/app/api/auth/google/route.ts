import { NextRequest, NextResponse } from "next/server";
import { getSettingsMap, resolveGoogleOAuthConfig, resolveRequestOrigin } from "@/lib/settings";

export async function GET(request: NextRequest) {
  const settings = await getSettingsMap();
  const baseUrl = resolveRequestOrigin(request);

  if (settings.is_google_login === "0") {
    return NextResponse.redirect(
      `${baseUrl}/login?error=${encodeURIComponent("Google Sign-In is disabled in Admin Settings.")}`
    );
  }

  const { clientId, clientSecret } = resolveGoogleOAuthConfig(settings, "login");
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      `${baseUrl}/login?error=${encodeURIComponent("Google OAuth Client ID or Secret is not configured in Admin -> Settings -> Integrations.")}`
    );
  }

  const redirectUri = `${baseUrl}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
  });
  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

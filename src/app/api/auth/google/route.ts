import { NextResponse } from "next/server";
import { getSettingsMap } from "@/lib/settings";

export async function GET() {
  const settings = await getSettingsMap();
  const clientId = settings.google_client_id || process.env.GOOGLE_CLIENT_ID || "";
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");

  if (!clientId) {
    return NextResponse.redirect(`${baseUrl}/login?error=Google+Login+is+not+configured+in+Settings`);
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

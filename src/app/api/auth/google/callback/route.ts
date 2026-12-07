import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { getSettingsMap, resolveGoogleOAuthConfig, resolveRequestOrigin } from "@/lib/settings";
import { User, Role, ModelHasRole, Wallet, createWithAutoId } from "@/models";
import { getRoleDashboardPath, hashPassword, signSessionToken, setSessionCookie } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const baseUrl = resolveRequestOrigin(request);
  const oauthError = request.nextUrl.searchParams.get("error");
  if (oauthError) {
    return NextResponse.redirect(`${baseUrl}/login?error=${encodeURIComponent(`Google OAuth error: ${oauthError}`)}`);
  }

  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(`${baseUrl}/login?error=Google+OAuth+cancelled`);

  try {
    const settings = await getSettingsMap();
    const { clientId, clientSecret } = resolveGoogleOAuthConfig(settings, "login");
    const redirectUri = `${baseUrl}/api/auth/google/callback`;

    if (!clientId || !clientSecret) {
      return NextResponse.redirect(
        `${baseUrl}/login?error=${encodeURIComponent("Google OAuth Client ID/Secret not configured.")}`
      );
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenJson.access_token) {
      const detail = tokenJson.error_description || tokenJson.error || "Google token exchange failed";
      return NextResponse.redirect(`${baseUrl}/login?error=${encodeURIComponent(detail)}`);
    }

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const profile = (await profileRes.json()) as {
      email?: string;
      given_name?: string;
      family_name?: string;
      name?: string;
      picture?: string;
    };

    if (!profile.email) {
      return NextResponse.redirect(`${baseUrl}/login?error=Google+profile+missing+email`);
    }

    await connectDB();
    const email = profile.email.toLowerCase();
    let user = await User.findOne({ email, deleted_at: null }).lean<Record<string, unknown>>();
    if (user && (Number(user.is_banned ?? 0) === 1 || Number(user.status ?? 1) === 0)) {
      return NextResponse.redirect(
        `${baseUrl}/login?error=${encodeURIComponent("Your account is suspended or inactive.")}`
      );
    }
    if (!user) {
      const created = await createWithAutoId(User, "users", {
        first_name: profile.given_name || profile.name?.split(" ")[0] || "Patient",
        last_name: profile.family_name || profile.name?.split(" ").slice(1).join(" ") || "",
        email,
        password: await hashPassword(crypto.randomBytes(12).toString("hex")),
        user_type: "user",
        login_type: "google",
        status: 1,
        is_banned: 0,
        profile_image: profile.picture || null,
        email_verified_at: new Date(),
      });
      user = created;
      const userRole = await Role.findOne({ name: "user" }).lean<{ id: number }>();
      if (userRole) {
        await ModelHasRole.create({
          role_id: Number(userRole.id),
          model_type: "App\\Models\\User",
          model_id: Number(created.id),
        });
      }
      await createWithAutoId(Wallet, "wallets", {
        title: String(profile.name || "Wallet"),
        user_id: Number(created.id),
        amount: 0,
        status: 1,
      });
    }

    const userType = String(user.user_type || "user");
    const isStaff = ["admin", "demo_admin", "vendor", "doctor", "receptionist", "pharma"].includes(
      userType
    );
    const token = await signSessionToken(
      { uid: Number(user.id), role: userType, kind: isStaff ? "admin" : "user" },
      "30d"
    );
    const dest = getRoleDashboardPath([userType], userType);
    const res = NextResponse.redirect(`${baseUrl}${dest}`);
    setSessionCookie(res, token, true);
    return res;
  } catch (err) {
    console.error("[Google OAuth Callback]", err);
    return NextResponse.redirect(`${baseUrl}/login?error=Google+login+error`);
  }
}

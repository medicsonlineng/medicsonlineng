import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { getSettingsMap } from "@/lib/settings";
import { User, Role, ModelHasRole, Wallet, createWithAutoId } from "@/models";
import { hashPassword, signSessionToken, setSessionCookie } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(`${baseUrl}/login?error=Google+OAuth+cancelled`);

  try {
    const settings = await getSettingsMap();
    const clientId = settings.google_client_id || process.env.GOOGLE_CLIENT_ID || "";
    const clientSecret = settings.google_secretkey || process.env.GOOGLE_CLIENT_SECRET || "";
    const redirectUri = `${baseUrl}/api/auth/google/callback`;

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
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return NextResponse.redirect(`${baseUrl}/login?error=Google+token+exchange+failed`);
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
    let user = await User.findOne({ email }).lean<Record<string, unknown>>();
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

    const token = await signSessionToken(
      { uid: Number(user.id), role: String(user.user_type || "user"), kind: "user" },
      "30d"
    );
    const res = NextResponse.redirect(`${baseUrl}/`);
    setSessionCookie(res, token, true);
    return res;
  } catch (err) {
    console.error("[Google OAuth Callback]", err);
    return NextResponse.redirect(`${baseUrl}/login?error=Google+login+error`);
  }
}

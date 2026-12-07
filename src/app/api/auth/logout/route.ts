import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, PENDING_2FA_COOKIE, PASSWORD_CONFIRMED_COOKIE } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { PersonalAccessToken } from "@/models";
import crypto from "crypto";

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.toLowerCase().startsWith("bearer ")) {
      const raw = authHeader.slice(7).trim();
      const plain = raw.includes("|") ? raw.split("|")[1] : raw;
      const hashed = crypto.createHash("sha256").update(plain).digest("hex");
      await connectDB();
      await PersonalAccessToken.deleteOne({ token: hashed });
    }
  } catch {
    // ignore
  }
  const response = NextResponse.json({ status: true, message: "Logged out successfully." });
  clearSessionCookie(response);
  response.cookies.set(PENDING_2FA_COOKIE, "", { path: "/", maxAge: 0 });
  response.cookies.set(PASSWORD_CONFIRMED_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}

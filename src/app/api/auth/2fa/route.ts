import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";
import { connectDB } from "@/lib/db";
import { User } from "@/models";
import {
  PENDING_2FA_COOKIE,
  verifyPending2FAToken,
  signSessionToken,
  setSessionCookie,
  hydrateAuthUser,
} from "@/lib/auth";
import { BRAND_NAME, resolveRequestOrigin } from "@/lib/settings";
import { sendMail } from "@/lib/mail";
import { sanitizeRedirectPath } from "@/lib/redirect";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const pendingRaw = cookieStore.get(PENDING_2FA_COOKIE)?.value;
    if (!pendingRaw) {
      return NextResponse.json({ status: false, message: "No active 2FA session." }, { status: 401 });
    }
    const pending = await verifyPending2FAToken(pendingRaw);
    if (!pending) {
      return NextResponse.json({ status: false, message: "2FA session expired." }, { status: 401 });
    }

    await connectDB();
    const user = await User.findOne({ id: pending.uid }).lean<Record<string, unknown>>();
    if (!user) {
      return NextResponse.json({ status: false, message: "User not found." }, { status: 404 });
    }

    let qrDataUrl: string | null = null;
    let secret = String(user.google2fa_secret || "");

    if (pending.mode === "google2fa") {
      if (!secret) {
        const newSecret = new OTPAuth.Secret({ size: 20 });
        secret = newSecret.base32;
        await User.updateOne({ id: pending.uid }, { $set: { google2fa_secret: secret } });
      }
      if (Number(user.is_google_authentication) === 0) {
        const totp = new OTPAuth.TOTP({
          issuer: BRAND_NAME,
          label: String(user.email || pending.email),
          algorithm: "SHA1",
          digits: 6,
          period: 30,
          secret: OTPAuth.Secret.fromBase32(secret),
        });
        qrDataUrl = await QRCode.toDataURL(totp.toString());
      }
    }

    return NextResponse.json({
      status: true,
      mode: pending.mode,
      email: pending.email,
      is_demo: pending.email === "patient@medicsonline.ng" || pending.email === "john@gmail.com",
      already_enrolled: Number(user.is_google_authentication) === 1,
      qr_image: qrDataUrl,
      secret: qrDataUrl ? secret : null,
    });
  } catch (err) {
    console.error("[2FA GET]", err);
    return NextResponse.json({ status: false, message: "2FA setup error." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const pendingRaw = cookieStore.get(PENDING_2FA_COOKIE)?.value;
    if (!pendingRaw) {
      return NextResponse.json({ status: false, message: "2FA session expired. Please login again." }, { status: 401 });
    }
    const pending = await verifyPending2FAToken(pendingRaw);
    if (!pending) {
      return NextResponse.json({ status: false, message: "2FA session expired." }, { status: 401 });
    }

    const body = await request.json();
    await connectDB();
    const user = await User.findOne({ id: pending.uid }).lean<Record<string, unknown>>();
    if (!user) return NextResponse.json({ status: false, message: "User not found." }, { status: 404 });

    // Resend Email OTP
    if (body.action === "resend") {
      const isDemoPatient = pending.email === "patient@medicsonline.ng" || pending.email === "john@gmail.com";
      const otp = isDemoPatient
        ? 123456
        : Math.floor(100000 + Math.random() * 900000);
      await User.updateOne({ id: pending.uid }, { $set: { otp: String(otp) } });
      if (!isDemoPatient) {
        await sendMail({
          to: pending.email,
          subject: `${BRAND_NAME} Login OTP`,
          html: `<p>Your verification OTP is: <strong>${otp}</strong></p>`,
        });
      }
      return NextResponse.json({ status: true, message: "OTP resent to your email." });
    }

    const code = String(body.code || body.one_time_password || "").trim();
    if (!code) {
      return NextResponse.json({ status: false, message: "Verification code is required." }, { status: 422 });
    }

    let valid = false;
    if (pending.mode === "email") {
      valid = String(user.otp || "") === code;
    } else {
      const secret = String(user.google2fa_secret || "");
      if (secret) {
        const totp = new OTPAuth.TOTP({
          issuer: BRAND_NAME,
          label: pending.email,
          algorithm: "SHA1",
          digits: 6,
          period: 30,
          secret: OTPAuth.Secret.fromBase32(secret),
        });
        const delta = totp.validate({ token: code, window: 1 });
        valid = delta !== null;
      }
    }

    if (!valid) {
      return NextResponse.json({ status: false, message: "Invalid One Time Password." }, { status: 401 });
    }

    if (pending.mode === "google2fa") {
      await User.updateOne(
        { id: pending.uid },
        { $set: { is_google_authentication: 1, google_authentication_type: "google2fa" } }
      );
    } else {
      await User.updateOne({ id: pending.uid }, { $set: { otp: null } });
    }

    const hydrated = await hydrateAuthUser(pending.uid);
    const token = await signSessionToken({ uid: pending.uid, role: "user", kind: "user" }, "30d");
    const safeRedirect = sanitizeRedirectPath(
      body.redirect_to || pending.redirect,
      "/",
      resolveRequestOrigin(request)
    );

    const response = NextResponse.json({
      status: true,
      user: hydrated,
      redirect: safeRedirect,
      message: "Verification successful.",
    });
    setSessionCookie(response, token, true);
    response.cookies.set(PENDING_2FA_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  } catch (err) {
    console.error("[2FA POST]", err);
    return NextResponse.json({ status: false, message: "Verification failed." }, { status: 500 });
  }
}

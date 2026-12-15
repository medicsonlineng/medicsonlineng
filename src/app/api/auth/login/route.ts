import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models";
import {
  verifyPassword,
  signSessionToken,
  signPending2FAToken,
  setSessionCookie,
  hydrateAuthUser,
  getRoleDashboardPath,
  PENDING_2FA_COOKIE,
} from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { BRAND_NAME, isMultiVendor, resolveRequestOrigin } from "@/lib/settings";
import { appendRedirectParam, sanitizeRedirectPath } from "@/lib/redirect";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const portal = String(body.portal || "frontend"); // 'frontend' | 'admin'
    const remember = Boolean(body.remember ?? true);
    const use2FA = Boolean(body.use_2fa ?? false);
    const twoFaMode = (body.two_fa_mode === "google2fa" ? "google2fa" : "email") as
      | "email"
      | "google2fa";

    if (!email || !password) {
      return NextResponse.json(
        { status: false, message: "Email and password are required." },
        { status: 400 }
      );
    }

    const user = await User.findOne({
      email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
    }).lean<Record<string, unknown>>();

    if (!user) {
      return NextResponse.json(
        { status: false, message: "Please register before logging in." },
        { status: 401 }
      );
    }

    if (user.deleted_at) {
      return NextResponse.json(
        { status: false, is_deleted: true, message: "This account has been deleted." },
        { status: 403 }
      );
    }

    if (Number(user.is_banned) === 1 || Number(user.status) === 0) {
      return NextResponse.json(
        { status: false, message: "Your account is inactive or blocked. Please contact support." },
        { status: 403 }
      );
    }

    const validPwd = await verifyPassword(password, String(user.password || ""));
    if (!validPwd) {
      return NextResponse.json(
        { status: false, message: "These credentials do not match our records." },
        { status: 401 }
      );
    }

    const userId = Number(user.id);
    const hydrated = await hydrateAuthUser(userId);
    if (!hydrated) {
      return NextResponse.json({ status: false, message: "Unable to load user profile." }, { status: 500 });
    }

    const isPatient = hydrated.roles.includes("user") || hydrated.user_type === "user";

    if (portal === "frontend" && !isPatient) {
      return NextResponse.json(
        { status: false, message: "Access denied. Only patient accounts can log in here. Staff should use /admin/login." },
        { status: 403 }
      );
    }

    if (portal === "admin" && isPatient && !hydrated.roles.some((r) => r !== "user")) {
      return NextResponse.json(
        { status: false, message: "Patients cannot access the Admin/Staff portal. Please sign in at /login." },
        { status: 403 }
      );
    }

    if (portal === "admin") {
      const multiVendorEnabled = await isMultiVendor();
      const isSuperAdmin = hydrated.roles.includes("admin") || hydrated.roles.includes("demo_admin");

      if (!multiVendorEnabled && hydrated.roles.includes("vendor") && !isSuperAdmin) {
        return NextResponse.json(
          { status: false, message: "Multi-vendor mode is currently disabled by administrator." },
          { status: 403 }
        );
      }

      if (!isSuperAdmin && !user.email_verified_at) {
        return NextResponse.json(
          {
            status: false,
            pending_verification: true,
            message: "Your partner/staff account is awaiting administrator verification before portal login.",
          },
          { status: 403 }
        );
      }
    }

    const requestOrigin = resolveRequestOrigin(request);
    const safeRedirect = sanitizeRedirectPath(body.redirect_to, "/", requestOrigin);

    // Optional 2FA challenge on patient login (exact KiviCare parity)
    if (portal === "frontend" && (use2FA || Number(user.is_google_authentication) === 1)) {
      const mode: "email" | "google2fa" =
        Number(user.is_google_authentication) === 1 ? "google2fa" : twoFaMode;

      if (mode === "email") {
        const isDemoPatient = email === "patient@medicsonline.ng" || email === "john@gmail.com";
        const otp = isDemoPatient
          ? 123456
          : Math.floor(100000 + Math.random() * 900000);
        await User.updateOne({ id: userId }, { $set: { otp: String(otp), updated_at: new Date() } });
        if (!isDemoPatient) {
          await sendMail({
            to: email,
            subject: `${BRAND_NAME} Login Verification OTP`,
            html: `<p>Your one-time verification code to log in to <strong>${BRAND_NAME}</strong> is:</p><h2 style="letter-spacing:4px;color:#5670CC">${otp}</h2><p>This code expires in 15 minutes.</p>`,
          });
        }
      }

      const pendingToken = await signPending2FAToken({
        uid: userId,
        email,
        mode,
        redirect: safeRedirect,
      });
      const res = NextResponse.json({
        status: true,
        requires_2fa: true,
        mode,
        redirect: appendRedirectParam(`/multi-factor-auth?mode=${mode}`, safeRedirect),
        message: "Verification required.",
      });
      res.cookies.set(PENDING_2FA_COOKIE, pendingToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 900,
      });
      return res;
    }

    const kind = portal === "admin" ? "admin" : "user";
    const token = await signSessionToken(
      { uid: hydrated.id, role: hydrated.roles[0] || hydrated.user_type, kind },
      remember ? "30d" : "1d"
    );

    const redirect =
      portal === "admin"
        ? getRoleDashboardPath(hydrated.roles, hydrated.user_type)
        : safeRedirect;

    const response = NextResponse.json({
      status: true,
      requires_2fa: false,
      redirect,
      user: hydrated,
      message: "Login successful.",
    });
    setSessionCookie(response, token, remember);
    return response;
  } catch (err) {
    console.error("[Auth Login]", err);
    return NextResponse.json({ status: false, message: "Authentication error." }, { status: 500 });
  }
}

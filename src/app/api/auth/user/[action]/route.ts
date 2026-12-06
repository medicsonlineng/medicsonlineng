import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/mongoose";
import {
  AdminNotification,
  User,
  UserPasswordReset,
} from "@/lib/models";
import {
  getAppBaseUrl,
  issueUserEmailVerification,
  resendUserEmailVerification,
  sanitizeRedirectPath,
  verifyUserEmailOtp,
} from "@/lib/auth/email-verification";
import {
  apiError,
  apiSuccess,
  checkDemoAppMode,
  generateOtpCode,
  generateRandomToken,
  generateTwoFactorQrSvg,
  generateTwoFactorSecret,
  generateUniqueUsername,
  getAuthenticatedUser,
  hashPassword,
  recordLoginLog,
  validatePasswordStrength,
  verifyPassword,
  verifyTwoFactorCode,
} from "@/lib/auth/helpers";
import { clearSessionCookie, setSessionCookie } from "@/lib/auth/session";
import { getBasicSettings } from "@/lib/data/site-data";
import {
  renderOtpEmailHtml,
  renderWelcomeEmailHtml,
  sendEmail,
} from "@/lib/mail/mailer";
import { GlobalConst, NotificationConst } from "@/lib/constants";
import { broadcastAdminNotification } from "@/lib/realtime/pusher";
import { getPublicAssetUrl } from "@/lib/storage/r2";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  if (action === "me") {
    const user = await getAuthenticatedUser(req, { allowUnverified2FA: true });
    if (!user) return apiError("Unauthenticated", null, 401);
    const plain = user.toObject();
    return apiSuccess("Authenticated", {
      user: {
        ...plain,
        image_url: getPublicAssetUrl(user.image, "user-profile"),
      },
    });
  }
  if (action === "2fa-info") {
    const user = await getAuthenticatedUser(req);
    if (!user) return apiError("Unauthenticated", null, 401);
    if (!user.email_verified) {
      return apiError("Please verify your email address first.", { code: "EMAIL_UNVERIFIED" }, 403);
    }
    if (!user.two_factor_secret) {
      user.two_factor_secret = generateTwoFactorSecret();
      await user.save();
    }
    const qr = await generateTwoFactorQrSvg({
      email: user.email,
      secret: user.two_factor_secret,
    });
    return apiSuccess("2FA info fetched", {
      secret: user.two_factor_secret,
      status: user.two_factor_status,
      qrSvg: qr.qrSvg,
      qrDataUrl: qr.qrDataUrl,
    });
  }
  return apiError("Unsupported GET action", null, 404);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  try {
    return await handleUserAuthPost(req, context);
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      return apiError("An account with these details already exists.", null, 422);
    }
    console.error("[auth-user-post-error]", err);
    return apiError("Something went wrong. Please try again.", null, 500);
  }
}

async function handleUserAuthPost(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  await connectDB();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const settings = await getBasicSettings();

  if (action === "login") {
    const credentials = String(body.credentials || body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!credentials || !password) {
      return apiError("Email/username and password are required.", null, 422);
    }
    const user = await User.findOne({
      $or: [{ email: credentials }, { username: credentials }],
      deleted_at: null,
    }).select("+password");
    if (!user) return apiError("Invalid credentials.", null, 401);
    if (!user.status) return apiError("Your account has been suspended.", null, 403);
    const valid = await verifyPassword(password, user.password);
    if (!valid) return apiError("Invalid credentials.", null, 401);

    user.two_factor_verified = false;
    await user.save();
    await recordLoginLog("user", user._id.toString(), req);
    await setSessionCookie("user", {
      id: user._id.toString(),
      guard: "user",
      email: user.email,
      username: user.username,
      twoFactorPassed: !user.two_factor_status,
    });

    const safeRedirect = sanitizeRedirectPath(body.redirect, "/user/dashboard");

    if (!user.email_verified) {
      const issued = await issueUserEmailVerification(user, settings);
      const verifyUrl =
        safeRedirect !== "/user/dashboard"
          ? `/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(safeRedirect)}`
          : `/authorize/mail/${issued.record.token}`;
      return apiSuccess(
        issued.emailSent
          ? "Please verify your email address. Check your inbox for the verification code."
          : "Please verify your email address. Click Resend Code if you didn't receive the email.",
        {
          redirect: verifyUrl,
          requiresEmailVerify: true,
          emailSent: issued.emailSent,
        }
      );
    }

    if (user.two_factor_status) {
      return apiSuccess("2FA verification required.", {
        redirect: "/authorize/google-2fa",
        requires2FA: true,
      });
    }

    return apiSuccess("Login successful!", {
      redirect: safeRedirect,
      user: {
        id: user._id.toString(),
        firstname: user.firstname,
        lastname: user.lastname,
        email: user.email,
        username: user.username,
      },
    });
  }

  if (action === "register") {
    if (!settings.user_registration) {
      return apiError("User registration is currently disabled.", null, 403);
    }
    const firstname = String(body.firstname || "").trim();
    const lastname = String(body.lastname || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const agree = Boolean(body.agree);

    if (!firstname || !email || !password) {
      return apiError("First name, email, and password are required.", null, 422);
    }
    if (settings.agree_policy && !agree) {
      return apiError("You must agree to the Terms & Privacy Policy.", null, 422);
    }
    const pwErr = validatePasswordStrength(password, Boolean(settings.secure_password));
    if (pwErr) return apiError(pwErr, null, 422);

    const existing = await User.findOne({ email });
    if (existing) return apiError("Email address is already registered.", null, 422);

    const username = await generateUniqueUsername(`${firstname}${lastname}`, "user");
    const country = String(body.country || "Nigeria").trim() || "Nigeria";
    const mobileCode = String(body.mobile_code || "+234").trim() || "+234";
    const user = await User.create({
      firstname,
      lastname,
      username,
      email,
      password: await hashPassword(password),
      mobile_code: mobileCode,
      address: { country, state: "", city: "", zip: "", address: "" },
      status: true,
      email_verified: !settings.email_verification,
      sms_verified: true,
      two_factor_verified: false,
      two_factor_status: false,
    });

    await recordLoginLog("user", user._id.toString(), req);
    const notifMsg = {
      title: `New patient registered: ${user.firstname} ${user.lastname || ""}`.trim(),
      time: new Date().toLocaleTimeString(),
      image: getPublicAssetUrl(user.image, "user-profile"),
    };
    await AdminNotification.create({
      type: NotificationConst.SIDE_NAV,
      message: notifMsg,
    }).catch(() => {});
    await broadcastAdminNotification({ message: notifMsg }).catch(() => {});

    await setSessionCookie("user", {
      id: user._id.toString(),
      guard: "user",
      email: user.email,
      username: user.username,
      twoFactorPassed: true,
    });

    const appUrl = getAppBaseUrl(req);
    const safeRedirect = sanitizeRedirectPath(body.redirect, "/user/dashboard");

    if (!user.email_verified) {
      const issued = await issueUserEmailVerification(user, settings);
      const verifyUrl =
        safeRedirect !== "/user/dashboard"
          ? `/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(safeRedirect)}`
          : `/authorize/mail/${issued.record.token}`;
      return apiSuccess(
        issued.emailSent
          ? "Registration successful! Please check your email inbox for the 6-digit verification code."
          : "Registration successful! We couldn't send the verification email right now — please click Resend Code.",
        {
          redirect: verifyUrl,
          requiresEmailVerify: true,
          emailSent: issued.emailSent,
        }
      );
    }

    if (settings.email_notification !== false) {
      await sendEmail({
        to: user.email,
        subject: `Welcome to ${settings.site_name}!`,
        html: renderWelcomeEmailHtml({
          siteName: settings.site_name,
          recipientName: user.firstname,
          accountType: "Patient",
          portalUrl: `${appUrl}/user/dashboard`,
          verified: false,
        }),
      }).catch(() => {});
    }

    return apiSuccess("Registration successful!", {
      redirect: safeRedirect,
    });
  }

  if (action === "logout") {
    await clearSessionCookie("user");
    return apiSuccess("Logged out successfully.", { redirect: "/login" });
  }

  if (action === "forgot-send") {
    const credentials = String(body.credentials || body.email || "").trim().toLowerCase();
    const user = await User.findOne({
      $or: [{ email: credentials }, { username: credentials }],
    });
    if (!user) return apiError("No account found with that email or username.", null, 404);
    const code = generateOtpCode(6);
    const token = generateRandomToken(80);
    await UserPasswordReset.deleteMany({ user_id: user._id });
    await UserPasswordReset.create({ user_id: user._id, email: user.email, code, token });
    await sendEmail({
      to: user.email,
      subject: "Password Reset Code",
      html: renderOtpEmailHtml({
        siteName: settings.site_name,
        recipientName: user.firstname,
        title: "Use this 6-digit code to reset your password:",
        code,
      }),
    });
    return apiSuccess("Verification code sent to your email.", {
      token,
      redirect: `/password/forgot/verify/${token}`,
    });
  }

  if (action === "forgot-verify") {
    const token = String(body.token || "");
    const code = Number(String(body.code || "").replace(/\s+/g, ""));
    const rec = await UserPasswordReset.findOne({ token });
    if (!rec) return apiError("Invalid or expired reset token.", null, 400);
    const expMs = (settings.otp_exp_seconds || GlobalConst.DEFAULT_TOKEN_EXP_SEC) * 1000;
    if (Date.now() - rec.createdAt.getTime() > expMs) {
      await UserPasswordReset.deleteOne({ _id: rec._id });
      return apiError("Verification code expired. Please request a new one.", null, 400);
    }
    if (rec.code !== code) return apiError("Invalid verification code.", null, 400);
    return apiSuccess("Code verified.", {
      token,
      redirect: `/password/forgot/reset/${token}`,
    });
  }

  if (action === "forgot-resend") {
    const token = String(body.token || "");
    const rec = await UserPasswordReset.findOne({ token }).populate("user_id");
    if (!rec) return apiError("Invalid reset session.", null, 400);
    const cooldownMs = GlobalConst.USER_PASS_RESEND_TIME_MINUTE * 60_000;
    const elapsed = Date.now() - new Date(rec.createdAt).getTime();
    if (elapsed < cooldownMs) {
      const waitSec = Math.ceil((cooldownMs - elapsed) / 1000);
      return apiError(
        `You can resend verification code after ${waitSec} seconds.`,
        { wait_time: waitSec },
        429
      );
    }
    const newCode = generateOtpCode(6);
    const mailRes = await sendEmail({
      to: rec.email || "",
      subject: "Password Reset Code (Resent)",
      html: renderOtpEmailHtml({
        siteName: settings.site_name,
        recipientName: "Patient",
        title: "Your new 6-digit password reset code:",
        code: newCode,
      }),
    });
    if (!mailRes.sent) {
      return apiError("Failed to send reset code email. Please try again.", null, 502);
    }
    const now = new Date();
    await UserPasswordReset.collection.updateOne(
      { _id: rec._id },
      { $set: { code: newCode, createdAt: now, updatedAt: now } }
    );
    return apiSuccess("A new verification code has been sent.", {
      wait_time: GlobalConst.USER_PASS_RESEND_TIME_MINUTE * 60,
    });
  }

  if (action === "forgot-reset") {
    const token = String(body.token || "");
    const password = String(body.password || "");
    const passwordConfirmation = String(body.password_confirmation || "");
    if (password !== passwordConfirmation) {
      return apiError("Passwords do not match.", null, 422);
    }
    const pwErr = validatePasswordStrength(password, Boolean(settings.secure_password));
    if (pwErr) return apiError(pwErr, null, 422);
    const rec = await UserPasswordReset.findOne({ token });
    if (!rec) return apiError("Invalid or expired reset token.", null, 400);
    await User.findByIdAndUpdate(rec.user_id, { password: await hashPassword(password) });
    await UserPasswordReset.deleteMany({ user_id: rec.user_id });
    return apiSuccess("Password reset successfully! Please log in.", { redirect: "/login" });
  }

  if (action === "mail-verify") {
    const user = await getAuthenticatedUser(req, { allowUnverified2FA: true });
    if (!user) return apiError("Unauthenticated", null, 401);
    const token = String(body.token || "");
    const safeRedirect = sanitizeRedirectPath(body.redirect, "/user/dashboard");
    const result = await verifyUserEmailOtp({
      user,
      codeRaw: body.code,
      token,
      settings,
      req,
    });
    if (!result.ok) {
      return apiError(
        result.error,
        result.expired ? { expired: true, wait_time: 0 } : null,
        result.status
      );
    }
    const nextRedirect =
      user.two_factor_status && !user.two_factor_verified
        ? "/authorize/google-2fa"
        : safeRedirect;
    return apiSuccess("Email verified successfully!", { redirect: nextRedirect });
  }

  if (action === "mail-resend") {
    const user = await getAuthenticatedUser(req, { allowUnverified2FA: true });
    if (!user) return apiError("Unauthenticated", null, 401);
    if (user.email_verified) {
      return apiSuccess("Your email address is already verified.", {
        redirect: "/user/dashboard",
      });
    }
    const token = String(body.token || "");
    const result = await resendUserEmailVerification(user, token, settings);
    if (!result.ok) {
      return apiError(
        result.error,
        result.waitTime != null ? { wait_time: result.waitTime, token: result.token } : null,
        result.status
      );
    }
    return apiSuccess("Verification code resent successfully!", {
      token: result.token,
      wait_time: result.waitTime,
    });
  }

  if (action === "2fa-verify") {
    const user = await getAuthenticatedUser(req, { allowUnverified2FA: true });
    if (!user) return apiError("Unauthenticated", null, 401);
    const code = String(body.code || "").trim();
    if (!user.two_factor_secret || !verifyTwoFactorCode(user.two_factor_secret, code)) {
      return apiError("Invalid 2FA verification code.", null, 400);
    }
    user.two_factor_verified = true;
    await user.save();
    await setSessionCookie("user", {
      id: user._id.toString(),
      guard: "user",
      email: user.email,
      username: user.username,
      twoFactorPassed: true,
    });
    return apiSuccess("2FA verified successfully!", { redirect: "/user/dashboard" });
  }

  if (action === "2fa-toggle") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const user = await getAuthenticatedUser(req);
    if (!user) return apiError("Unauthenticated", null, 401);
    if (!user.email_verified) {
      return apiError("Please verify your email address first.", { code: "EMAIL_UNVERIFIED" }, 403);
    }
    if (!user.two_factor_secret) {
      user.two_factor_secret = generateTwoFactorSecret();
    }
    user.two_factor_status = !user.two_factor_status;
    user.two_factor_verified = true;
    await user.save();
    return apiSuccess(
      user.two_factor_status ? "Google 2FA enabled." : "Google 2FA disabled.",
      { two_factor_status: user.two_factor_status }
    );
  }

  return apiError("Unsupported user auth action.", null, 404);
}

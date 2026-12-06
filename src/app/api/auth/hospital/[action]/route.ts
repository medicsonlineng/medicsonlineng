import { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db/mongoose";
import {
  AdminNotification,
  Currency,
  Hospital,
  HospitalOfflineWallet,
  HospitalPasswordReset,
  HospitalWallet,
  SetupKyc,
} from "@/lib/models";
import {
  getAppBaseUrl,
  issueHospitalEmailVerification,
  resendHospitalEmailVerification,
  sanitizeRedirectPath,
  verifyHospitalEmailOtp,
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
  getAuthenticatedHospital,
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
import { broadcastAdminNotification, notifyAdminEvent } from "@/lib/realtime/pusher";
import { processDynamicFormSubmission } from "@/lib/validators/dynamic-fields";
import { getPublicAssetUrl } from "@/lib/storage/r2";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  if (action === "me") {
    const hospital = await getAuthenticatedHospital(req, { allowUnverified2FA: true });
    if (!hospital) return apiError("Unauthenticated", null, 401);
    const plain = hospital.toObject();
    return apiSuccess("Authenticated", {
      hospital: {
        ...plain,
        image_url: getPublicAssetUrl(hospital.image, "hospital-profile"),
      },
    });
  }
  if (action === "2fa-info") {
    const hospital = await getAuthenticatedHospital(req);
    if (!hospital) return apiError("Unauthenticated", null, 401);
    if (!hospital.email_verified) {
      return apiError("Please verify your hospital email address first.", { code: "EMAIL_UNVERIFIED" }, 403);
    }
    if (!hospital.two_factor_secret) {
      hospital.two_factor_secret = generateTwoFactorSecret();
      await hospital.save();
    }
    const qr = await generateTwoFactorQrSvg({
      email: hospital.email,
      secret: hospital.two_factor_secret,
    });
    return apiSuccess("2FA info fetched", {
      secret: hospital.two_factor_secret,
      status: hospital.two_factor_status,
      qrSvg: qr.qrSvg,
      qrDataUrl: qr.qrDataUrl,
    });
  }
  if (action === "kyc-info") {
    const hospital = await getAuthenticatedHospital(req);
    if (!hospital) return apiError("Unauthenticated", null, 401);
    if (!hospital.email_verified) {
      return apiError("Please verify your hospital email address first.", { code: "EMAIL_UNVERIFIED" }, 403);
    }
    await connectDB();
    const setupKyc = await SetupKyc.findOne({ slug: "hospital" }).lean();
    return apiSuccess("KYC info loaded", {
      kyc_verified: hospital.kyc_verified,
      kyc_data: hospital.kyc_data,
      fields: setupKyc?.fields || [],
    });
  }
  return apiError("Unsupported GET action", null, 404);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  try {
    return await handleHospitalAuthPost(req, context);
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      return apiError("A hospital account with these details already exists.", null, 422);
    }
    console.error("[auth-hospital-post-error]", err);
    return apiError("Something went wrong. Please try again.", null, 500);
  }
}

async function handleHospitalAuthPost(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  await connectDB();
  const settings = await getBasicSettings();

  // Multipart KYC submission
  if (action === "kyc-submit") {
    const hospital = await getAuthenticatedHospital(req);
    if (!hospital) return apiError("Unauthenticated", null, 401);
    if (!hospital.email_verified) {
      return apiError("Please verify your hospital email address first.", { code: "EMAIL_UNVERIFIED" }, 403);
    }
    if (hospital.kyc_verified === GlobalConst.APPROVED) {
      return apiError("Your hospital KYC is already verified.", null, 400);
    }
    if (hospital.kyc_verified === GlobalConst.PENDING) {
      return apiError("Your KYC submission is currently pending admin review.", null, 400);
    }
    const setupKyc = await SetupKyc.findOne({ slug: "hospital" }).lean();
    if (!setupKyc || setupKyc.status === false || !setupKyc.fields?.length) {
      return apiError("KYC verification form is currently unavailable.", null, 400);
    }
    const formData = await req.formData();
    const { data, errors } = await processDynamicFormSubmission({
      fields: setupKyc.fields,
      formData,
      fileCategory: "kyc-files",
      subFolder: hospital._id.toString(),
    });
    if (errors.length > 0) return apiError(errors, null, 422);

    hospital.kyc_data = {
      data,
      reject_reason: null,
      submitted_at: new Date(),
    };
    hospital.kyc_verified = GlobalConst.PENDING;
    await hospital.save();
    await notifyAdminEvent({
      type: "KYC",
      kind: "kyc",
      title: `Hospital KYC Submitted: ${hospital.hospital_name}`,
      subtitle: hospital.email,
      image: getPublicAssetUrl(hospital.image, "hospital-profile"),
      href: "/admin/hospitals?tab=kyc-unverified",
    });
    return apiSuccess("KYC information submitted for review.", {
      kyc_verified: hospital.kyc_verified,
      kyc_data: hospital.kyc_data,
    });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (action === "login") {
    const credentials = String(body.credentials || body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!credentials || !password) {
      return apiError("Email/username and password are required.", null, 422);
    }
    const hospital = await Hospital.findOne({
      $or: [{ email: credentials }, { username: credentials }],
      deleted_at: null,
    }).select("+password");
    if (!hospital) return apiError("Invalid credentials.", null, 401);
    if (!hospital.status) return apiError("Your hospital account is suspended.", null, 403);
    const valid = await verifyPassword(password, hospital.password);
    if (!valid) return apiError("Invalid credentials.", null, 401);

    hospital.two_factor_verified = false;
    await hospital.save();
    await recordLoginLog("hospital", hospital._id.toString(), req);
    await setSessionCookie("hospital", {
      id: hospital._id.toString(),
      guard: "hospital",
      email: hospital.email,
      username: hospital.username,
      twoFactorPassed: !hospital.two_factor_status,
    });

    const safeRedirect = sanitizeRedirectPath(body.redirect, "/hospitals/dashboard");

    if (!hospital.email_verified) {
      const issued = await issueHospitalEmailVerification(hospital, settings);
      const verifyUrl =
        safeRedirect !== "/hospitals/dashboard"
          ? `/hospitals/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(safeRedirect)}`
          : `/hospitals/authorize/mail/${issued.record.token}`;
      return apiSuccess(
        issued.emailSent
          ? "Please verify your hospital email address. Check your inbox for the verification code."
          : "Please verify your hospital email address. Click Resend Code if you didn't receive the email.",
        {
          redirect: verifyUrl,
          requiresEmailVerify: true,
          emailSent: issued.emailSent,
        }
      );
    }

    if (hospital.two_factor_status) {
      return apiSuccess("2FA verification required.", {
        redirect: "/hospitals/authorize/google-2fa",
        requires2FA: true,
      });
    }

    return apiSuccess("Hospital login successful!", {
      redirect: safeRedirect,
    });
  }

  if (action === "register") {
    if (!settings.hospital_registration) {
      return apiError("Hospital registration is currently disabled.", null, 403);
    }
    const hospital_name = String(body.hospital_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const agree = Boolean(body.agree);

    if (!hospital_name || !email || !password) {
      return apiError("Hospital name, email, and password are required.", null, 422);
    }
    if (settings.hospital_agree_policy && !agree) {
      return apiError("You must agree to the Terms & Privacy Policy.", null, 422);
    }
    const pwErr = validatePasswordStrength(
      password,
      Boolean(settings.hospital_secure_password)
    );
    if (pwErr) return apiError(pwErr, null, 422);

    const existing = await Hospital.findOne({ email });
    if (existing) return apiError("Email is already registered.", null, 422);

    const username = await generateUniqueUsername(hospital_name, "hospital");
    const country = String(body.country || "Nigeria").trim() || "Nigeria";
    const mobileCode = String(body.mobile_code || "+234").trim() || "+234";
    const hospital = await Hospital.create({
      hospital_name,
      username,
      email,
      password: await hashPassword(password),
      mobile_code: mobileCode,
      address: { country, state: "", city: "", zip: "", address: "" },
      status: true,
      email_verified: !settings.hospital_email_verification,
      sms_verified: true,
      kyc_verified: settings.hospital_kyc_verification
        ? GlobalConst.DEFAULT
        : GlobalConst.VERIFIED,
    });

    // Create default HospitalWallet(s) and HospitalOfflineWallet idempotently
    const activeCurrencies = await Currency.find({ status: true }).lean();
    for (const cur of activeCurrencies) {
      await HospitalWallet.updateOne(
        { hospital_id: hospital._id, currency_id: cur._id },
        { $setOnInsert: { hospital_id: hospital._id, currency_id: cur._id, balance: 0, status: true } },
        { upsert: true }
      );
    }
    await HospitalOfflineWallet.updateOne(
      { hospital_id: hospital._id },
      { $setOnInsert: { hospital_id: hospital._id, balance: 0, status: true } },
      { upsert: true }
    );
    revalidateTag("catalog-data");

    await recordLoginLog("hospital", hospital._id.toString(), req);
    const notifMsg = {
      title: `New hospital registered: ${hospital.hospital_name}`,
      time: new Date().toLocaleTimeString(),
      image: getPublicAssetUrl(hospital.image, "hospital-profile"),
    };
    await AdminNotification.create({
      type: NotificationConst.SIDE_NAV,
      message: notifMsg,
    }).catch(() => {});
    await broadcastAdminNotification({ message: notifMsg }).catch(() => {});

    await setSessionCookie("hospital", {
      id: hospital._id.toString(),
      guard: "hospital",
      email: hospital.email,
      username: hospital.username,
      twoFactorPassed: true,
    });

    const appUrl = getAppBaseUrl(req);
    const safeRedirect = sanitizeRedirectPath(body.redirect, "/hospitals/dashboard");

    if (!hospital.email_verified) {
      const issued = await issueHospitalEmailVerification(hospital, settings);
      const verifyUrl =
        safeRedirect !== "/hospitals/dashboard"
          ? `/hospitals/authorize/mail/${issued.record.token}?redirect=${encodeURIComponent(safeRedirect)}`
          : `/hospitals/authorize/mail/${issued.record.token}`;
      return apiSuccess(
        issued.emailSent
          ? "Hospital registered! Please check your email inbox for the 6-digit verification code."
          : "Hospital registered! We couldn't send the verification email right now — please click Resend Code.",
        {
          redirect: verifyUrl,
          requiresEmailVerify: true,
          emailSent: issued.emailSent,
        }
      );
    }

    if (settings.hospital_email_notification !== false) {
      await sendEmail({
        to: hospital.email,
        subject: `Welcome to ${settings.hospital_site_name}!`,
        html: renderWelcomeEmailHtml({
          siteName: settings.hospital_site_name,
          recipientName: hospital.hospital_name,
          accountType: "Hospital",
          portalUrl: `${appUrl}/hospitals/dashboard`,
          verified: false,
        }),
      }).catch(() => {});
    }

    return apiSuccess("Hospital registered successfully!", {
      redirect: safeRedirect,
    });
  }

  if (action === "logout") {
    await clearSessionCookie("hospital");
    return apiSuccess("Logged out successfully.", { redirect: "/hospitals/login" });
  }

  if (action === "forgot-send") {
    const credentials = String(body.credentials || body.email || "").trim().toLowerCase();
    const hospital = await Hospital.findOne({
      $or: [{ email: credentials }, { username: credentials }],
    });
    if (!hospital) return apiError("Hospital account not found.", null, 404);
    const code = generateOtpCode(6);
    const token = generateRandomToken(80);
    await HospitalPasswordReset.deleteMany({ hospital_id: hospital._id });
    await HospitalPasswordReset.create({
      hospital_id: hospital._id,
      email: hospital.email,
      code,
      token,
    });
    await sendEmail({
      to: hospital.email,
      subject: "Hospital Password Reset Code",
      html: renderOtpEmailHtml({
        siteName: settings.hospital_site_name,
        recipientName: hospital.hospital_name,
        title: "Use this 6-digit code to reset your password:",
        code,
      }),
    });
    return apiSuccess("Reset code sent to your email.", {
      token,
      redirect: `/hospitals/password/forgot/verify/${token}`,
    });
  }

  if (action === "forgot-verify") {
    // Fixed Laravel bug: query strictly by token instead of first()
    const token = String(body.token || "");
    const code = Number(String(body.code || "").replace(/\s+/g, ""));
    const rec = await HospitalPasswordReset.findOne({ token });
    if (!rec) return apiError("Invalid or expired reset token.", null, 400);
    const expMs = (settings.otp_exp_seconds || GlobalConst.DEFAULT_TOKEN_EXP_SEC) * 1000;
    if (Date.now() - new Date(rec.createdAt).getTime() > expMs) {
      await HospitalPasswordReset.deleteOne({ _id: rec._id });
      return apiError("Verification code expired. Please request a new one.", null, 400);
    }
    if (rec.code !== code) return apiError("Invalid verification code.", null, 400);
    return apiSuccess("Code verified.", {
      token,
      redirect: `/hospitals/password/forgot/reset/${token}`,
    });
  }

  if (action === "forgot-resend") {
    const token = String(body.token || "");
    const rec = await HospitalPasswordReset.findOne({ token });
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
      subject: "Hospital Password Reset Code (Resent)",
      html: renderOtpEmailHtml({
        siteName: settings.hospital_site_name,
        recipientName: "Hospital Partner",
        title: "Your new 6-digit reset code:",
        code: newCode,
      }),
    });
    if (!mailRes.sent) {
      return apiError("Failed to send reset code email. Please try again.", null, 502);
    }
    const now = new Date();
    await HospitalPasswordReset.collection.updateOne(
      { _id: rec._id },
      { $set: { code: newCode, createdAt: now, updatedAt: now } }
    );
    return apiSuccess("Verification code resent.", {
      wait_time: GlobalConst.USER_PASS_RESEND_TIME_MINUTE * 60,
    });
  }

  if (action === "forgot-reset") {
    const token = String(body.token || "");
    const password = String(body.password || "");
    const passwordConfirmation = String(body.password_confirmation || "");
    if (password !== passwordConfirmation) return apiError("Passwords do not match.", null, 422);
    const pwErr = validatePasswordStrength(
      password,
      Boolean(settings.hospital_secure_password)
    );
    if (pwErr) return apiError(pwErr, null, 422);
    const rec = await HospitalPasswordReset.findOne({ token });
    if (!rec) return apiError("Invalid or expired reset token.", null, 400);
    await Hospital.findByIdAndUpdate(rec.hospital_id, {
      password: await hashPassword(password),
    });
    await HospitalPasswordReset.deleteMany({ hospital_id: rec.hospital_id });
    return apiSuccess("Password reset successfully!", {
      redirect: "/hospitals/login",
    });
  }

  if (action === "mail-verify") {
    const hospital = await getAuthenticatedHospital(req, { allowUnverified2FA: true });
    if (!hospital) return apiError("Unauthenticated", null, 401);
    const token = String(body.token || "");
    const safeRedirect = sanitizeRedirectPath(body.redirect, "/hospitals/dashboard");
    const result = await verifyHospitalEmailOtp({
      hospital,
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
      hospital.two_factor_status && !hospital.two_factor_verified
        ? "/hospitals/authorize/google-2fa"
        : safeRedirect;
    return apiSuccess("Email verified successfully!", { redirect: nextRedirect });
  }

  if (action === "mail-resend") {
    const hospital = await getAuthenticatedHospital(req, { allowUnverified2FA: true });
    if (!hospital) return apiError("Unauthenticated", null, 401);
    if (hospital.email_verified) {
      return apiSuccess("Your hospital email address is already verified.", {
        redirect: "/hospitals/dashboard",
      });
    }
    const token = String(body.token || "");
    const result = await resendHospitalEmailVerification(hospital, token, settings);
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
    const hospital = await getAuthenticatedHospital(req, { allowUnverified2FA: true });
    if (!hospital) return apiError("Unauthenticated", null, 401);
    const code = String(body.code || "").trim();
    if (!hospital.two_factor_secret || !verifyTwoFactorCode(hospital.two_factor_secret, code)) {
      return apiError("Invalid 2FA code.", null, 400);
    }
    hospital.two_factor_verified = true;
    await hospital.save();
    await setSessionCookie("hospital", {
      id: hospital._id.toString(),
      guard: "hospital",
      email: hospital.email,
      username: hospital.username,
      twoFactorPassed: true,
    });
    return apiSuccess("2FA verified!", { redirect: "/hospitals/dashboard" });
  }

  if (action === "2fa-toggle") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const hospital = await getAuthenticatedHospital(req);
    if (!hospital) return apiError("Unauthenticated", null, 401);
    if (!hospital.email_verified) {
      return apiError("Please verify your hospital email address first.", { code: "EMAIL_UNVERIFIED" }, 403);
    }
    if (!hospital.two_factor_secret) {
      hospital.two_factor_secret = generateTwoFactorSecret();
    }
    hospital.two_factor_status = !hospital.two_factor_status;
    hospital.two_factor_verified = true;
    await hospital.save();
    return apiSuccess(
      hospital.two_factor_status ? "Google 2FA enabled." : "Google 2FA disabled.",
      { two_factor_status: hospital.two_factor_status }
    );
  }

  return apiError("Unsupported hospital auth action.", null, 404);
}

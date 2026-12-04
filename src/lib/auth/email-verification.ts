import {
  HospitalAuthorization,
  IHospital,
  IHospitalAuthorization,
  IUser,
  IUserAuthorization,
  UserAuthorization,
} from "@/lib/models";
import { generateOtpCode, generateRandomToken } from "@/lib/auth/helpers";
import { GlobalConst } from "@/lib/constants";
import {
  renderOtpEmailHtml,
  renderWelcomeEmailHtml,
  sendEmail,
} from "@/lib/mail/mailer";

type EmailVerificationSettings = {
  site_name?: string;
  hospital_site_name?: string;
  otp_exp_seconds?: number;
  email_notification?: boolean;
  hospital_email_notification?: boolean;
};

export function sanitizeRedirectPath(raw: unknown, fallback: string): string {
  const val = typeof raw === "string" ? raw.trim() : "";
  if (
    !val ||
    !val.startsWith("/") ||
    val.startsWith("//") ||
    val.startsWith("/login") ||
    val.startsWith("/register") ||
    val.startsWith("/authorize/mail") ||
    val.startsWith("/hospitals/login") ||
    val.startsWith("/hospitals/register") ||
    val.startsWith("/hospitals/authorize/mail")
  ) {
    return fallback;
  }
  return val;
}

const CANONICAL_APP_URL = "https://www.medicsonline.ng";

function isLocalHost(hostOrUrl: string): boolean {
  const lower = hostOrUrl.toLowerCase();
  return (
    lower.includes("localhost") ||
    lower.includes("127.0.0.1") ||
    lower.includes("0.0.0.0") ||
    lower.includes("[::1]")
  );
}

/**
 * Resolves the public origin for links inside transactional emails (similar to Laravel's `url()`).
 * Prefers the live incoming public request host so cookies/sessions match the exact domain the user
 * verified on, and never emits broken `http://localhost:...` links into email inboxes.
 */
export function getAppBaseUrl(req?: {
  headers?: Headers;
  nextUrl?: { origin?: string };
}): string {
  if (req?.headers) {
    const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const host = fwdHost || req.headers.get("host")?.trim() || "";
    if (host && !isLocalHost(host)) {
      const fwdProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
      const proto = fwdProto || "https";
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
  }
  if (req?.nextUrl?.origin && !isLocalHost(req.nextUrl.origin)) {
    return req.nextUrl.origin.replace(/\/+$/, "");
  }
  const envUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
  if (envUrl && !isLocalHost(envUrl)) {
    return envUrl.replace(/\/+$/, "");
  }
  const vercelProd = (process.env.VERCEL_PROJECT_PRODUCTION_URL || "").trim();
  if (vercelProd && !isLocalHost(vercelProd)) {
    return `https://${vercelProd.replace(/^https?:\/\//, "")}`.replace(/\/+$/, "");
  }
  return CANONICAL_APP_URL;
}

export function getOtpExpiryMs(settings?: EmailVerificationSettings | null): number {
  const secs = Number(settings?.otp_exp_seconds || GlobalConst.DEFAULT_TOKEN_EXP_SEC);
  return Math.max(60, Number.isFinite(secs) && secs > 0 ? secs : GlobalConst.DEFAULT_TOKEN_EXP_SEC) * 1000;
}

export function getResendCooldownMs(): number {
  return GlobalConst.USER_PASS_RESEND_TIME_MINUTE * 60_000;
}

export function getResendCooldownSeconds(createdAt: Date | string | number): number {
  const elapsed = Date.now() - new Date(createdAt).getTime();
  const remaining = getResendCooldownMs() - elapsed;
  if (remaining <= 0) return 0;
  return Math.ceil(remaining / 1000);
}

export function isOtpExpired(
  createdAt: Date | string | number,
  settings?: EmailVerificationSettings | null
): boolean {
  return Date.now() - new Date(createdAt).getTime() > getOtpExpiryMs(settings);
}

export function normalizeOtpCode(raw: unknown): number | null {
  if (Array.isArray(raw)) {
    const joined = raw.map((v) => String(v ?? "")).join("").replace(/\D/g, "");
    return joined.length === 6 ? Number(joined) : null;
  }
  const clean = String(raw ?? "").replace(/\D/g, "");
  return clean.length === 6 ? Number(clean) : null;
}

export async function issueUserEmailVerification(
  user: IUser,
  settings: EmailVerificationSettings,
  options?: { reuseIfActive?: boolean }
): Promise<{
  record: IUserAuthorization;
  emailSent: boolean;
  mailError?: string;
  reused: boolean;
}> {
  if (options?.reuseIfActive) {
    const existing = await UserAuthorization.findOne({ user_id: user._id }).sort({
      createdAt: -1,
    });
    if (existing && !isOtpExpired(existing.createdAt, settings)) {
      return { record: existing, emailSent: true, reused: true };
    }
  }

  const code = generateOtpCode(6);
  const token = generateRandomToken(80);
  await UserAuthorization.deleteMany({ user_id: user._id });
  const record = await UserAuthorization.create({
    user_id: user._id,
    code,
    token,
  });

  const siteName = settings.site_name || "MedicsOnline";
  const recipientName =
    `${user.firstname || ""} ${user.lastname || ""}`.trim() || user.username || "Patient";
  const mailRes = await sendEmail({
    to: user.email,
    subject: `Account Authorization - ${siteName}`,
    html: renderOtpEmailHtml({
      siteName,
      recipientName,
      title:
        "Need to verify your account before accessing your dashboard. Use the 6-digit verification code below:",
      code,
    }),
  });

  return {
    record,
    emailSent: mailRes.sent,
    mailError: mailRes.error,
    reused: false,
  };
}

export async function issueHospitalEmailVerification(
  hospital: IHospital,
  settings: EmailVerificationSettings,
  options?: { reuseIfActive?: boolean }
): Promise<{
  record: IHospitalAuthorization;
  emailSent: boolean;
  mailError?: string;
  reused: boolean;
}> {
  if (options?.reuseIfActive) {
    const existing = await HospitalAuthorization.findOne({
      hospital_id: hospital._id,
    }).sort({ createdAt: -1 });
    if (existing && !isOtpExpired(existing.createdAt, settings)) {
      return { record: existing, emailSent: true, reused: true };
    }
  }

  const code = generateOtpCode(6);
  const token = generateRandomToken(80);
  await HospitalAuthorization.deleteMany({ hospital_id: hospital._id });
  const record = await HospitalAuthorization.create({
    hospital_id: hospital._id,
    code,
    token,
  });

  const siteName = settings.hospital_site_name || settings.site_name || "MedicsOnline";
  const mailRes = await sendEmail({
    to: hospital.email,
    subject: `Account Authorization - ${siteName}`,
    html: renderOtpEmailHtml({
      siteName,
      recipientName: hospital.hospital_name || hospital.username || "Hospital",
      title:
        "Need to verify your hospital account before accessing your dashboard. Use this 6-digit verification code:",
      code,
    }),
  });

  return {
    record,
    emailSent: mailRes.sent,
    mailError: mailRes.error,
    reused: false,
  };
}

export async function resendUserEmailVerification(
  user: IUser,
  token: string,
  settings: EmailVerificationSettings
): Promise<
  | { ok: true; token: string; waitTime: number }
  | { ok: false; status: number; error: string; waitTime?: number; token?: string }
> {
  const trimmedToken = token.trim();
  const existing = trimmedToken
    ? await UserAuthorization.findOne({ token: trimmedToken, user_id: user._id })
    : await UserAuthorization.findOne({ user_id: user._id }).sort({ createdAt: -1 });

  if (existing) {
    const waitSec = getResendCooldownSeconds(existing.createdAt);
    if (waitSec > 0) {
      return {
        ok: false,
        status: 429,
        waitTime: waitSec,
        token: existing.token,
        error: `You can resend verification code after ${waitSec} seconds.`,
      };
    }
  }

  const newCode = generateOtpCode(6);
  const activeToken = existing?.token || trimmedToken || generateRandomToken(80);
  const siteName = settings.site_name || "MedicsOnline";
  const recipientName =
    `${user.firstname || ""} ${user.lastname || ""}`.trim() || user.username || "Patient";

  const mailRes = await sendEmail({
    to: user.email,
    subject: `Account Authorization - ${siteName}`,
    html: renderOtpEmailHtml({
      siteName,
      recipientName,
      title: "Your resent 6-digit email verification code:",
      code: newCode,
    }),
  });

  if (!mailRes.sent) {
    return {
      ok: false,
      status: 502,
      error: "Failed to send verification email. Please try again in a moment.",
    };
  }

  const now = new Date();
  if (existing) {
    // Use native collection update so Mongoose's immutable `createdAt` timestamp is actually refreshed
    await UserAuthorization.collection.updateOne(
      { _id: existing._id },
      { $set: { code: newCode, createdAt: now, updatedAt: now } }
    );
  } else {
    await UserAuthorization.deleteMany({ user_id: user._id });
    await UserAuthorization.create({
      user_id: user._id,
      code: newCode,
      token: activeToken,
    });
  }

  return {
    ok: true,
    token: activeToken,
    waitTime: GlobalConst.USER_PASS_RESEND_TIME_MINUTE * 60,
  };
}

export async function resendHospitalEmailVerification(
  hospital: IHospital,
  token: string,
  settings: EmailVerificationSettings
): Promise<
  | { ok: true; token: string; waitTime: number }
  | { ok: false; status: number; error: string; waitTime?: number; token?: string }
> {
  const trimmedToken = token.trim();
  const existing = trimmedToken
    ? await HospitalAuthorization.findOne({
        token: trimmedToken,
        hospital_id: hospital._id,
      })
    : await HospitalAuthorization.findOne({ hospital_id: hospital._id }).sort({
        createdAt: -1,
      });

  if (existing) {
    const waitSec = getResendCooldownSeconds(existing.createdAt);
    if (waitSec > 0) {
      return {
        ok: false,
        status: 429,
        waitTime: waitSec,
        token: existing.token,
        error: `You can resend verification code after ${waitSec} seconds.`,
      };
    }
  }

  const newCode = generateOtpCode(6);
  const activeToken = existing?.token || trimmedToken || generateRandomToken(80);
  const siteName = settings.hospital_site_name || settings.site_name || "MedicsOnline";

  const mailRes = await sendEmail({
    to: hospital.email,
    subject: `Account Authorization - ${siteName}`,
    html: renderOtpEmailHtml({
      siteName,
      recipientName: hospital.hospital_name || hospital.username || "Hospital",
      title: "Your resent 6-digit hospital email verification code:",
      code: newCode,
    }),
  });

  if (!mailRes.sent) {
    return {
      ok: false,
      status: 502,
      error: "Failed to send verification email. Please try again in a moment.",
    };
  }

  const now = new Date();
  if (existing) {
    await HospitalAuthorization.collection.updateOne(
      { _id: existing._id },
      { $set: { code: newCode, createdAt: now, updatedAt: now } }
    );
  } else {
    await HospitalAuthorization.deleteMany({ hospital_id: hospital._id });
    await HospitalAuthorization.create({
      hospital_id: hospital._id,
      code: newCode,
      token: activeToken,
    });
  }

  return {
    ok: true,
    token: activeToken,
    waitTime: GlobalConst.USER_PASS_RESEND_TIME_MINUTE * 60,
  };
}

export async function verifyUserEmailOtp(params: {
  user: IUser;
  codeRaw: unknown;
  token?: string;
  settings: EmailVerificationSettings;
  req?: { headers?: Headers; nextUrl?: { origin?: string } };
}): Promise<
  | { ok: true }
  | { ok: false; status: number; error: string; expired?: boolean }
> {
  const code = normalizeOtpCode(params.codeRaw);
  if (code === null) {
    return {
      ok: false,
      status: 422,
      error: "Please enter a valid 6-digit verification code.",
    };
  }

  const trimmedToken = (params.token || "").trim();
  const rec = trimmedToken
    ? await UserAuthorization.findOne({ token: trimmedToken, user_id: params.user._id })
    : await UserAuthorization.findOne({ user_id: params.user._id }).sort({ createdAt: -1 });

  if (!rec) {
    return {
      ok: false,
      status: 400,
      error: "Invalid authorization token. Please click Resend Code.",
    };
  }

  if (isOtpExpired(rec.createdAt, params.settings)) {
    await UserAuthorization.deleteOne({ _id: rec._id });
    return {
      ok: false,
      status: 440,
      expired: true,
      error: "Verification code expired. Please click Resend Code to get a new code.",
    };
  }

  if (Number(rec.code) !== code) {
    return {
      ok: false,
      status: 400,
      error: "Invalid OTP. Please try again.",
    };
  }

  params.user.email_verified = true;
  params.user.email_verified_at = new Date();
  await params.user.save();
  await UserAuthorization.deleteMany({ user_id: params.user._id });

  if (params.settings.email_notification !== false) {
    const siteName = params.settings.site_name || "MedicsOnline";
    await sendEmail({
      to: params.user.email,
      subject: `Welcome to ${siteName} — Account Verified`,
      html: renderWelcomeEmailHtml({
        siteName,
        recipientName: params.user.firstname || params.user.username || "Patient",
        accountType: "Patient",
        portalUrl: `${getAppBaseUrl(params.req)}/user/dashboard`,
        verified: true,
      }),
    }).catch(() => {});
  }

  return { ok: true };
}

export async function verifyHospitalEmailOtp(params: {
  hospital: IHospital;
  codeRaw: unknown;
  token?: string;
  settings: EmailVerificationSettings;
  req?: { headers?: Headers; nextUrl?: { origin?: string } };
}): Promise<
  | { ok: true }
  | { ok: false; status: number; error: string; expired?: boolean }
> {
  const code = normalizeOtpCode(params.codeRaw);
  if (code === null) {
    return {
      ok: false,
      status: 422,
      error: "Please enter a valid 6-digit verification code.",
    };
  }

  const trimmedToken = (params.token || "").trim();
  const rec = trimmedToken
    ? await HospitalAuthorization.findOne({
        token: trimmedToken,
        hospital_id: params.hospital._id,
      })
    : await HospitalAuthorization.findOne({ hospital_id: params.hospital._id }).sort({
        createdAt: -1,
      });

  if (!rec) {
    return {
      ok: false,
      status: 400,
      error: "Invalid authorization token. Please click Resend Code.",
    };
  }

  if (isOtpExpired(rec.createdAt, params.settings)) {
    await HospitalAuthorization.deleteOne({ _id: rec._id });
    return {
      ok: false,
      status: 440,
      expired: true,
      error: "Verification code expired. Please click Resend Code to get a new code.",
    };
  }

  if (Number(rec.code) !== code) {
    return {
      ok: false,
      status: 400,
      error: "Invalid OTP. Please try again.",
    };
  }

  params.hospital.email_verified = true;
  params.hospital.email_verified_at = new Date();
  await params.hospital.save();
  await HospitalAuthorization.deleteMany({ hospital_id: params.hospital._id });

  if (params.settings.hospital_email_notification !== false) {
    const siteName =
      params.settings.hospital_site_name || params.settings.site_name || "MedicsOnline";
    await sendEmail({
      to: params.hospital.email,
      subject: `Welcome to ${siteName} — Account Verified`,
      html: renderWelcomeEmailHtml({
        siteName,
        recipientName: params.hospital.hospital_name || params.hospital.username || "Hospital",
        accountType: "Hospital",
        portalUrl: `${getAppBaseUrl(params.req)}/hospitals/dashboard`,
        verified: true,
      }),
    }).catch(() => {});
  }

  return { ok: true };
}

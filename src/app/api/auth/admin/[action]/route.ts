import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db/mongoose";
import {
  Admin,
  AdminNotification,
  AdminPasswordReset,
  Hospital,
  User,
} from "@/lib/models";
import {
  apiError,
  apiSuccess,
  checkDemoAppMode,
  generateRandomToken,
  generateTwoFactorQrSvg,
  generateTwoFactorSecret,
  getAuthenticatedAdmin,
  hashPassword,
  recordLoginLog,
  verifyPassword,
  verifyTwoFactorCode,
} from "@/lib/auth/helpers";
import { clearSessionCookie, setSessionCookie } from "@/lib/auth/session";
import { getAppBaseUrl } from "@/lib/auth/email-verification";
import { NotificationConst } from "@/lib/constants";
import { broadcastAdminNotification } from "@/lib/realtime/pusher";
import { renderBrandedEmailHtml, sendEmail } from "@/lib/mail/mailer";
import { getPublicAssetUrl } from "@/lib/storage/r2";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  if (action === "me") {
    const admin = await getAuthenticatedAdmin(req, { allowUnverified2FA: true });
    if (!admin) return apiError("Unauthenticated", null, 401);
    const plain = admin.toObject();
    return apiSuccess("Authenticated", {
      admin: {
        ...plain,
        image_url: getPublicAssetUrl(admin.image, "admin-profile"),
      },
    });
  }
  if (action === "2fa-info") {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) return apiError("Unauthenticated", null, 401);
    if (!admin.two_factor_secret) {
      admin.two_factor_secret = generateTwoFactorSecret();
      await admin.save();
    }
    const qr = await generateTwoFactorQrSvg({
      email: admin.email,
      secret: admin.two_factor_secret,
      issuer: "MedicsOnline Admin",
    });
    return apiSuccess("2FA info loaded", {
      secret: admin.two_factor_secret,
      status: admin.two_factor_status,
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
    return await handleAdminAuthPost(req, context);
  } catch (err: unknown) {
    console.error("[auth-admin-post-error]", err);
    return apiError("Something went wrong. Please try again.", null, 500);
  }
}

async function handleAdminAuthPost(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  await connectDB();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  if (action === "login") {
    const credentials = String(body.email || body.credentials || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!credentials || !password) {
      return apiError("Email and password are required.", null, 422);
    }
    const admin = await Admin.findOne({
      $or: [{ email: credentials }, { username: credentials }],
    }).select("+password");
    if (!admin) return apiError("Invalid admin credentials.", null, 401);
    if (!admin.status) return apiError("Admin account is disabled.", null, 403);
    const valid = await verifyPassword(password, admin.password);
    if (!valid) return apiError("Invalid admin credentials.", null, 401);

    admin.two_factor_verified = false;
    admin.last_logged_in = new Date();
    admin.login_status = true;
    await admin.save();
    await recordLoginLog("admin", admin._id.toString(), req);

    const notifMsg = {
      title: `${admin.firstname} ${admin.lastname} logged in`,
      time: new Date().toLocaleTimeString(),
      image: getPublicAssetUrl(admin.image, "admin-profile"),
    };
    await AdminNotification.create({
      admin_id: admin._id,
      type: NotificationConst.SIDE_NAV,
      message: notifMsg,
    }).catch(() => {});
    await broadcastAdminNotification({ message: notifMsg }).catch(() => {});

    await setSessionCookie("admin", {
      id: admin._id.toString(),
      guard: "admin",
      email: admin.email,
      username: admin.username,
      twoFactorPassed: !admin.two_factor_status,
    });

    if (admin.two_factor_status) {
      return apiSuccess("2FA verification required.", {
        redirect: "/admin/authorize/google-2fa",
      });
    }

    return apiSuccess("Admin login successful!", {
      redirect: "/admin/dashboard",
    });
  }

  if (action === "logout") {
    const admin = await getAuthenticatedAdmin(req);
    if (admin) {
      admin.last_logged_out = new Date();
      admin.login_status = false;
      await admin.save();
    }
    await clearSessionCookie("admin");
    return apiSuccess("Logged out.", { redirect: "/admin/login" });
  }

  if (action === "forgot-send") {
    const email = String(body.email || "").trim().toLowerCase();
    const admin = await Admin.findOne({ email });
    if (!admin) return apiError("Admin account not found.", null, 404);
    const token = generateRandomToken(64);
    await AdminPasswordReset.deleteMany({ email });
    await AdminPasswordReset.create({ email, token });
    const resetLink = `${getAppBaseUrl(req)}/admin/password/reset/${token}`;
    await sendEmail({
      to: email,
      subject: "Admin Password Reset Request",
      html: renderBrandedEmailHtml({
        siteName: "MedicsOnline Admin",
        greeting: `Hello <strong>${admin.firstname}</strong>!`,
        title: "Reset Password Notification",
        bodyHtml: `<p>You are receiving this email because we received a password reset request for your admin account.</p><p>If you did not request a password reset, no further action is required.</p>`,
        ctaLabel: "Reset Password",
        ctaUrl: resetLink,
      }),
    });
    return apiSuccess("Password reset link sent to your email.", { token });
  }

  if (action === "forgot-reset") {
    const token = String(body.token || "");
    const password = String(body.password || "");
    const passwordConfirmation = String(body.password_confirmation || "");
    if (!password || password.length < 6 || password !== passwordConfirmation) {
      return apiError("Passwords must match and be at least 6 characters.", null, 422);
    }
    const rec = await AdminPasswordReset.findOne({ token });
    if (!rec) return apiError("Invalid or expired reset token.", null, 400);
    await Admin.findOneAndUpdate(
      { email: rec.email },
      { password: await hashPassword(password), two_factor_status: false }
    );
    await AdminPasswordReset.deleteMany({ email: rec.email });
    return apiSuccess("Admin password reset successfully!", {
      redirect: "/admin/login",
    });
  }

  if (action === "2fa-verify") {
    const admin = await getAuthenticatedAdmin(req, { allowUnverified2FA: true });
    if (!admin) return apiError("Unauthenticated", null, 401);
    const code = String(body.code || "").trim();
    if (!admin.two_factor_secret || !verifyTwoFactorCode(admin.two_factor_secret, code)) {
      return apiError("Invalid 2FA code.", null, 400);
    }
    admin.two_factor_verified = true;
    await admin.save();
    await setSessionCookie("admin", {
      id: admin._id.toString(),
      guard: "admin",
      email: admin.email,
      username: admin.username,
      twoFactorPassed: true,
    });
    return apiSuccess("2FA verified!", { redirect: "/admin/dashboard" });
  }

  if (action === "2fa-toggle") {
    const demoErr = checkDemoAppMode();
    if (demoErr) return demoErr;
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) return apiError("Unauthenticated", null, 401);
    if (!admin.two_factor_secret) {
      admin.two_factor_secret = generateTwoFactorSecret();
    }
    admin.two_factor_status = !admin.two_factor_status;
    admin.two_factor_verified = true;
    await admin.save();
    return apiSuccess(
      admin.two_factor_status ? "Google 2FA enabled." : "Google 2FA disabled.",
      { two_factor_status: admin.two_factor_status }
    );
  }

  if (action === "impersonate") {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) return apiError("Unauthenticated", null, 401);
    const targetType = String(body.type || "user");
    const username = String(body.username || "");
    if (targetType === "hospital") {
      const h = await Hospital.findOne({ username, deleted_at: null });
      if (!h) return apiError("Hospital not found.", null, 404);
      if (!h.status) {
        return apiError("Cannot log in as a banned hospital. Activate the hospital first.", null, 400);
      }
      await setSessionCookie("hospital", {
        id: h._id.toString(),
        guard: "hospital",
        email: h.email,
        username: h.username,
        twoFactorPassed: true,
      });
      return apiSuccess("Logged in as hospital.", { redirect: "/hospitals/dashboard" });
    } else {
      const u = await User.findOne({ username, deleted_at: null });
      if (!u) return apiError("User not found.", null, 404);
      if (!u.status) {
        return apiError("Cannot log in as a banned user. Activate the user first.", null, 400);
      }
      await setSessionCookie("user", {
        id: u._id.toString(),
        guard: "user",
        email: u.email,
        username: u.username,
        twoFactorPassed: true,
      });
      return apiSuccess("Logged in as user.", { redirect: "/user/dashboard" });
    }
  }

  return apiError("Unsupported admin auth action.", null, 404);
}

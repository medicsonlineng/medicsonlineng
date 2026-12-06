import { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { v4 as uuidv4 } from "uuid";
import slugify from "slugify";
import fs from "node:fs";
import path from "node:path";
import { connectDB, withTransaction } from "@/lib/db/mongoose";
import {
  AppOnboardScreen,
  AppSettings,
  Branch,
  Currency,
  Department,
  Doctor,
  DoctorBooking,
  DoctorSchedule,
  HealthPackage,
  Hospital,
  HospitalAuthorization,
  HospitalOfflineWallet,
  HospitalPasswordReset,
  HospitalWallet,
  Investigation,
  InvestigationCategory,
  Language,
  PaymentGateway,
  PaymentGatewayCurrency,
  ServiceBooking,
  SetupKyc,
  SystemMaintenance,
  Transaction,
  Translation,
  User,
  UserAuthorization,
  UserNotification,
  UserPasswordReset,
  BookingTempData,
} from "@/lib/models";
import {
  apiError,
  apiSuccess,
  generateOtpCode,
  generateRandomToken,
  generateTrxId,
  generateTwoFactorQrSvg,
  generateTwoFactorSecret,
  generateUniqueUsername,
  getAuthenticatedHospital,
  getAuthenticatedUser,
  hashPassword,
  recordLoginLog,
  requireHospitalKyc,
  validatePasswordStrength,
  verifyPassword,
  verifyTwoFactorCode,
} from "@/lib/auth/helpers";
import { createApiBearerToken } from "@/lib/auth/session";
import {
  getAppBaseUrl,
  issueHospitalEmailVerification,
  issueUserEmailVerification,
  resendHospitalEmailVerification,
  resendUserEmailVerification,
  verifyHospitalEmailOtp,
  verifyUserEmailOtp,
} from "@/lib/auth/email-verification";
import { GlobalConst, PaymentGatewayConst } from "@/lib/constants";
import {
  calculateBookingCharges,
  calculateDoctorBookingCharges,
  calculateMoneyOutCharges,
  finalizeOnlineDoctorBooking,
  getTransactionDoctorSetting,
  getTransactionSettingBySlug,
  initiateOnlineBookingPayment,
} from "@/lib/payments";
import { formatHospitalLocation, getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { renderOtpEmailHtml, renderWelcomeEmailHtml, sendEmail } from "@/lib/mail/mailer";
import { processDynamicFormSubmission } from "@/lib/validators/dynamic-fields";
import { uploadFileToStorage } from "@/lib/storage/r2";

async function getHospitalDefaultWalletV1(hospitalId: unknown) {
  const defCur = await getDefaultCurrency();
  if (defCur?._id) {
    let w = await HospitalWallet.findOne({ hospital_id: hospitalId, currency_id: defCur._id })
      .populate("currency_id")
      .lean();
    if (!w) {
      await HospitalWallet.create({
        hospital_id: hospitalId,
        currency_id: defCur._id,
        balance: 0,
        status: true,
      }).catch(() => {});
      w = await HospitalWallet.findOne({ hospital_id: hospitalId, currency_id: defCur._id })
        .populate("currency_id")
        .lean();
    }
    if (w) return { wallet: w, defCur };
  }
  const fallback = await HospitalWallet.findOne({ hospital_id: hospitalId }).populate("currency_id").lean();
  return { wallet: fallback, defCur };
}

async function handleV1(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  await connectDB();

  // Check System Maintenance for Mobile API
  const maint = await SystemMaintenance.findOne({
    slug: GlobalConst.SYSTEM_MAINTENANCE,
  }).lean();
  if (maint?.status) {
    return apiError(
      maint.title || "System under maintenance.",
      {
        status: true,
        title: maint.title,
        details: maint.details,
        image: "/error-images/maintenance-mode.webp",
      },
      503
    );
  }

  const { slug } = await context.params;
  const route = slug.join("/");
  const method = req.method.toUpperCase();
  const ct = req.headers.get("content-type") || "";
  const body: Record<string, unknown> =
    method === "POST" && ct.includes("application/json")
      ? ((await req.json().catch(() => ({}))) as Record<string, unknown>)
      : {};

  const settings = await getBasicSettings();

  // =========================================================================
  // 1. GLOBAL & PUBLIC SETTINGS / FRONTEND DISCOVERY (/api/v1/settings/*, /api/v1/frontend/*)
  // =========================================================================
  if (route === "settings/basic-settings" && method === "GET") {
    const currencies = await Currency.find({ status: true }).lean();
    return apiSuccess("Basic settings fetched.", { basic_settings: settings, currencies });
  }
  if (route === "settings/splash-screen" && method === "GET") {
    const app = await AppSettings.findOne().lean();
    return apiSuccess("Splash screen fetched.", { splash_screen: app });
  }
  if (route === "settings/onboard-screens" && method === "GET") {
    const type = req.nextUrl.searchParams.get("type");
    const filter: Record<string, unknown> = { status: true };
    if (type) filter.type = type.toUpperCase();
    const screens = await AppOnboardScreen.find(filter).lean();
    return apiSuccess("Onboard screens fetched.", { onboard_screens: screens });
  }
  if (route === "settings/languages" && method === "GET") {
    const [languages, translations] = await Promise.all([
      Language.find().lean(),
      Translation.find().lean(),
    ]);
    const data = languages.map((l) => {
      const t = translations.find((tr) => tr.code === l.code)?.messages || {};
      return { name: l.name, code: l.code, status: l.status, dir: l.dir, translate_key_values: t };
    });
    return apiSuccess("Languages fetched.", { languages: data });
  }
  if (route === "settings/country-list" && method === "GET") {
    const fp = path.join(process.cwd(), "data", "world", "countries.json");
    const countries = fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, "utf8")) : [];
    return apiSuccess("Countries fetched.", { countries });
  }
  if (route === "settings/search/by/data" && method === "GET") {
    const [hospitals, branches, departments] = await Promise.all([
      Hospital.find({ status: true, deleted_at: null }).select("hospital_name username address").lean(),
      Branch.find({ status: true }).populate("department_ids", "name").lean(),
      Department.find({ status: true }).lean(),
    ]);
    const locByHospital = new Map<string, string>();
    const enrichedHospitals = hospitals.map((h) => {
      const loc = formatHospitalLocation(
        h.address as { address?: string; city?: string; state?: string; country?: string } | null
      );
      locByHospital.set(h._id.toString(), loc);
      return { ...h, location: loc };
    });
    const enrichedBranches = branches.map((b) => ({
      ...b,
      hospital_location: locByHospital.get(b.hospital_id?.toString() || "") || "",
    }));
    return apiSuccess("Filter metadata fetched.", {
      hospitals: enrichedHospitals,
      branches: enrichedBranches,
      departments,
    });
  }
  if (route === "settings/search/doctor" && method === "POST") {
    const filter: Record<string, unknown> = { status: 1 };
    if (body.hospital) filter.hospital_id = body.hospital;
    if (body.branch) filter.branch_id = body.branch;
    if (body.department) filter.department_id = body.department;
    if (body.name) filter.name = { $regex: String(body.name), $options: "i" };
    const doctors = await Doctor.find(filter)
      .populate("hospital_id", "hospital_name")
      .populate("branch_id", "name")
      .populate("department_id", "name")
      .lean();
    return apiSuccess("Doctors fetched.", { doctors });
  }
  if (route === "frontend/doctor/list" && method === "GET") {
    const doctors = await Doctor.find({ status: 1 })
      .populate("hospital_id", "hospital_name")
      .populate("branch_id", "name")
      .populate("department_id", "name")
      .lean();
    return apiSuccess("Doctor list fetched.", { doctors });
  }
  if (route === "frontend/schedule/list" && method === "POST") {
    const dr = await Doctor.findOne({ slug: String(body.slug || "") });
    if (!dr) return apiError("Doctor not found.", null, 404);
    const schedules = await DoctorSchedule.find({ doctor_id: dr._id, status: true }).lean();
    return apiSuccess("Schedules fetched.", { doctor: dr, schedules });
  }
  if (route === "frontend/schedule/check" && method === "POST") {
    const schedule = await DoctorSchedule.findOne({
      _id: String(body.schedule_id || ""),
      doctor_id: String(body.doctor_id || ""),
    });
    if (!schedule) return apiError("Schedule not found.", null, 404);
    const booked = await DoctorBooking.countDocuments({
      doctor_id: schedule.doctor_id,
      schedule_id: schedule._id,
      date: String(body.date || ""),
      status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
    });
    return apiSuccess("Schedule availability checked.", {
      schedule_id: schedule._id,
      from_time: schedule.from_time,
      to_time: schedule.to_time,
      max_client: schedule.max_client,
      available_slot: Math.max(schedule.max_client - booked, 0),
    });
  }
  if (route === "frontend/investigation/list" && method === "GET") {
    const [investigations, branches] = await Promise.all([
      Investigation.find({ status: true })
        .populate("hospital_id", "hospital_name address")
        .populate("category_ids", "name numeric_id")
        .lean(),
      Branch.find({ status: true }).select("hospital_id name").lean(),
    ]);
    const branchesByHospital = new Map<string, string[]>();
    for (const br of branches) {
      const hid = br.hospital_id?.toString() || "";
      if (!hid) continue;
      const arr = branchesByHospital.get(hid) || [];
      arr.push(br.name);
      branchesByHospital.set(hid, arr);
    }
    const enriched = investigations.map((inv) => {
      const hosp = inv.hospital_id as {
        _id?: { toString: () => string };
        hospital_name?: string;
        address?: { address?: string; city?: string; state?: string; country?: string };
      } | null;
      const hid = hosp?._id?.toString() || "";
      return {
        ...inv,
        hospital_location: formatHospitalLocation(hosp?.address),
        branch_names: hid ? branchesByHospital.get(hid) || [] : [],
      };
    });
    return apiSuccess("Investigations fetched.", { investigations: enriched });
  }

  // =========================================================================
  // 2. USER AUTH API (/api/v1/register, login, password/forgot/*, authorize/*)
  // =========================================================================
  if (route === "login" && method === "POST") {
    const creds = String(body.credentials || body.email || "").trim().toLowerCase();
    const user = await User.findOne({
      $or: [{ email: creds }, { username: creds }],
      deleted_at: null,
    }).select("+password");
    if (!user || !(await verifyPassword(String(body.password || ""), user.password))) {
      return apiError("Invalid credentials.", null, 401);
    }
    if (!user.status) return apiError("Account banned.", null, 403);
    user.two_factor_verified = false;
    await user.save();
    let verifyToken = "";
    if (!user.email_verified) {
      const issued = await issueUserEmailVerification(user, settings);
      verifyToken = issued.record.token;
    }
    await recordLoginLog("user", user._id.toString(), req);
    const token = await createApiBearerToken({
      id: user._id.toString(),
      guard: "user",
      email: user.email,
      username: user.username,
    });
    return apiSuccess("Login successful.", {
      token,
      user,
      user_info: user,
      authorization: {
        status: !user.email_verified,
        token: verifyToken,
      },
      authorization_token: verifyToken || undefined,
    });
  }

  if (route === "register" && method === "POST") {
    if (!settings.user_registration) return apiError("Registration is disabled.", null, 403);
    const email = String(body.email || "").trim().toLowerCase();
    const firstname = String(body.firstname || "").trim();
    const lastname = String(body.lastname || "").trim();
    const password = String(body.password || "");
    const agree = Boolean(body.agree || body.policy);
    if (settings.agree_policy && !agree) {
      return apiError("You must agree to the Terms & Privacy Policy.", null, 422);
    }
    const pwErr = validatePasswordStrength(password, Boolean(settings.secure_password));
    if (pwErr) return apiError(pwErr, null, 422);
    if (!email || !firstname) {
      return apiError("Invalid registration data.", null, 422);
    }
    if (await User.exists({ email })) return apiError("Email already taken.", null, 422);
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
    });
    const appUrl = getAppBaseUrl(req);
    let verifyToken = "";
    if (!user.email_verified) {
      const issued = await issueUserEmailVerification(user, settings);
      verifyToken = issued.record.token;
    } else if (settings.email_notification !== false) {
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
    const token = await createApiBearerToken({
      id: user._id.toString(),
      guard: "user",
      email: user.email,
      username: user.username,
    });
    return apiSuccess("User successfully registered", {
      token,
      user,
      user_info: user,
      authorization: {
        status: !user.email_verified,
        token: verifyToken,
      },
      authorization_token: verifyToken || undefined,
    });
  }

  if (route === "password/forgot/find/user" && method === "POST") {
    const creds = String(body.credentials || body.email || "").trim().toLowerCase();
    const user = await User.findOne({ $or: [{ email: creds }, { username: creds }] });
    if (!user) return apiError("User not found.", null, 404);
    const code = generateOtpCode(6);
    const token = generateRandomToken(60);
    await UserPasswordReset.deleteMany({ user_id: user._id });
    await UserPasswordReset.create({ user_id: user._id, email: user.email, code, token });
    await sendEmail({
      to: user.email,
      subject: "Password Reset OTP",
      html: renderOtpEmailHtml({
        siteName: settings.site_name,
        recipientName: user.firstname,
        title: "Your password reset code:",
        code,
      }),
    });
    return apiSuccess("OTP sent.", { token });
  }

  if (route === "password/forgot/verify/code" && method === "POST") {
    const rec = await UserPasswordReset.findOne({ token: String(body.token || "") });
    if (!rec || rec.code !== Number(body.code)) return apiError("Invalid OTP code.", null, 400);
    return apiSuccess("OTP verified.", { token: rec.token });
  }

  if (route === "password/forgot/reset" && method === "POST") {
    const rec = await UserPasswordReset.findOne({ token: String(body.token || "") });
    if (!rec) return apiError("Invalid token.", null, 400);
    await User.findByIdAndUpdate(rec.user_id, {
      password: await hashPassword(String(body.password || "")),
    });
    await UserPasswordReset.deleteMany({ user_id: rec.user_id });
    return apiSuccess("Password reset successfully.");
  }

  if (route === "password/forgot/resend/code" && (method === "GET" || method === "POST")) {
    const token = String(body.token || req.nextUrl.searchParams.get("token") || "");
    const rec = await UserPasswordReset.findOne({ token });
    if (!rec) return apiError("Reset session not found.", null, 404);
    const code = generateOtpCode(6);
    const mailRes = await sendEmail({
      to: rec.email || "",
      subject: "Password Reset OTP",
      html: renderOtpEmailHtml({
        siteName: settings.site_name,
        recipientName: rec.email || "Member",
        title: "Your resent password reset code:",
        code,
      }),
    });
    if (!mailRes.sent) return apiError("Failed to resend OTP email.", null, 502);
    const now = new Date();
    await UserPasswordReset.collection.updateOne(
      { _id: rec._id },
      { $set: { code, createdAt: now, updatedAt: now } }
    );
    return apiSuccess("OTP resent.", { token: rec.token });
  }

  // =========================================================================
  // 3. HOSPITAL AUTH API (/api/v1/hospitals/login, register, forgot/password/*)
  // =========================================================================
  if (route === "hospitals/login" && method === "POST") {
    const creds = String(body.credentials || body.email || "").trim().toLowerCase();
    const hosp = await Hospital.findOne({
      $or: [{ email: creds }, { username: creds }],
      deleted_at: null,
    }).select("+password");
    if (!hosp || !(await verifyPassword(String(body.password || ""), hosp.password))) {
      return apiError("Invalid hospital credentials.", null, 401);
    }
    if (!hosp.status) return apiError("Hospital account suspended.", null, 403);
    hosp.two_factor_verified = false;
    await hosp.save();
    let verifyToken = "";
    if (!hosp.email_verified) {
      const issued = await issueHospitalEmailVerification(hosp, settings);
      verifyToken = issued.record.token;
    }
    await recordLoginLog("hospital", hosp._id.toString(), req);
    const token = await createApiBearerToken({
      id: hosp._id.toString(),
      guard: "hospital",
      email: hosp.email,
      username: hosp.username,
    });
    return apiSuccess(
      !hosp.email_verified
        ? "Please check email and verify your account"
        : "Hospital login successful.",
      {
        token,
        hospital: hosp,
        user: hosp,
        authorization: {
          status: !hosp.email_verified,
          token: verifyToken,
        },
        authorization_token: verifyToken || undefined,
      }
    );
  }

  if (route === "hospitals/register" && method === "POST") {
    if (!settings.hospital_registration) return apiError("Hospital registration disabled.", null, 403);
    const hospital_name = String(body.hospital_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const agree = Boolean(body.agree || body.policy);
    if (settings.hospital_agree_policy && !agree) {
      return apiError("You must agree to the Terms & Privacy Policy.", null, 422);
    }
    const pwErr = validatePasswordStrength(password, Boolean(settings.hospital_secure_password));
    if (pwErr) return apiError(pwErr, null, 422);
    if (!hospital_name || !email) {
      return apiError("Invalid hospital registration data.", null, 422);
    }
    if (await Hospital.exists({ email })) return apiError("Email already registered.", null, 422);
    const username = await generateUniqueUsername(hospital_name, "hospital");
    const country = String(body.country || "Nigeria").trim() || "Nigeria";
    const mobileCode = String(body.mobile_code || "+234").trim() || "+234";
    const hosp = await Hospital.create({
      hospital_name,
      username,
      email,
      password: await hashPassword(password),
      mobile_code: mobileCode,
      address: { country, state: "", city: "", zip: "", address: "" },
      status: true,
      email_verified: !settings.hospital_email_verification,
      kyc_verified: settings.hospital_kyc_verification ? GlobalConst.DEFAULT : GlobalConst.VERIFIED,
    });
    const currencies = await Currency.find({ status: true }).lean();
    for (const c of currencies) {
      await HospitalWallet.create({ hospital_id: hosp._id, currency_id: c._id, balance: 0, status: true });
    }
    await HospitalOfflineWallet.create({ hospital_id: hosp._id, balance: 0, status: true });
    const appUrl = getAppBaseUrl(req);
    let verifyToken = "";
    if (!hosp.email_verified) {
      const issued = await issueHospitalEmailVerification(hosp, settings);
      verifyToken = issued.record.token;
    } else if (settings.hospital_email_notification !== false) {
      await sendEmail({
        to: hosp.email,
        subject: `Welcome to ${settings.hospital_site_name}!`,
        html: renderWelcomeEmailHtml({
          siteName: settings.hospital_site_name,
          recipientName: hosp.hospital_name,
          accountType: "Hospital",
          portalUrl: `${appUrl}/hospitals/dashboard`,
          verified: false,
        }),
      }).catch(() => {});
    }
    const token = await createApiBearerToken({
      id: hosp._id.toString(),
      guard: "hospital",
      email: hosp.email,
      username: hosp.username,
    });
    return apiSuccess(
      !hosp.email_verified
        ? "Please check email and verify your account"
        : "Registration successful",
      {
        token,
        hospital: hosp,
        user: hosp,
        authorization: {
          status: !hosp.email_verified,
          token: verifyToken,
        },
        authorization_token: verifyToken || undefined,
      }
    );
  }

  if (route === "hospitals/forgot/password/send/otp" && method === "POST") {
    const creds = String(body.credentials || body.email || "").trim().toLowerCase();
    const hosp = await Hospital.findOne({ $or: [{ email: creds }, { username: creds }] });
    if (!hosp) return apiError("Hospital not found.", null, 404);
    const code = generateOtpCode(6);
    const token = generateRandomToken(60);
    await HospitalPasswordReset.deleteMany({ hospital_id: hosp._id });
    await HospitalPasswordReset.create({ hospital_id: hosp._id, email: hosp.email, code, token });
    await sendEmail({
      to: hosp.email,
      subject: "Hospital Password Reset OTP",
      html: renderOtpEmailHtml({
        siteName: settings.hospital_site_name,
        recipientName: hosp.hospital_name,
        title: "Your password reset code:",
        code,
      }),
    });
    return apiSuccess("OTP sent.", { token });
  }

  if (route === "hospitals/forgot/password/verify" && method === "POST") {
    const rec = await HospitalPasswordReset.findOne({ token: String(body.token || "") });
    if (!rec || rec.code !== Number(body.code)) return apiError("Invalid OTP code.", null, 400);
    return apiSuccess("OTP verified.", { token: rec.token });
  }

  if (route === "hospitals/forgot/password/reset" && method === "POST") {
    const rec = await HospitalPasswordReset.findOne({ token: String(body.token || "") });
    if (!rec) return apiError("Invalid reset token.", null, 400);
    await Hospital.findByIdAndUpdate(rec.hospital_id, {
      password: await hashPassword(String(body.password || "")),
    });
    await HospitalPasswordReset.deleteMany({ hospital_id: rec.hospital_id });
    return apiSuccess("Hospital password reset.");
  }

  if (route === "hospitals/forgot/password/resend/code" && method === "POST") {
    const rec = await HospitalPasswordReset.findOne({ token: String(body.token || "") });
    if (!rec) return apiError("Reset session not found.", null, 404);
    const code = generateOtpCode(6);
    const mailRes = await sendEmail({
      to: rec.email || "",
      subject: "Hospital Password Reset OTP",
      html: renderOtpEmailHtml({
        siteName: settings.hospital_site_name,
        recipientName: rec.email || "Hospital",
        title: "Your resent password reset code:",
        code,
      }),
    });
    if (!mailRes.sent) return apiError("Failed to resend OTP email.", null, 502);
    const now = new Date();
    await HospitalPasswordReset.collection.updateOne(
      { _id: rec._id },
      { $set: { code, createdAt: now, updatedAt: now } }
    );
    return apiSuccess("OTP resent.", { token: rec.token });
  }

  // =========================================================================
  // 4. AUTHENTICATED USER API (/api/v1/user/* & /api/v1/authorize/*)
  // =========================================================================
  if (route.startsWith("user/") || route.startsWith("authorize/")) {
    const user = await getAuthenticatedUser(req);
    if (!user) return apiError("Unauthenticated.", null, 401);

    if (route === "authorize/mail/verify/code" && method === "POST") {
      const result = await verifyUserEmailOtp({
        user,
        codeRaw: body.code ?? body.otp,
        token: body.token ? String(body.token) : undefined,
        settings,
        req,
      });
      if (!result.ok) {
        return apiError(result.error, null, result.status);
      }
      return apiSuccess("Account successfully verified");
    }
    if (route === "authorize/google/2fa/status" && method === "GET") {
      if (!user.two_factor_secret) {
        user.two_factor_secret = generateTwoFactorSecret();
        await user.save();
      }
      const qr = await generateTwoFactorQrSvg({ email: user.email, secret: user.two_factor_secret });
      return apiSuccess("2FA status fetched.", {
        secret: user.two_factor_secret,
        status: user.two_factor_status,
        qr_code: qr.qrDataUrl,
      });
    }
    if (route === "authorize/google/2fa/status/update" && method === "POST") {
      user.two_factor_status = Boolean(body.status);
      await user.save();
      return apiSuccess("2FA status updated.", { status: user.two_factor_status });
    }
    if (route === "authorize/google/2fa/verify" && method === "POST") {
      if (!user.two_factor_secret || !verifyTwoFactorCode(user.two_factor_secret, String(body.code || ""))) {
        return apiError("Invalid 2FA code.", null, 400);
      }
      user.two_factor_verified = true;
      await user.save();
      return apiSuccess("2FA verified.");
    }
    if (route === "authorize/mail/send/code" && (method === "GET" || method === "POST")) {
      const issued = await issueUserEmailVerification(user, settings);
      if (!issued.emailSent) {
        return apiError("Something went wrong! Failed to send verification email.", null, 502);
      }
      return apiSuccess("Verification code sent.", {
        token: issued.record.token,
      });
    }
    if (route === "authorize/mail/resend/code" && (method === "GET" || method === "POST")) {
      const reqToken = String(body.token || req.nextUrl.searchParams.get("token") || "");
      const result = await resendUserEmailVerification(user, reqToken, settings);
      if (!result.ok) {
        return apiError(
          result.error,
          {
            token: result.token || reqToken,
            wait_time: result.waitTime != null ? String(result.waitTime) : "",
          },
          result.status === 429 ? 400 : result.status
        );
      }
      return apiSuccess("Verification code resend successfully!", {
        token: result.token,
        wait_time: "",
      });
    }
    if (route === "authorize/kyc/input-fields" && method === "GET") {
      const kyc = await SetupKyc.findOne({ slug: "user" }).lean();
      return apiSuccess("KYC input fields fetched.", {
        kyc_verified: user.kyc_verified,
        input_fields: kyc?.fields || [],
      });
    }
    if (route === "authorize/kyc/submit" && method === "POST") {
      const kyc = await SetupKyc.findOne({ slug: "user" }).lean();
      const fd = await req.formData();
      const { data, errors } = await processDynamicFormSubmission({
        fields: kyc?.fields || [],
        formData: fd,
        fileCategory: "kyc-files",
        subFolder: user._id.toString(),
      });
      if (errors.length) return apiError(errors, null, 422);
      user.kyc_data = { data, reject_reason: null, submitted_at: new Date() };
      user.kyc_verified = GlobalConst.PENDING;
      await user.save();
      return apiSuccess("KYC submitted.");
    }
    if (route === "user/logout" && method === "POST") {
      return apiSuccess("Logged out successfully.");
    }
    if (route === "user/profile/info" && method === "GET") {
      return apiSuccess("Profile fetched.", { user });
    }
    if (route === "user/profile/info/update" && method === "POST") {
      if (ct.includes("multipart/form-data")) {
        const fd = await req.formData();
        user.firstname = String(fd.get("firstname") || user.firstname);
        user.lastname = String(fd.get("lastname") ?? user.lastname ?? "");
        user.mobile = String(fd.get("mobile") ?? user.mobile ?? "");
        user.mobile_code = String(fd.get("mobile_code") ?? user.mobile_code ?? "");
        user.full_mobile = `${user.mobile_code || ""}${user.mobile || ""}`;
        user.address = {
          country: String(fd.get("country") ?? user.address?.country ?? ""),
          state: String(fd.get("state") ?? user.address?.state ?? ""),
          city: String(fd.get("city") ?? user.address?.city ?? ""),
          zip: String(fd.get("zip_code") ?? fd.get("zip") ?? user.address?.zip ?? ""),
          address: String(fd.get("address") ?? user.address?.address ?? ""),
        };
        const file = fd.get("image");
        if (file instanceof File && file.size > 0) {
          const up = await uploadFileToStorage({
            buffer: Buffer.from(await file.arrayBuffer()),
            originalName: file.name,
            mimeType: file.type,
            category: "user-profile",
          });
          user.image = up.key;
        }
      } else {
        user.firstname = String(body.firstname ?? user.firstname);
        user.lastname = String(body.lastname ?? user.lastname ?? "");
        user.mobile = String(body.mobile ?? user.mobile ?? "");
        user.address = {
          country: String(body.country ?? user.address?.country ?? ""),
          state: String(body.state ?? user.address?.state ?? ""),
          city: String(body.city ?? user.address?.city ?? ""),
          zip: String(body.zip_code ?? body.zip ?? user.address?.zip ?? ""),
          address: String(body.address ?? user.address?.address ?? ""),
        };
      }
      await user.save();
      return apiSuccess("Profile successfully updated.", { user });
    }
    if (route === "user/profile/password/update" && method === "POST") {
      const fullUser = await User.findById(user._id).select("+password");
      if (!fullUser || !(await verifyPassword(String(body.current_password || ""), fullUser.password))) {
        return apiError("Current password does not match.", null, 400);
      }
      const nextPw = String(body.password || "");
      if (nextPw.length < 6) return apiError("Password must be at least 6 characters.", null, 422);
      fullUser.password = await hashPassword(nextPw);
      await fullUser.save();
      return apiSuccess("Password successfully updated.");
    }
    if (route === "user/profile/delete" && method === "POST") {
      user.status = false;
      user.deleted_at = new Date();
      await user.save();
      return apiSuccess("Account deleted successfully.");
    }
    if (route === "user/dashboard" && method === "GET") {
      const [bookings, services] = await Promise.all([
        DoctorBooking.find({ user_id: user._id }).sort({ createdAt: -1 }).lean(),
        ServiceBooking.countDocuments({ user_id: user._id }),
      ]);
      return apiSuccess("Dashboard fetched.", {
        total_bookings: bookings.length,
        total_service_bookings: services,
        recent_bookings: bookings.slice(0, 5),
      });
    }
    if (route === "user/home" && method === "GET") {
      const [doctors, packages, branches] = await Promise.all([
        Doctor.find({ status: 1 }).limit(10).lean(),
        HealthPackage.find({ status: true })
          .populate("hospital_id", "hospital_name address")
          .limit(10)
          .lean(),
        Branch.find({ status: true }).limit(20).lean(),
      ]);
      const branchesByHospital = new Map<string, string[]>();
      for (const br of branches) {
        const hid = br.hospital_id?.toString() || "";
        if (!hid) continue;
        const arr = branchesByHospital.get(hid) || [];
        arr.push(br.name);
        branchesByHospital.set(hid, arr);
      }
      const enrichedPackages = packages.map((p) => {
        const hosp = p.hospital_id as {
          _id?: { toString: () => string };
          hospital_name?: string;
          address?: { address?: string; city?: string; state?: string; country?: string };
        } | null;
        const hid = hosp?._id?.toString() || "";
        return {
          ...p,
          hospital_location: formatHospitalLocation(hosp?.address),
          branch_names: hid ? branchesByHospital.get(hid) || [] : [],
        };
      });
      return apiSuccess("Home feed loaded.", { doctors, packages: enrichedPackages, branches });
    }
    if (route === "user/notifications" && method === "GET") {
      const notifications = await UserNotification.find({ user_id: user._id })
        .sort({ createdAt: -1 })
        .lean();
      return apiSuccess("Notifications loaded.", { notifications });
    }
    if (route === "user/doctor/booking" && method === "GET") {
      const bookings = await DoctorBooking.find({ user_id: user._id })
        .populate("doctor_id", "name image specialty fees")
        .populate("schedule_id", "from_time to_time day")
        .sort({ createdAt: -1 })
        .lean();
      return apiSuccess("Doctor bookings fetched.", { bookings });
    }
    if (route === "user/service/booking" && method === "GET") {
      const bookings = await ServiceBooking.find({ user_id: user._id })
        .populate("hospital_id", "hospital_name")
        .sort({ createdAt: -1 })
        .lean();
      return apiSuccess("Service bookings fetched.", { bookings });
    }
    if (route === "user/doctor/booking/checkout" && method === "POST") {
      // Fixed legacy API bug: check < schedule.max_client instead of > 0!
      const doctor = await Doctor.findById(String(body.doctor_id || ""));
      const schedule = await DoctorSchedule.findById(String(body.schedule_id || ""));
      if (!doctor || !schedule) return apiError("Doctor or schedule not found.", null, 404);
      const count = await DoctorBooking.countDocuments({
        doctor_id: doctor._id,
        schedule_id: schedule._id,
        date: String(body.date || ""),
        status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
      });
      if (count >= schedule.max_client) return apiError("Booking limit is over!", null, 400);
      const setting = await getTransactionDoctorSetting();
      const charges = calculateDoctorBookingCharges(doctor.fees, setting);
      const tempUuid = uuidv4();
      const bookingSlug = slugify(String(body.name || user.firstname), { lower: true, strict: true });
      await BookingTempData.create({
        doctor_id: doctor._id,
        user_id: user._id,
        schedule_id: schedule._id,
        slug: bookingSlug,
        uuid: tempUuid,
        data: { ...body, price: charges.price, total_charge: charges.totalCharge, payable_price: charges.payablePrice, uuid: tempUuid },
      });
      return apiSuccess("Checkout created.", { uuid: tempUuid, slug: bookingSlug, charges });
    }
    if (route.startsWith("user/cash/payment/submit/") && method === "POST") {
      const idOrSlug = route.split("/").pop() || "";
      const temp = await BookingTempData.findOne({
        user_id: user._id,
        $or: [{ uuid: idOrSlug }, { slug: idOrSlug }],
      });
      if (!temp) return apiError("Checkout session expired.", null, 404);
      const d = temp.data as Record<string, unknown>;
      const dr = await Doctor.findById(temp.doctor_id);
      const schedule = await DoctorSchedule.findById(temp.schedule_id);
      if (!dr || !schedule) return apiError("Doctor or schedule not found.", null, 404);

      const created = await withTransaction(async (session) => {
        const booked = await DoctorBooking.countDocuments({
          doctor_id: dr._id,
          schedule_id: schedule._id,
          date: String(d.date || ""),
          status: { $ne: PaymentGatewayConst.STATUS_REJECTED },
        }).session(session || null);
        if (booked >= schedule.max_client) {
          throw new Error("Booking limit is over!");
        }
        const [docBooking] = await DoctorBooking.create(
          [
            {
              doctor_id: temp.doctor_id!,
              schedule_id: temp.schedule_id!,
              user_id: user._id,
              hospital_id: dr.hospital_id,
              booking_data: { data: d },
              trx_id: generateTrxId("PB", 8),
              date: String(d.date || ""),
              payment_method: GlobalConst.CASH_PAYMENT,
              slug: temp.slug,
              uuid: uuidv4(),
              price: Number(d.price || 0),
              total_charge: Number(d.total_charge || 0),
              payable_price: Number(d.payable_price || 0),
              type: GlobalConst.CASH_PAYMENT,
              remark: GlobalConst.CASH_PAYMENT,
              status: PaymentGatewayConst.STATUS_PENDING,
            },
          ],
          { session }
        );
        await BookingTempData.deleteOne({ _id: temp._id }).session(session || null);
        return docBooking;
      }).catch((err: unknown) => {
        throw err;
      });
      await UserNotification.create({
        user_id: user._id,
        message: {
          title: "Your Booking",
          doctor: dr.name,
          date: created.date,
          from_time: schedule.from_time,
          to_time: schedule.to_time,
          success: "Successfully Booked.",
        },
      }).catch(() => {});
      return apiSuccess("Cash booking confirmed!", { booking: created });
    }
    if (route.startsWith("user/automatic/submit/") && method === "POST") {
      const idOrSlug = route.split("/").pop() || "";
      const temp = await BookingTempData.findOne({
        user_id: user._id,
        $or: [{ uuid: idOrSlug }, { slug: idOrSlug }],
      });
      if (!temp) return apiError("Checkout session expired.", null, 404);
      const res = await initiateOnlineBookingPayment({
        bookingTempUuid: temp.uuid,
        gatewayCurrencyAlias: String(body.gateway_currency || ""),
        userId: user._id.toString(),
        userEmail: user.email,
        userName: `${user.firstname} ${user.lastname || ""}`.trim(),
        source: "APP",
        appOrigin: req.nextUrl.origin,
      });
      return apiSuccess("Online payment initialized.", res);
    }
    if (route === "user/home/service/list" && method === "GET") {
      const [homeCat, branches] = await Promise.all([
        InvestigationCategory.findOne({ numeric_id: GlobalConst.HOME_SERVICE_CATEGORY_ID }),
        Branch.find({ status: true }).select("hospital_id name").lean(),
      ]);
      const branchesByHospital = new Map<string, string[]>();
      for (const br of branches) {
        const hid = br.hospital_id?.toString() || "";
        if (!hid) continue;
        const arr = branchesByHospital.get(hid) || [];
        arr.push(br.name);
        branchesByHospital.set(hid, arr);
      }
      const list = homeCat
        ? await Investigation.find({ status: true, category_ids: homeCat._id })
          .populate("hospital_id", "hospital_name address")
          .lean()
        : [];
      const enriched = list.map((inv) => {
        const hosp = inv.hospital_id as {
          _id?: { toString: () => string };
          hospital_name?: string;
          address?: { address?: string; city?: string; state?: string; country?: string };
        } | null;
        const hid = hosp?._id?.toString() || "";
        return {
          ...inv,
          hospital_location: formatHospitalLocation(hosp?.address),
          branch_names: hid ? branchesByHospital.get(hid) || [] : [],
        };
      });
      return apiSuccess("Home service list fetched.", { investigations: enriched });
    }
    if (route === "user/service/booking/checkout" && method === "POST") {
      const hospId = String(body.hospital_id || "");
      const invIds = Array.isArray(body.investigations) ? body.investigations.map(String) : [];
      if (!hospId || invIds.length === 0) {
        return apiError("Hospital and investigations are required.", null, 422);
      }
      const invDocs = await Investigation.find({ _id: { $in: invIds }, hospital_id: hospId }).lean();
      if (invDocs.length === 0) return apiError("No matching investigations found.", null, 404);
      const total = invDocs.reduce(
        (acc, i) =>
          acc +
          Number(
            i.offer_price != null && Number(i.offer_price) > 0
              ? i.offer_price
              : i.regular_price ?? 0
          ),
        0
      );
      const setting = await getTransactionSettingBySlug("home-service");
      const charges = calculateBookingCharges(total, setting);
      const tempUuid = uuidv4();
      const slug = slugify(String(body.name || user.firstname), { lower: true, strict: true }) || tempUuid;
      await BookingTempData.create({
        user_id: user._id,
        slug,
        uuid: tempUuid,
        data: {
          ...body,
          hospital_id: hospId,
          investigation_ids: invIds,
          total_price: charges.price,
          price: charges.price,
          total_charge: charges.totalCharge,
          payable_price: charges.payablePrice,
        },
      });
      return apiSuccess("Service checkout initialized.", {
        uuid: tempUuid,
        total_price: charges.price,
        charges,
        investigations: invDocs,
      });
    }
    if (route.startsWith("user/service/booking/confirm/") && method === "POST") {
      const uuid = route.split("/").pop() || "";
      const temp = await BookingTempData.findOne({ user_id: user._id, uuid });
      if (!temp) return apiError("Service checkout session not found.", null, 404);
      const d = temp.data as Record<string, unknown>;
      const basePrice = Number(d.price ?? d.total_price ?? 0);
      const totalCharge = Number(d.total_charge || 0);
      const payablePrice = Number(d.payable_price ?? basePrice + totalCharge);
      const created = await ServiceBooking.create({
        booking_type: "home-service",
        hospital_id: String(d.hospital_id),
        user_id: user._id,
        booking_data: { data: d },
        trx_id: generateTrxId("SB", 8),
        date: String(d.date || ""),
        time: String(d.time || ""),
        shift: String(d.shift || "morning"),
        payment_method: GlobalConst.CASH_PAYMENT,
        slug: temp.slug,
        uuid: uuidv4(),
        type: GlobalConst.CASH_PAYMENT,
        price: basePrice,
        total_charge: totalCharge,
        payable_price: payablePrice,
        remark: GlobalConst.CASH_PAYMENT,
        status: PaymentGatewayConst.STATUS_PENDING,
      });
      await BookingTempData.deleteOne({ _id: temp._id });
      return apiSuccess("Home service booking confirmed!", { booking: created });
    }
    if (route === "user/payment-gateway/additional-fields" && method === "GET") {
      const [gateways, currencies] = await Promise.all([
        PaymentGateway.find({ slug: PaymentGatewayConst.PAYMENTMETHOD, status: true }).lean(),
        PaymentGatewayCurrency.find().lean(),
      ]);
      return apiSuccess("Payment gateways loaded.", { gateways, currencies });
    }
    if (route.startsWith("user/payment/crypto/confirm/") && method === "POST") {
      const trxId = route.split("/").pop() || "";
      const token = String(body.token || trxId);
      const booking = await finalizeOnlineDoctorBooking({
        token,
        gatewayResponse: body,
        creditWalletNow: true,
      });
      return apiSuccess("Crypto payment confirmed.", { booking });
    }
    if (route === "user/transaction/history" && method === "GET") {
      const [doctorBookings, serviceBookings] = await Promise.all([
        DoctorBooking.find({ user_id: user._id }).populate("doctor_id", "name specialty").sort({ createdAt: -1 }).lean(),
        ServiceBooking.find({ user_id: user._id }).populate("hospital_id", "hospital_name").sort({ createdAt: -1 }).lean(),
      ]);
      return apiSuccess("Booking history fetched.", { doctor_bookings: doctorBookings, service_bookings: serviceBookings });
    }
    if (route.startsWith("user/transaction/booking/details/") && method === "GET") {
      const key = route.split("/").pop() || "";
      const booking =
        (await DoctorBooking.findOne({ user_id: user._id, $or: [{ slug: key }, { uuid: key }, { trx_id: key }] })
          .populate("doctor_id", "name specialty fees")
          .populate("schedule_id", "from_time to_time day")
          .lean()) ||
        (await ServiceBooking.findOne({ user_id: user._id, $or: [{ slug: key }, { uuid: key }, { trx_id: key }] })
          .populate("hospital_id", "hospital_name")
          .lean());
      if (!booking) return apiError("Booking not found.", null, 404);
      return apiSuccess("Booking details fetched.", { booking });
    }
    if (route === "user/transaction/log" && method === "GET") {
      const bookings = await DoctorBooking.find({ user_id: user._id })
        .sort({ createdAt: -1 })
        .lean();
      return apiSuccess("Transaction log fetched.", { transactions: bookings });
    }
  }

  // =========================================================================
  // 5. AUTHENTICATED HOSPITAL API (/api/v1/hospitals/*)
  // =========================================================================
  if (route.startsWith("hospitals/")) {
    const hospital = await getAuthenticatedHospital(req);
    if (!hospital) return apiError("Hospital authentication required.", null, 401);

    if (route === "hospitals/logout" && method === "POST") {
      return apiSuccess("Hospital logged out successfully.");
    }
    if (route === "hospitals/notification" && method === "GET") {
      const bookings = await DoctorBooking.find({ hospital_id: hospital._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean();
      return apiSuccess("Notifications loaded.", { notifications: bookings });
    }
    if (route === "hospitals/email/otp/verify" && method === "POST") {
      const result = await verifyHospitalEmailOtp({
        hospital,
        codeRaw: body.otp ?? body.code,
        token: body.token ? String(body.token) : undefined,
        settings,
        req,
      });
      if (!result.ok) {
        return apiError(result.error, null, result.status);
      }
      return apiSuccess("Email successfully verified");
    }
    if (route === "hospitals/email/resend/code" && (method === "POST" || method === "GET")) {
      const reqToken = String(body.token || req.nextUrl.searchParams.get("token") || "");
      const result = await resendHospitalEmailVerification(hospital, reqToken, settings);
      if (!result.ok) {
        return apiError(
          result.error,
          {
            token: result.token || reqToken,
            wait_time: result.waitTime != null ? String(result.waitTime) : "",
          },
          result.status === 429 ? 400 : result.status
        );
      }
      return apiSuccess("Email verification code resend successfully", {
        token: result.token,
      });
    }
    if (route === "hospitals/google-2fa/otp/status" && method === "GET") {
      if (!hospital.two_factor_secret) {
        hospital.two_factor_secret = generateTwoFactorSecret();
        await hospital.save();
      }
      const qr = await generateTwoFactorQrSvg({ email: hospital.email, secret: hospital.two_factor_secret });
      return apiSuccess("2FA status fetched.", {
        secret: hospital.two_factor_secret,
        status: hospital.two_factor_status,
        qr_code: qr.qrDataUrl,
      });
    }
    if (route === "hospitals/google-2fa/status/update" && method === "POST") {
      hospital.two_factor_status = Boolean(body.status);
      await hospital.save();
      return apiSuccess("2FA status updated.", { status: hospital.two_factor_status });
    }
    if (route === "hospitals/google-2fa/otp/verify" && method === "POST") {
      if (!hospital.two_factor_secret || !verifyTwoFactorCode(hospital.two_factor_secret, String(body.code || ""))) {
        return apiError("Invalid 2FA code.", null, 400);
      }
      hospital.two_factor_verified = true;
      await hospital.save();
      return apiSuccess("2FA verified.");
    }
    if (route === "hospitals/dashboard" && method === "GET") {
      const [{ wallet, defCur }, offlineWallet, doctors, branches, departments] = await Promise.all([
        getHospitalDefaultWalletV1(hospital._id),
        HospitalOfflineWallet.findOne({ hospital_id: hospital._id }).lean(),
        Doctor.countDocuments({ hospital_id: hospital._id }),
        Branch.countDocuments({ hospital_id: hospital._id }),
        Department.countDocuments({ hospital_id: hospital._id }),
      ]);
      const walletCur = wallet?.currency_id as { code?: string; symbol?: string } | undefined;
      return apiSuccess("Hospital dashboard fetched.", {
        online_balance: wallet?.balance || 0,
        offline_balance: offlineWallet?.balance || 0,
        currency_code: walletCur?.code || defCur.code,
        currency_symbol: walletCur?.symbol || defCur.symbol,
        total_doctors: doctors,
        total_branches: branches,
        total_departments: departments,
      });
    }
    if (route === "hospitals/profile" && method === "GET") {
      return apiSuccess("Hospital profile fetched.", { hospital });
    }
    if (route === "hospitals/profile/update" && method === "POST") {
      if (ct.includes("multipart/form-data")) {
        const fd = await req.formData();
        hospital.hospital_name = String(fd.get("hospital_name") || hospital.hospital_name);
        hospital.mobile = String(fd.get("mobile") ?? hospital.mobile ?? "");
        hospital.address = {
          country: String(fd.get("country") ?? hospital.address?.country ?? ""),
          state: String(fd.get("state") ?? hospital.address?.state ?? ""),
          city: String(fd.get("city") ?? hospital.address?.city ?? ""),
          zip: String(fd.get("zip_code") ?? fd.get("zip") ?? hospital.address?.zip ?? ""),
          address: String(fd.get("address") ?? hospital.address?.address ?? ""),
        };
        const file = fd.get("image");
        if (file instanceof File && file.size > 0) {
          const up = await uploadFileToStorage({
            buffer: Buffer.from(await file.arrayBuffer()),
            originalName: file.name,
            mimeType: file.type,
            category: "hospital-profile",
          });
          hospital.image = up.key;
        }
      } else {
        hospital.hospital_name = String(body.hospital_name ?? hospital.hospital_name);
        hospital.mobile = String(body.mobile ?? hospital.mobile ?? "");
        hospital.address = {
          country: String(body.country ?? hospital.address?.country ?? ""),
          state: String(body.state ?? hospital.address?.state ?? ""),
          city: String(body.city ?? hospital.address?.city ?? ""),
          zip: String(body.zip_code ?? body.zip ?? hospital.address?.zip ?? ""),
          address: String(body.address ?? hospital.address?.address ?? ""),
        };
      }
      await hospital.save();
      return apiSuccess("Hospital profile updated.", { hospital });
    }
    if (route === "hospitals/profile/password/update" && method === "POST") {
      const fullHosp = await Hospital.findById(hospital._id).select("+password");
      if (!fullHosp || !(await verifyPassword(String(body.current_password || ""), fullHosp.password))) {
        return apiError("Current password is incorrect.", null, 400);
      }
      const nextPw = String(body.password || "");
      if (nextPw.length < 6) return apiError("Password must be at least 6 characters.", null, 422);
      fullHosp.password = await hashPassword(nextPw);
      await fullHosp.save();
      return apiSuccess("Hospital password updated.");
    }
    if (route === "hospitals/profile/delete" && method === "POST") {
      hospital.status = false;
      hospital.deleted_at = new Date();
      await hospital.save();
      return apiSuccess("Hospital account deleted.");
    }
    if ((route === "hospitals/kyc" || route === "hospitals/profile/kyc/input-fields") && method === "GET") {
      const kyc = await SetupKyc.findOne({ slug: "hospital" }).lean();
      return apiSuccess("KYC input fields fetched.", {
        kyc_verified: hospital.kyc_verified,
        input_fields: kyc?.fields || [],
      });
    }
    if ((route === "hospitals/kyc/submit" || route === "hospitals/profile/kyc/submit") && method === "POST") {
      const kyc = await SetupKyc.findOne({ slug: "hospital" }).lean();
      const fd = await req.formData();
      const { data, errors } = await processDynamicFormSubmission({
        fields: kyc?.fields || [],
        formData: fd,
        fileCategory: "kyc-files",
        subFolder: hospital._id.toString(),
      });
      if (errors.length) return apiError(errors, null, 422);
      hospital.kyc_data = { data, reject_reason: null, submitted_at: new Date() };
      hospital.kyc_verified = GlobalConst.PENDING;
      await hospital.save();
      return apiSuccess("KYC submitted.");
    }
    if (route === "hospitals/department" && method === "GET") {
      const departments = await Department.find({ hospital_id: hospital._id }).lean();
      return apiSuccess("Departments fetched.", { departments });
    }
    if (route === "hospitals/department/store" && method === "POST") {
      const kycErr = await requireHospitalKyc(hospital);
      if (kycErr) return kycErr;
      const name = String(body.name || "").trim();
      if (!name) return apiError("Department name is required.", null, 422);
      const dept = await Department.create({
        hospital_id: hospital._id,
        name,
        description: String(body.description || ""),
        slug: slugify(name, { lower: true, strict: true }) || uuidv4(),
        uuid: uuidv4(),
        status: true,
      });
      return apiSuccess("Department created.", { department: dept });
    }
    if (route === "hospitals/department/update" && method === "POST") {
      const kycErr = await requireHospitalKyc(hospital);
      if (kycErr) return kycErr;
      const dept = await Department.findOneAndUpdate(
        { hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] },
        { name: String(body.name || "").trim(), description: String(body.description || "") },
        { new: true }
      );
      if (!dept) return apiError("Department not found.", null, 404);
      return apiSuccess("Department updated.", { department: dept });
    }
    if (route === "hospitals/department/status/update" && method === "POST") {
      const dept = await Department.findOne({ hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] });
      if (!dept) return apiError("Department not found.", null, 404);
      dept.status = !dept.status;
      await dept.save();
      return apiSuccess("Department status updated.", { department: dept });
    }
    if (route === "hospitals/department/delete" && method === "POST") {
      await Department.deleteOne({ hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] });
      return apiSuccess("Department deleted.");
    }
    if (route === "hospitals/branch" && method === "GET") {
      const branches = await Branch.find({ hospital_id: hospital._id }).populate("department_ids").lean();
      return apiSuccess("Branches fetched.", { branches });
    }
    if (route === "hospitals/branch/store" && method === "POST") {
      const kycErr = await requireHospitalKyc(hospital);
      if (kycErr) return kycErr;
      const name = String(body.name || "").trim();
      if (!name) return apiError("Branch name is required.", null, 422);
      const deptIds = Array.isArray(body.department_ids) ? body.department_ids : Array.isArray(body.departments) ? body.departments : [];
      const br = await Branch.create({
        hospital_id: hospital._id,
        name,
        department_ids: deptIds,
        slug: slugify(name, { lower: true, strict: true }) || uuidv4(),
        uuid: uuidv4(),
        status: true,
      });
      return apiSuccess("Branch created.", { branch: br });
    }
    if (route === "hospitals/branch/update" && method === "POST") {
      const kycErr = await requireHospitalKyc(hospital);
      if (kycErr) return kycErr;
      const update: Record<string, unknown> = { name: String(body.name || "").trim() };
      const deptIds = Array.isArray(body.department_ids) ? body.department_ids : Array.isArray(body.departments) ? body.departments : null;
      if (deptIds) update.department_ids = deptIds;
      const br = await Branch.findOneAndUpdate(
        { hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] },
        update,
        { new: true }
      );
      if (!br) return apiError("Branch not found.", null, 404);
      return apiSuccess("Branch updated.", { branch: br });
    }
    if (route === "hospitals/branch/status/update" && method === "POST") {
      const br = await Branch.findOne({ hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] });
      if (!br) return apiError("Branch not found.", null, 404);
      br.status = !br.status;
      await br.save();
      return apiSuccess("Branch status updated.", { branch: br });
    }
    if (route === "hospitals/branch/delete" && method === "POST") {
      await Branch.deleteOne({ hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] });
      return apiSuccess("Branch deleted.");
    }
    if (route === "hospitals/doctor" && method === "GET") {
      const doctors = await Doctor.find({ hospital_id: hospital._id }).lean();
      return apiSuccess("Doctors fetched.", { doctors });
    }
    if (route === "hospitals/doctor/store" && method === "POST") {
      // Fixed legacy bug: actually enforce Hospital KYC on API doctor creation!
      const kycErr = await requireHospitalKyc(hospital);
      if (kycErr) return kycErr;
      const fd = await req.formData();
      let imageKey = null;
      const file = fd.get("image");
      if (file instanceof File && file.size > 0) {
        const up = await uploadFileToStorage({
          buffer: Buffer.from(await file.arrayBuffer()),
          originalName: file.name,
          mimeType: file.type,
          category: "doctor",
        });
        imageKey = up.key;
      }
      const dr = await Doctor.create({
        hospital_id: hospital._id,
        branch_id: String(fd.get("branch_id")),
        department_id: String(fd.get("department_id")),
        name: String(fd.get("name")),
        title: String(fd.get("title") || ""),
        qualification: String(fd.get("qualification") || ""),
        specialty: String(fd.get("specialty") || ""),
        designation: String(fd.get("designation") || ""),
        contact: String(fd.get("contact") || ""),
        fees: Number(fd.get("fees") || 0),
        image: imageKey,
        slug: uuidv4(),
        status: 1,
      });
      return apiSuccess("Doctor created.", { doctor: dr });
    }
    if (route === "hospitals/doctor/update" && method === "POST") {
      const kycErr = await requireHospitalKyc(hospital);
      if (kycErr) return kycErr;
      const dr = await Doctor.findOneAndUpdate(
        { hospital_id: hospital._id, $or: [{ slug: String(body.slug || "") }, { _id: body.id }] },
        {
          name: body.name,
          title: body.title,
          qualification: body.qualification,
          specialty: body.specialty,
          fees: Number(body.fees || 0),
        },
        { new: true }
      );
      if (!dr) return apiError("Doctor not found.", null, 404);
      return apiSuccess("Doctor updated.", { doctor: dr });
    }
    if (route === "hospitals/doctor/status/update" && method === "POST") {
      const dr = await Doctor.findOne({ hospital_id: hospital._id, $or: [{ slug: String(body.slug || "") }, { _id: body.id }] });
      if (!dr) return apiError("Doctor not found.", null, 404);
      dr.status = dr.status === 1 ? 0 : 1;
      await dr.save();
      return apiSuccess("Doctor status updated.", { doctor: dr });
    }
    if (route === "hospitals/doctor/delete" && method === "POST") {
      await Doctor.deleteOne({ hospital_id: hospital._id, $or: [{ slug: String(body.slug || "") }, { _id: body.id }] });
      return apiSuccess("Doctor deleted.");
    }
    if (route === "hospitals/investigation/category" && method === "GET") {
      const categories = await InvestigationCategory.find({ status: true }).lean();
      return apiSuccess("Investigation categories fetched.", { categories });
    }
    if (route === "hospitals/investigation" && method === "GET") {
      const investigations = await Investigation.find({ hospital_id: hospital._id }).lean();
      return apiSuccess("Investigations fetched.", { investigations });
    }
    if (route === "hospitals/investigation/store" && method === "POST") {
      const kycErr = await requireHospitalKyc(hospital);
      if (kycErr) return kycErr;
      const name = String(body.name || "").trim();
      const inv = await Investigation.create({
        hospital_id: hospital._id,
        name,
        regular_price: Number(body.regular_price || 0),
        offer_price: body.offer_price != null ? Number(body.offer_price) : undefined,
        category_ids: Array.isArray(body.category_ids) ? body.category_ids : [],
        slug: slugify(name, { lower: true, strict: true }) || uuidv4(),
        uuid: uuidv4(),
        status: true,
      });
      return apiSuccess("Investigation created.", { investigation: inv });
    }
    if (route === "hospitals/investigation/update" && method === "POST") {
      const inv = await Investigation.findOneAndUpdate(
        { hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] },
        {
          name: body.name,
          regular_price: Number(body.regular_price || 0),
          offer_price: body.offer_price != null ? Number(body.offer_price) : undefined,
        },
        { new: true }
      );
      if (!inv) return apiError("Investigation not found.", null, 404);
      return apiSuccess("Investigation updated.", { investigation: inv });
    }
    if (route === "hospitals/investigation/status/update" && method === "POST") {
      const inv = await Investigation.findOne({ hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] });
      if (!inv) return apiError("Investigation not found.", null, 404);
      inv.status = !inv.status;
      await inv.save();
      return apiSuccess("Investigation status updated.", { investigation: inv });
    }
    if (route === "hospitals/investigation/delete" && method === "POST") {
      await Investigation.deleteOne({ hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] });
      return apiSuccess("Investigation deleted.");
    }
    if (route === "hospitals/package" && method === "GET") {
      const packages = await HealthPackage.find({ hospital_id: hospital._id }).lean();
      return apiSuccess("Packages fetched.", { packages });
    }
    if (route === "hospitals/package/store" && method === "POST") {
      const kycErr = await requireHospitalKyc(hospital);
      if (kycErr) return kycErr;
      const name = String(body.name || "").trim();
      const pkg = await HealthPackage.create({
        hospital_id: hospital._id,
        name,
        title: String(body.title || ""),
        regular_price: Number(body.regular_price || 0),
        offer_price: body.offer_price != null ? Number(body.offer_price) : undefined,
        slug: slugify(name, { lower: true, strict: true }) || uuidv4(),
        uuid: uuidv4(),
        status: true,
      });
      return apiSuccess("Package created.", { package: pkg });
    }
    if (route === "hospitals/package/update" && method === "POST") {
      const pkg = await HealthPackage.findOneAndUpdate(
        { hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] },
        {
          name: body.name,
          title: body.title,
          regular_price: Number(body.regular_price || 0),
          offer_price: body.offer_price != null ? Number(body.offer_price) : undefined,
        },
        { new: true }
      );
      if (!pkg) return apiError("Package not found.", null, 404);
      return apiSuccess("Package updated.", { package: pkg });
    }
    if (route === "hospitals/package/status/update" && method === "POST") {
      const pkg = await HealthPackage.findOne({ hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] });
      if (!pkg) return apiError("Package not found.", null, 404);
      pkg.status = !pkg.status;
      await pkg.save();
      return apiSuccess("Package status updated.", { package: pkg });
    }
    if (route === "hospitals/package/delete" && method === "POST") {
      await HealthPackage.deleteOne({ hospital_id: hospital._id, $or: [{ uuid: String(body.uuid || "") }, { _id: body.id }] });
      return apiSuccess("Package deleted.");
    }
    if (route === "hospitals/booking/request" && method === "GET") {
      const bookings = await DoctorBooking.find({ hospital_id: hospital._id })
        .sort({ createdAt: -1 })
        .lean();
      return apiSuccess("Booking requests fetched.", { bookings });
    }
    if (route === "hospitals/booking/request/details" && method === "POST") {
      const b = await DoctorBooking.findOne({
        hospital_id: hospital._id,
        $or: [{ uuid: String(body.uuid || "") }, { trx_id: String(body.booking_id || body.trx_id || "") }],
      })
        .populate("doctor_id", "name specialty fees")
        .populate("schedule_id", "from_time to_time day")
        .lean();
      if (!b) return apiError("Booking not found.", null, 404);
      return apiSuccess("Booking details fetched.", { booking: b });
    }
    if (route === "hospitals/service/request" && method === "GET") {
      const services = await ServiceBooking.find({ hospital_id: hospital._id })
        .sort({ createdAt: -1 })
        .lean();
      return apiSuccess("Service requests fetched.", { services });
    }
    if (route === "hospitals/service/request/details" && method === "POST") {
      const s = await ServiceBooking.findOne({
        hospital_id: hospital._id,
        $or: [{ uuid: String(body.uuid || "") }, { trx_id: String(body.booking_id || body.trx_id || "") }],
      }).lean();
      if (!s) return apiError("Service booking not found.", null, 404);
      return apiSuccess("Service booking details fetched.", { booking: s });
    }
    if (route === "hospitals/service/request/update" && method === "POST") {
      const nextStatus = Number(body.status);
      if (![1, 2, 4].includes(nextStatus)) return apiError("Invalid status.", null, 422);
      const updated = await withTransaction(async (session) => {
        const s = await ServiceBooking.findOne({
          uuid: String(body.uuid || ""),
          hospital_id: hospital._id,
        }).session(session || null);
        if (!s) throw new Error("Service booking not found.");
        const prev = s.status;
        s.status = nextStatus;
        await s.save({ session });
        if (
          prev === 2 &&
          nextStatus === 1 &&
          (!s.payment_method || s.payment_method === GlobalConst.CASH_PAYMENT)
        ) {
          await HospitalOfflineWallet.findOneAndUpdate(
            { hospital_id: hospital._id },
            { $inc: { balance: s.price } },
            { upsert: true, session }
          );
        }
        return s;
      });
      return apiSuccess("Service request updated.", { booking: updated });
    }
    if (route === "hospitals/booking/request/update" && method === "POST") {
      const nextStatus = Number(body.status);
      // Fixed: accept status 4 (Canceled/Rejected) cleanly on Hospital API!
      if (![1, 2, 4].includes(nextStatus)) return apiError("Invalid status.", null, 422);
      const updated = await withTransaction(async (session) => {
        const b = await DoctorBooking.findOne({
          uuid: String(body.uuid || ""),
          hospital_id: hospital._id,
        }).session(session || null);
        if (!b) throw new Error("Booking not found.");
        const prev = b.status;
        b.status = nextStatus;
        await b.save({ session });
        if (prev === 2 && nextStatus === 1 && b.payment_method === GlobalConst.CASH_PAYMENT) {
          await HospitalOfflineWallet.findOneAndUpdate(
            { hospital_id: hospital._id },
            { $inc: { balance: b.price } },
            { upsert: true, session }
          );
        }
        return b;
      });
      return apiSuccess("Booking updated.", { booking: updated });
    }
    if (route === "hospitals/withdraw/wallet-gateways" && method === "GET") {
      const [{ wallet, defCur }, gateways, currencies] = await Promise.all([
        getHospitalDefaultWalletV1(hospital._id),
        PaymentGateway.find({ slug: PaymentGatewayConst.MONEYOUT_SLUG, type: PaymentGatewayConst.MANUAL, status: true }).lean(),
        PaymentGatewayCurrency.find().lean(),
      ]);
      return apiSuccess("Withdraw gateways fetched.", { wallet, currency: defCur, gateways, currencies });
    }
    if (route === "hospitals/withdraw/gateway/input-fields" && method === "GET") {
      const alias = req.nextUrl.searchParams.get("alias") || "";
      const gwCur = await PaymentGatewayCurrency.findOne({ alias }).lean();
      if (!gwCur) return apiError("Gateway currency not found.", null, 404);
      const gw = await PaymentGateway.findById(gwCur.payment_gateway_id).lean();
      return apiSuccess("Gateway input fields fetched.", {
        input_fields: gw?.input_fields || [],
        desc: gw?.desc || "",
        currency: gwCur,
      });
    }
    if (route === "hospitals/withdraw/log" && method === "GET") {
      const logs = await Transaction.find({
        hospital_id: hospital._id,
        type: PaymentGatewayConst.TYPEWITHDRAW,
      })
        .sort({ createdAt: -1 })
        .lean();
      return apiSuccess("Withdraw logs fetched.", { logs });
    }
    if (route === "hospitals/withdraw/submit" && method === "POST") {
      const kycErr = await requireHospitalKyc(hospital);
      if (kycErr) return kycErr;
      const fd = await req.formData();
      const amount = Number(fd.get("amount") || 0);
      const alias = String(fd.get("gateway_currency") || "");
      const gwCur = await PaymentGatewayCurrency.findOne({ alias });
      if (!gwCur) return apiError("Invalid gateway.", null, 404);
      const gw = await PaymentGateway.findById(gwCur.payment_gateway_id);
      const { wallet: defaultWalletLean, defCur } = await getHospitalDefaultWalletV1(hospital._id);
      const wallet = defaultWalletLean
        ? await HospitalWallet.findById(defaultWalletLean._id).populate("currency_id")
        : null;
      if (!wallet || !gw) return apiError("Wallet or gateway missing.", null, 404);
      const walletCurObj = wallet.currency_id as unknown as { code?: string; rate?: number } | null;
      const curRate = walletCurObj?.rate || 1;
      const walletCurCode = walletCurObj?.code || defCur.code || "NGN";
      const charges = calculateMoneyOutCharges({
        amount,
        walletCurrencyRate: curRate,
        gatewayCurrency: gwCur,
      });
      if (wallet.balance < charges.totalPayable) return apiError("Insufficient balance.", null, 400);
      const trxId = generateTrxId("WM", 16);
      const { data: inputValues, errors } = await processDynamicFormSubmission({
        fields: gw.input_fields || [],
        formData: fd,
        fileCategory: "transaction",
        subFolder: trxId,
      });
      if (errors.length) return apiError(errors, null, 422);
      const trx = await withTransaction(async (session) => {
        wallet.balance = Number((wallet.balance - charges.totalPayable).toFixed(8));
        await wallet.save({ session });
        const [created] = await Transaction.create(
          [
            {
              type: PaymentGatewayConst.TYPEWITHDRAW,
              trx_id: trxId,
              user_type: GlobalConst.HOSPITAL,
              hospital_id: hospital._id,
              wallet_id: wallet._id,
              payment_gateway_currency_id: gwCur._id,
              request_amount: amount,
              request_currency: walletCurCode,
              exchange_rate: charges.exchangeRate,
              fixed_charge: charges.fixedCharge,
              percent_charge: charges.percentCharge,
              total_charge: charges.totalCharge,
              total_payable: charges.totalPayable,
              receive_amount: charges.willGet,
              available_balance: wallet.balance,
              payment_currency: gwCur.currency_code,
              details: { input_values: inputValues, charges },
              status: PaymentGatewayConst.STATUS_PENDING,
            },
          ],
          { session }
        );
        return created;
      });
      return apiSuccess("Withdrawal submitted!", { transaction: trx });
    }
  }

  return apiError(`API v1 endpoint not found: ${method} /api/v1/${route}`, null, 404);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  return handleV1(req, context);
}

const CATALOG_V1_PREFIXES = [
  "hospitals/register",
  "hospitals/profile",
  "hospitals/kyc",
  "hospitals/departments",
  "hospitals/branches",
  "hospitals/doctors",
  "hospitals/investigations",
  "hospitals/health-packages",
];

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const res = await handleV1(req, context);
  if (res.ok) {
    const { slug } = await context.params;
    const route = (slug || []).join("/");
    if (CATALOG_V1_PREFIXES.some((p) => route.startsWith(p))) {
      revalidateTag("catalog-data");
    }
  }
  return res;
}

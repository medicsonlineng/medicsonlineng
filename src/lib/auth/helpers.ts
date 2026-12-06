import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { cache } from "react";
import { Types } from "mongoose";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";
import { UAParser } from "ua-parser-js";
import { NextRequest, NextResponse } from "next/server";
import { getBasicSettings } from "@/lib/data/site-data";
import { connectDB } from "@/lib/db/mongoose";
import {
  User,
  Hospital,
  Admin,
  AdminRole,
  AdminRolePermission,
  UserLoginLog,
  HospitalLoginLog,
  AdminLoginLog,
  IUser,
  IHospital,
  IAdmin,
} from "@/lib/models";
import {
  getSession,
  getSessionFromRequest,
  verifyApiBearerToken,
} from "./session";
import { AdminRoleConst, GlobalConst } from "@/lib/constants";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Generates a 6-digit numeric OTP using digits 1-9 matching Laravel generate_random_code(6).
 */
export function generateOtpCode(digits = 6): number {
  let out = "";
  for (let i = 0; i < digits; i++) {
    out += String(crypto.randomInt(1, 10));
  }
  return parseInt(out, 10);
}

export function generateRandomToken(length = 80): string {
  return crypto.randomBytes(Math.ceil(length / 2)).toString("hex").slice(0, length);
}

/**
 * Generates uppercase alphanumeric transaction IDs (e.g. PB12345678, WM1234567890123456).
 */
export function generateTrxId(prefix: string, length = 8): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let body = "";
  for (let i = 0; i < length; i++) {
    body += chars[crypto.randomInt(0, chars.length)];
  }
  return `${prefix}${body}`;
}

export async function generateUniqueUsername(
  baseName: string,
  collection: "user" | "hospital" | "admin"
): Promise<string> {
  const clean =
    baseName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 16) || "member";
  const Model =
    collection === "user" ? User : collection === "hospital" ? Hospital : Admin;
  let candidate = clean;
  for (let i = 0; i < 15; i++) {
    const exists = await Model.exists({ username: candidate });
    if (!exists) return candidate;
    candidate = `${clean}${crypto.randomInt(100, 9999)}`;
  }
  return `${clean}${Date.now().toString(36)}`;
}

export function validatePasswordStrength(
  password: string,
  requireStrong: boolean
): string | null {
  if (!requireStrong) {
    return password.length >= 6
      ? null
      : "Password must be at least 6 characters.";
  }
  if (password.length < 8)
    return "Password must be at least 8 characters.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password))
    return "Password must contain both uppercase and lowercase letters.";
  if (!/[0-9]/.test(password))
    return "Password must contain at least one number.";
  if (!/[^A-Za-z0-9]/.test(password))
    return "Password must contain at least one symbol.";
  return null;
}

// --- Google 2FA (TOTP) ---
export function generateTwoFactorSecret(): string {
  const secret = new OTPAuth.Secret({ size: 20 });
  return secret.base32;
}

export async function generateTwoFactorQrSvg(params: {
  email: string;
  secret: string;
  issuer?: string;
}): Promise<{ otpauthUrl: string; qrSvg: string; qrDataUrl: string }> {
  const totp = new OTPAuth.TOTP({
    issuer: params.issuer || process.env.APP_NAME || "MedicsOnline",
    label: params.email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(params.secret),
  });
  const otpauthUrl = totp.toString();
  const qrSvg = await QRCode.toString(otpauthUrl, { type: "svg", margin: 1, width: 200 });
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 200 });
  return { otpauthUrl, qrSvg, qrDataUrl };
}

export function verifyTwoFactorCode(secret: string, code: string): boolean {
  try {
    const totp = new OTPAuth.TOTP({
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secret),
    });
    const delta = totp.validate({ token: code.replace(/\s+/g, ""), window: 1 });
    return delta !== null;
  } catch {
    return false;
  }
}

// --- Client Device & GeoIP Extractor ---
export function extractClientDevice(req: NextRequest) {
  const ip =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1";
  const ua = req.headers.get("user-agent") || "";
  const parsed = UAParser(ua);
  const country =
    req.headers.get("cf-ipcountry") ||
    req.headers.get("x-vercel-ip-country") ||
    "Unknown";
  const city =
    req.headers.get("cf-ipcity") ||
    req.headers.get("x-vercel-ip-city") ||
    "Unknown";
  const latitude =
    req.headers.get("cf-iplatitude") ||
    req.headers.get("x-vercel-ip-latitude") ||
    "";
  const longitude =
    req.headers.get("cf-iplongitude") ||
    req.headers.get("x-vercel-ip-longitude") ||
    "";
  const timezone =
    req.headers.get("cf-timezone") ||
    req.headers.get("x-vercel-ip-timezone") ||
    process.env.APP_TIMEZONE ||
    "Africa/Lagos";

  return {
    ip,
    mac: "",
    city,
    country,
    longitude,
    latitude,
    browser: parsed.browser.name || "Unknown",
    os: parsed.os.name || "Unknown",
    timezone,
  };
}

export async function recordLoginLog(
  guard: "user" | "hospital" | "admin",
  actorId: string,
  req: NextRequest
): Promise<void> {
  try {
    const dev = extractClientDevice(req);
    if (guard === "user") {
      await UserLoginLog.create({ user_id: actorId, ...dev });
    } else if (guard === "hospital") {
      await HospitalLoginLog.create({ hospital_id: actorId, ...dev });
    } else {
      await AdminLoginLog.create({ admin_id: actorId, ...dev });
    }
  } catch {
    // Non-blocking audit log
  }
}

// --- Route Guards (Server Components & Route Handlers) ---
const getCachedSsrUser = cache(
  async (allowUnverified2FA: boolean): Promise<IUser | null> => {
    const session = await getSession("user");
    if (!session || !Types.ObjectId.isValid(session.id)) return null;
    await connectDB();
    const user = await User.findById(session.id);
    if (!user || !user.status || user.deleted_at) return null;
    if (!allowUnverified2FA && user.two_factor_status && !session.twoFactorPassed) {
      return null;
    }
    return user;
  }
);

const getCachedSsrHospital = cache(
  async (allowUnverified2FA: boolean): Promise<IHospital | null> => {
    const session = await getSession("hospital");
    if (!session || !Types.ObjectId.isValid(session.id)) return null;
    await connectDB();
    const hospital = await Hospital.findById(session.id);
    if (!hospital || !hospital.status || hospital.deleted_at) return null;
    if (
      !allowUnverified2FA &&
      hospital.two_factor_status &&
      !session.twoFactorPassed
    ) {
      return null;
    }
    return hospital;
  }
);

const getCachedSsrAdmin = cache(
  async (allowUnverified2FA: boolean): Promise<IAdmin | null> => {
    const session = await getSession("admin");
    if (!session || !Types.ObjectId.isValid(session.id)) return null;
    await connectDB();
    const admin = await Admin.findById(session.id);
    if (!admin || !admin.status) return null;
    if (!allowUnverified2FA && admin.two_factor_status && !session.twoFactorPassed) {
      return null;
    }
    return admin;
  }
);

export async function getAuthenticatedUser(
  req?: NextRequest,
  options?: { allowUnverified2FA?: boolean }
): Promise<IUser | null> {
  if (!req) {
    return getCachedSsrUser(Boolean(options?.allowUnverified2FA));
  }
  let session = await getSessionFromRequest(req, "user");
  let isBearer = false;
  if (!session) {
    session = await verifyApiBearerToken(req, "user");
    isBearer = Boolean(session);
  }
  if (!session || !Types.ObjectId.isValid(session.id)) return null;
  await connectDB();
  const user = await User.findById(session.id);
  if (!user || !user.status || user.deleted_at) return null;
  if (
    !options?.allowUnverified2FA &&
    !isBearer &&
    user.two_factor_status &&
    !session.twoFactorPassed
  ) {
    return null;
  }
  return user;
}

export async function getAuthenticatedHospital(
  req?: NextRequest,
  options?: { allowUnverified2FA?: boolean }
): Promise<IHospital | null> {
  if (!req) {
    return getCachedSsrHospital(Boolean(options?.allowUnverified2FA));
  }
  let session = await getSessionFromRequest(req, "hospital");
  let isBearer = false;
  if (!session) {
    session = await verifyApiBearerToken(req, "hospital");
    isBearer = Boolean(session);
  }
  if (!session || !Types.ObjectId.isValid(session.id)) return null;
  await connectDB();
  const hospital = await Hospital.findById(session.id);
  if (!hospital || !hospital.status || hospital.deleted_at) return null;
  if (
    !options?.allowUnverified2FA &&
    !isBearer &&
    hospital.two_factor_status &&
    !session.twoFactorPassed
  ) {
    return null;
  }
  return hospital;
}

export async function getAuthenticatedAdmin(
  req?: NextRequest,
  options?: { allowUnverified2FA?: boolean }
): Promise<IAdmin | null> {
  if (!req) {
    return getCachedSsrAdmin(Boolean(options?.allowUnverified2FA));
  }
  const session = await getSessionFromRequest(req, "admin");
  if (!session || !Types.ObjectId.isValid(session.id)) return null;
  await connectDB();
  const admin = await Admin.findById(session.id);
  if (!admin || !admin.status) return null;
  if (
    !options?.allowUnverified2FA &&
    admin.two_factor_status &&
    !session.twoFactorPassed
  ) {
    return null;
  }
  return admin;
}

export async function isSuperAdmin(admin: IAdmin): Promise<boolean> {
  if (!admin.role_ids?.length) return false;
  const superRole = await AdminRole.findOne({
    _id: { $in: admin.role_ids },
    name: AdminRoleConst.SUPER_ADMIN,
    status: true,
  });
  return Boolean(superRole);
}

export async function checkAdminPermission(
  admin: IAdmin,
  routeKey: string
): Promise<boolean> {
  if (await isSuperAdmin(admin)) return true;
  if (!admin.role_ids?.length) return false;
  const perms = await AdminRolePermission.find({
    admin_role_id: { $in: admin.role_ids },
    status: true,
  });
  return perms.some((p) =>
    p.permissions.some((item) => item.route === routeKey)
  );
}

export function checkDemoAppMode(): NextResponse | null {
  if (process.env.APP_MODE && process.env.APP_MODE !== "live") {
    return NextResponse.json(
      {
        message: {
          error: ["This action is disabled in demo mode."],
        },
      },
      { status: 403 }
    );
  }
  return null;
}

export async function requireHospitalKyc(
  hospital: IHospital
): Promise<NextResponse | null> {
  const settings = await getBasicSettings();
  if (
    settings?.hospital_kyc_verification &&
    hospital.kyc_verified !== GlobalConst.APPROVED
  ) {
    return NextResponse.json(
      {
        code: "KYC_REQUIRED",
        message: {
          error: ["Please complete hospital KYC verification to perform this action."],
        },
      },
      { status: 403 }
    );
  }
  return null;
}

// --- Standard Laravel-Parity JSON Response Envelopes ---
export function apiSuccess(
  messages: string | string[],
  data: unknown = null,
  status = 200
): NextResponse {
  const list = Array.isArray(messages) ? messages : [messages];
  return NextResponse.json(
    {
      message: { success: list },
      data,
    },
    { status }
  );
}

export function apiError(
  messages: string | string[],
  data: unknown = null,
  status = 400
): NextResponse {
  const list = Array.isArray(messages) ? messages : [messages];
  return NextResponse.json(
    {
      message: { error: list },
      data,
    },
    { status }
  );
}

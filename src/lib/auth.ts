import bcrypt from "bcryptjs";
import { cache } from "react";
import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  User,
  Role,
  Permission,
  ModelHasRole,
  RoleHasPermission,
  ModelHasPermission,
  PersonalAccessToken,
  Media,
} from "@/models";
import crypto from "crypto";
import { resolvePublicAssetUrl } from "@/lib/r2";

export const SESSION_COOKIE_NAME = "medicsonline_session";
export const PENDING_2FA_COOKIE = "medicsonline_2fa_pending";
export const LOCALE_COOKIE_NAME = "medicsonline_locale";
export const PASSWORD_CONFIRMED_COOKIE = "medicsonline_pwd_confirmed";

export type KiviRoleName =
  | "admin"
  | "demo_admin"
  | "vendor"
  | "doctor"
  | "receptionist"
  | "pharma"
  | "user"
  | "shopmanager";

export interface AuthSessionUser {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  mobile: string | null;
  gender: string | null;
  date_of_birth: string | null;
  address: string | null;
  pincode?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  user_type: KiviRoleName | string;
  status: number;
  is_banned: number;
  profile_image: string;
  roles: string[];
  permissions: string[];
  email_verified_at: string | null;
}

function getSecret(kind: "user" | "admin" | "api" | "2fa"): Uint8Array {
  const raw =
    kind === "admin"
      ? process.env.JWT_ADMIN_SECRET
      : kind === "api"
      ? process.env.JWT_API_SECRET
      : kind === "2fa"
      ? process.env.JWT_HOSPITAL_SECRET
      : process.env.JWT_USER_SECRET;
  return new TextEncoder().encode(raw || "medicsonline-fallback-secret-key-change-me");
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

/**
 * Verifies plaintext against both bcryptjs ($2a$/$2b$) and Laravel PHP password_hash ($2y$).
 */
export async function verifyPassword(plain: string, hash?: string | null): Promise<boolean> {
  if (!hash || !plain) return false;
  const normalized = hash.startsWith("$2y$") ? "$2a$" + hash.slice(4) : hash;
  try {
    return await bcrypt.compare(plain, normalized);
  } catch {
    return false;
  }
}

export async function signSessionToken(
  payload: { uid: number; role: string; kind: "user" | "admin" },
  expiresIn = "7d"
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getSecret(payload.kind));
}

export async function signPending2FAToken(payload: {
  uid: number;
  email: string;
  mode: "email" | "google2fa";
}): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(getSecret("2fa"));
}

export async function verifyPending2FAToken(
  token: string
): Promise<{ uid: number; email: string; mode: "email" | "google2fa" } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret("2fa"));
    return {
      uid: Number(payload.uid),
      email: String(payload.email || ""),
      mode: (payload.mode as "email" | "google2fa") || "email",
    };
  } catch {
    return null;
  }
}

export async function createSanctumApiToken(userId: number, name = "MedicsOnline"): Promise<string> {
  await connectDB();
  const plain = crypto.randomBytes(32).toString("hex");
  const hashed = crypto.createHash("sha256").update(plain).digest("hex");
  const now = new Date();
  const count = await PersonalAccessToken.countDocuments();
  const tokenId = count + 1 + Math.floor(Math.random() * 1000);
  await PersonalAccessToken.create({
    id: tokenId,
    tokenable_type: "App\\Models\\User",
    tokenable_id: userId,
    name,
    token: hashed,
    abilities: '["*"]',
    created_at: now,
    updated_at: now,
  });
  return `${tokenId}|${plain}`;
}

const HYDRATED_USER_TTL_MS = 45_000;
const ROLE_PERM_TTL_MS = 120_000;

const hydratedUserCache = new Map<number, { user: AuthSessionUser; expiresAt: number }>();
const hydratedUserInFlight = new Map<number, Promise<AuthSessionUser | null>>();
let rolesCache: { list: Array<{ id: number; name: string }>; expiresAt: number } | null = null;
let permissionsCache: { idToName: Map<number, string>; allNames: string[]; expiresAt: number } | null = null;
let rolePermsMapCache: { byRole: Map<number, number[]>; expiresAt: number } | null = null;

export function clearAuthCache(userId?: number): void {
  if (userId) {
    hydratedUserCache.delete(Number(userId));
    hydratedUserInFlight.delete(Number(userId));
  } else {
    hydratedUserCache.clear();
    hydratedUserInFlight.clear();
    rolesCache = null;
    permissionsCache = null;
    rolePermsMapCache = null;
  }
}

async function getRolesCached(): Promise<Array<{ id: number; name: string }>> {
  const now = Date.now();
  if (rolesCache && rolesCache.expiresAt > now) return rolesCache.list;
  const list = await Role.find({}).select("id name").lean<Array<{ id: number; name: string }>>();
  rolesCache = { list, expiresAt: now + ROLE_PERM_TTL_MS };
  return list;
}

async function getPermissionsCached(): Promise<{ idToName: Map<number, string>; allNames: string[] }> {
  const now = Date.now();
  if (permissionsCache && permissionsCache.expiresAt > now) return permissionsCache;
  const rows = await Permission.find({}).select("id name").lean<Array<{ id: number; name: string }>>();
  const idToName = new Map(rows.map((p) => [Number(p.id), p.name]));
  const allNames = rows.map((p) => p.name);
  permissionsCache = { idToName, allNames, expiresAt: now + ROLE_PERM_TTL_MS };
  return permissionsCache;
}

async function getRolePermsMapCached(): Promise<Map<number, number[]>> {
  const now = Date.now();
  if (rolePermsMapCache && rolePermsMapCache.expiresAt > now) return rolePermsMapCache.byRole;
  const rows = await RoleHasPermission.find({})
    .select("role_id permission_id")
    .lean<Array<{ role_id: number; permission_id: number }>>();
  const byRole = new Map<number, number[]>();
  for (const r of rows) {
    const rid = Number(r.role_id);
    const pid = Number(r.permission_id);
    let arr = byRole.get(rid);
    if (!arr) {
      arr = [];
      byRole.set(rid, arr);
    }
    arr.push(pid);
  }
  rolePermsMapCache = { byRole, expiresAt: now + ROLE_PERM_TTL_MS };
  return byRole;
}

export async function hydrateAuthUser(userId: number, forceRefresh = false): Promise<AuthSessionUser | null> {
  const now = Date.now();
  if (!forceRefresh) {
    const hit = hydratedUserCache.get(userId);
    if (hit && hit.expiresAt > now) {
      return hit.user;
    }
    const existing = hydratedUserInFlight.get(userId);
    if (existing) return existing;
  }

  const run = (async (): Promise<AuthSessionUser | null> => {
  await connectDB();
  const [user, modelRoles, directPerms, media, allRoles, permsDirectory, rolePermsMap] = await Promise.all([
    User.findOne({ id: userId, deleted_at: null })
      .select("id first_name last_name email mobile gender date_of_birth address pincode latitude longitude user_type status is_banned profile_image avatar email_verified_at")
      .lean<Record<string, unknown>>(),
    ModelHasRole.find({ model_id: userId }).select("role_id").lean<Array<{ role_id: number }>>(),
    ModelHasPermission.find({ model_id: userId }).select("permission_id").lean<Array<{ permission_id: number }>>(),
    Media.findOne({
      model_id: userId,
      model_type: { $in: ["User", "App\\Models\\User", "App\\Models\\UserProfile"] },
      collection_name: "profile_image",
    })
      .select("url")
      .sort({ id: -1 })
      .lean<{ url?: string }>(),
    getRolesCached(),
    getPermissionsCached(),
    getRolePermsMapCached(),
  ]);
  if (!user) return null;

  const roleIds = modelRoles.map((r) => Number(r.role_id));
  const roleById = new Map(allRoles.map((r) => [Number(r.id), r]));
  const roleByName = new Map(allRoles.map((r) => [r.name, r]));

  let roleDocs: Array<{ id: number; name: string }> = [];
  if (roleIds.length > 0) {
    roleDocs = roleIds.map((rid) => roleById.get(rid)).filter((r): r is { id: number; name: string } => Boolean(r));
  } else if (user.user_type) {
    const fallbackRole = roleByName.get(String(user.user_type));
    if (fallbackRole) roleDocs = [fallbackRole];
  }

  const roles = roleDocs.map((r) => r.name);
  if (roles.length === 0 && user.user_type) {
    roles.push(String(user.user_type));
  }

  let permissions: string[] = [];
  if (roles.includes("admin")) {
    permissions = permsDirectory.allNames;
  } else {
    const permIdSet = new Set<number>();
    const resolvedRoleIds = roleDocs.map((r) => Number(r.id));
    for (const rid of resolvedRoleIds) {
      const pIds = rolePermsMap.get(rid) || [];
      for (const pid of pIds) permIdSet.add(pid);
    }
    for (const dp of directPerms) permIdSet.add(Number(dp.permission_id));
    permissions = Array.from(permIdSet)
      .map((pid) => permsDirectory.idToName.get(pid))
      .filter((n): n is string => Boolean(n));
  }

  // Resolve profile image prioritizing latest Media entry, then user.profile_image, then user.avatar
  let profileImage = "/img/avatar/avatar.webp";
  const isDummyLegacy = (raw: unknown) =>
    !raw || /^\/?img\/avatar\/(male|female)\.webp$/i.test(String(raw).trim());

  if (media?.url && !isDummyLegacy(media.url)) {
    profileImage = resolvePublicAssetUrl(media.url, "/img/avatar/avatar.webp");
  } else if (typeof user.profile_image === "string" && !isDummyLegacy(user.profile_image)) {
    profileImage = resolvePublicAssetUrl(user.profile_image, "/img/avatar/avatar.webp");
  } else if (typeof user.avatar === "string" && !isDummyLegacy(user.avatar)) {
    profileImage = resolvePublicAssetUrl(user.avatar, "/img/avatar/avatar.webp");
  }

  const first = String(user.first_name || "");
  const last = String(user.last_name || "");

  const hydrated: AuthSessionUser = {
    id: Number(user.id),
    first_name: first,
    last_name: last,
    full_name: `${first} ${last}`.trim() || String(user.email || "User"),
    email: String(user.email || ""),
    mobile: user.mobile ? String(user.mobile) : null,
    gender: user.gender ? String(user.gender) : null,
    date_of_birth: user.date_of_birth ? String(user.date_of_birth) : null,
    address: user.address ? String(user.address) : null,
    pincode: user.pincode ? String(user.pincode) : null,
    latitude: user.latitude ? String(user.latitude) : null,
    longitude: user.longitude ? String(user.longitude) : null,
    user_type: String(user.user_type || roles[0] || "user"),
    status: Number(user.status ?? 1),
    is_banned: Number(user.is_banned ?? 0),
    profile_image: profileImage,
    roles,
    permissions,
    email_verified_at: user.email_verified_at ? String(user.email_verified_at) : null,
  };
  hydratedUserCache.set(userId, { user: hydrated, expiresAt: Date.now() + HYDRATED_USER_TTL_MS });
  return hydrated;
  })().finally(() => {
    hydratedUserInFlight.delete(userId);
  });

  if (!forceRefresh) {
    hydratedUserInFlight.set(userId, run);
  }
  return run;
}

export const getSessionUser = cache(async (): Promise<AuthSessionUser | null> => {
  try {
    // 1. Check Bearer token for API calls first
    const hdrs = await headers();
    const authHeader = hdrs.get("authorization");
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      const rawToken = authHeader.slice(7).trim();
      const pipeIdx = rawToken.indexOf("|");
      const plain = pipeIdx > -1 ? rawToken.slice(pipeIdx + 1) : rawToken;
      const hashed = crypto.createHash("sha256").update(plain).digest("hex");
      await connectDB();
      const pat = await PersonalAccessToken.findOne({ token: hashed }).lean<{
        tokenable_id: number;
      }>();
      if (pat?.tokenable_id) {
        return hydrateAuthUser(Number(pat.tokenable_id));
      }
      // Fallback: JWT API token
      try {
        const { payload } = await jwtVerify(rawToken, getSecret("api"));
        if (payload.uid) return hydrateAuthUser(Number(payload.uid));
      } catch {
        // ignore
      }
    }

    // 2. Check HTTP-only session cookie
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    for (const kind of ["admin", "user"] as const) {
      try {
        const { payload } = await jwtVerify(token, getSecret(kind));
        if (payload.uid) {
          return hydrateAuthUser(Number(payload.uid));
        }
      } catch {
        // try next secret
      }
    }
    return null;
  } catch {
    return null;
  }
});

export function getRoleDashboardPath(roles: string[], userType?: string): string {
  const roleSet = new Set([...roles, ...(userType ? [userType] : [])]);
  if (roleSet.has("admin") || roleSet.has("demo_admin")) return "/app";
  if (roleSet.has("vendor")) return "/app/vendor-dashboard";
  if (roleSet.has("doctor")) return "/app/doctor-dashboard";
  if (roleSet.has("receptionist")) return "/app/receptionist-dashboard";
  if (roleSet.has("pharma")) return "/app/pharma-dashboard";
  return "/";
}

export function hasRole(user: AuthSessionUser | null, allowed: string | string[]): boolean {
  if (!user) return false;
  const list = Array.isArray(allowed) ? allowed : [allowed];
  return list.some((r) => user.roles.includes(r) || user.user_type === r);
}

export function hasPermission(user: AuthSessionUser | null, perm: string | string[]): boolean {
  if (!user) return false;
  if (user.roles.includes("admin")) return true;
  const list = Array.isArray(perm) ? perm : [perm];
  return list.some((p) => user.permissions.includes(p));
}

export function setSessionCookie(response: NextResponse, token: string, remember = true): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: remember ? 60 * 60 * 24 * 30 : 60 * 60 * 24,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";

export type AuthGuard = "user" | "hospital" | "admin";

export const SESSION_COOKIES: Record<AuthGuard, string> = {
  user: "dh_user_session",
  hospital: "dh_hospital_session",
  admin: "dh_admin_session",
};

export interface SessionPayload {
  id: string;
  guard: AuthGuard;
  email: string;
  username: string;
  twoFactorPassed?: boolean;
  iat?: number;
  exp?: number;
}

function getSecret(guard: AuthGuard | "api"): Uint8Array {
  const secretStr =
    guard === "user"
      ? process.env.JWT_USER_SECRET || "dev-user-secret-change-me-32chars"
      : guard === "hospital"
      ? process.env.JWT_HOSPITAL_SECRET || "dev-hospital-secret-change-me-32"
      : guard === "admin"
      ? process.env.JWT_ADMIN_SECRET || "dev-admin-secret-change-me-32ch"
      : process.env.JWT_API_SECRET || "dev-api-secret-change-me-32chars";
  return new TextEncoder().encode(secretStr);
}

export async function createSessionToken(
  payload: Omit<SessionPayload, "iat" | "exp">,
  expiresIn = "7d"
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getSecret(payload.guard));
}

export async function verifySessionToken(
  token: string,
  guard: AuthGuard
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret(guard));
    if (payload.guard !== guard || typeof payload.id !== "string") return null;
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function createApiBearerToken(payload: {
  id: string;
  guard: "user" | "hospital";
  email: string;
  username: string;
}): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecret("api"));
}

export async function verifyApiBearerToken(
  req: NextRequest,
  expectedGuard?: "user" | "hospital"
): Promise<SessionPayload | null> {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  try {
    const { payload } = await jwtVerify(token, getSecret("api"));
    if (expectedGuard && payload.guard !== expectedGuard) return null;
    if (typeof payload.id !== "string") return null;
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function setSessionCookie(
  guard: AuthGuard,
  payload: Omit<SessionPayload, "iat" | "exp">
): Promise<string> {
  const token = await createSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIES[guard], token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return token;
}

export async function clearSessionCookie(guard: AuthGuard): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIES[guard]);
}

export async function getSession(
  guard: AuthGuard
): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIES[guard])?.value;
  if (!token) return null;
  return verifySessionToken(token, guard);
}

export async function getSessionFromRequest(
  req: NextRequest,
  guard: AuthGuard
): Promise<SessionPayload | null> {
  const token = req.cookies.get(SESSION_COOKIES[guard])?.value;
  if (!token) return null;
  return verifySessionToken(token, guard);
}

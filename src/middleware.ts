import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const COOKIE_NAMES = {
  user: "dh_user_session",
  hospital: "dh_hospital_session",
  admin: "dh_admin_session",
} as const;

async function getCookieSessionState(
  req: NextRequest,
  guard: "user" | "hospital" | "admin"
): Promise<{ valid: boolean; twoFactorPassed: boolean }> {
  const token = req.cookies.get(COOKIE_NAMES[guard])?.value;
  if (!token) return { valid: false, twoFactorPassed: false };
  const secret =
    guard === "user"
      ? process.env.JWT_USER_SECRET || "dev-user-secret-change-me-32chars"
      : guard === "hospital"
      ? process.env.JWT_HOSPITAL_SECRET || "dev-hospital-secret-change-me-32"
      : process.env.JWT_ADMIN_SECRET || "dev-admin-secret-change-me-32ch";
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    const valid = payload.guard === guard && typeof payload.id === "string";
    return { valid, twoFactorPassed: payload.twoFactorPassed !== false };
  } catch {
    return { valid: false, twoFactorPassed: false };
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Backwards-compatible aliases for Laravel routes
  if (pathname === "/user/prefix" || pathname.startsWith("/user/prefix/")) {
    const url = req.nextUrl.clone();
    url.pathname = pathname.replace("/user/prefix", "/user/support-ticket");
    return NextResponse.redirect(url);
  }
  if (pathname === "/user/find/doctor") {
    const url = req.nextUrl.clone();
    url.pathname = "/user/find-doctor";
    return NextResponse.redirect(url);
  }
  if (pathname === "/hospitals/booking-request/home/service") {
    const url = req.nextUrl.clone();
    url.pathname = "/hospitals/home-service-request";
    return NextResponse.redirect(url);
  }
  const searchAliasMap: Record<string, string> = {
    "/search/doctor": "/find-doctor",
    "/search/package": "/health-package",
    "/search/investigation": "/investigation",
    "/search/branch": "/branch",
  };
  if (searchAliasMap[pathname]) {
    const url = req.nextUrl.clone();
    url.pathname = searchAliasMap[pathname];
    return NextResponse.redirect(url);
  }

  // Redirect bare /admin and /hospitals to their login pages when unauthenticated
  if (pathname === "/admin") {
    const s = await getCookieSessionState(req, "admin");
    return NextResponse.redirect(
      new URL(
        !s.valid ? "/admin/login" : !s.twoFactorPassed ? "/admin/authorize/google-2fa" : "/admin/dashboard",
        req.url
      )
    );
  }
  if (pathname === "/hospitals") {
    const s = await getCookieSessionState(req, "hospital");
    return NextResponse.redirect(
      new URL(
        !s.valid ? "/hospitals/login" : !s.twoFactorPassed ? "/hospitals/authorize/google-2fa" : "/hospitals/dashboard",
        req.url
      )
    );
  }

  // Protect /user/* portal routes
  if (pathname.startsWith("/user/")) {
    const s = await getCookieSessionState(req, "user");
    if (!s.valid) {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (!s.twoFactorPassed) {
      return NextResponse.redirect(new URL("/authorize/google-2fa", req.url));
    }
  }

  // Protect booking routes requiring patient login
  if (
    pathname.startsWith("/get-service/") ||
    pathname.startsWith("/preview/") ||
    pathname === "/home-service" ||
    pathname.startsWith("/service/preview/")
  ) {
    const s = await getCookieSessionState(req, "user");
    if (!s.valid) {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (!s.twoFactorPassed) {
      return NextResponse.redirect(new URL("/authorize/google-2fa", req.url));
    }
  }

  // Protect /hospitals/* portal routes (excluding auth/password/authorize pages)
  if (
    pathname.startsWith("/hospitals/") &&
    !pathname.startsWith("/hospitals/login") &&
    !pathname.startsWith("/hospitals/register") &&
    !pathname.startsWith("/hospitals/password") &&
    !pathname.startsWith("/hospitals/authorize")
  ) {
    const s = await getCookieSessionState(req, "hospital");
    if (!s.valid) {
      const loginUrl = new URL("/hospitals/login", req.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (!s.twoFactorPassed) {
      return NextResponse.redirect(new URL("/hospitals/authorize/google-2fa", req.url));
    }
  }

  // Protect /admin/* panel routes (excluding auth/password/authorize pages)
  if (
    pathname.startsWith("/admin/") &&
    !pathname.startsWith("/admin/login") &&
    !pathname.startsWith("/admin/password") &&
    !pathname.startsWith("/admin/authorize")
  ) {
    const s = await getCookieSessionState(req, "admin");
    if (!s.valid) {
      return NextResponse.redirect(new URL("/admin/login", req.url));
    }
    if (!s.twoFactorPassed) {
      return NextResponse.redirect(new URL("/admin/authorize/google-2fa", req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/user/:path*",
    "/hospitals",
    "/hospitals/:path*",
    "/admin",
    "/admin/:path*",
    "/get-service/:path*",
    "/preview/:path*",
    "/home-service",
    "/service/preview/:path*",
    "/search/:path*",
  ],
};

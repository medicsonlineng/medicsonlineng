import { NextRequest, NextResponse } from "next/server";

const PROTECTED_PATIENT_PATHS = [
  "/patient-dashboard",
  "/appointment-list",
  "/appointment-details",
  "/encounter-list",
  "/medicine-list",
  "/wallet-history",
  "/manage-profile",
  "/edit-profile",
  "/account-setting",
  "/user-notifications",
  "/incidence",
  "/booking",
];

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const fullTarget = `${pathname}${search || ""}`;
  const hasSession = Boolean(request.cookies.get("medicsonline_session")?.value);

  // Protect backend /app/* routes -> redirect unauthenticated to /admin/login
  if (pathname === "/app" || pathname.startsWith("/app/")) {
    if (!hasSession) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("redirect", fullTarget);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Protect patient portal routes -> redirect unauthenticated to /login
  if (PROTECTED_PATIENT_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (!hasSession) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", fullTarget);
      return NextResponse.redirect(loginUrl);
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    "/app/:path*",
    "/patient-dashboard",
    "/appointment-list",
    "/appointment-details/:path*",
    "/encounter-list",
    "/medicine-list",
    "/wallet-history",
    "/manage-profile",
    "/edit-profile",
    "/account-setting",
    "/user-notifications",
    "/incidence",
    "/booking/:path*",
  ],
};

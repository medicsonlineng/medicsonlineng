import { NextRequest, NextResponse } from "next/server";
import { LOCALE_COOKIE_NAME } from "@/lib/auth";
import { normalizeLocale } from "@/lib/i18n";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ locale: string }> }
) {
  const { locale } = await context.params;
  const valid = normalizeLocale(locale);
  const referer = request.headers.get("referer") || "/";
  const res = NextResponse.redirect(referer);
  res.cookies.set(LOCALE_COOKIE_NAME, valid, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  return res;
}

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ locale: string }> }
) {
  const { locale } = await context.params;
  const valid = normalizeLocale(locale);
  const res = NextResponse.json({ status: true, locale: valid });
  res.cookies.set(LOCALE_COOKIE_NAME, valid, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  return res;
}

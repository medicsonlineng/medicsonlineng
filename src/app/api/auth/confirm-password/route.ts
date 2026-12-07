import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, verifyPassword, PASSWORD_CONFIRMED_COOKIE } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { User } from "@/models";

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ status: false, message: "Unauthenticated." }, { status: 401 });
  }
  const { password } = await request.json();
  await connectDB();
  const user = await User.findOne({ id: session.id }).lean<{ password?: string }>();
  const ok = await verifyPassword(String(password || ""), user?.password);
  if (!ok) {
    return NextResponse.json({ status: false, message: "The provided password is incorrect." }, { status: 422 });
  }
  const res = NextResponse.json({ status: true, message: "Password confirmed." });
  res.cookies.set(PASSWORD_CONFIRMED_COOKIE, String(Date.now()), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 3,
  });
  return res;
}

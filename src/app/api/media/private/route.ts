import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getSignedPrivateUrl } from "@/lib/r2";

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  }
  const key = request.nextUrl.searchParams.get("key");
  if (!key) {
    return NextResponse.json({ status: false, message: "Missing key" }, { status: 400 });
  }
  const signed = await getSignedPrivateUrl(key, 900);
  return NextResponse.redirect(signed);
}

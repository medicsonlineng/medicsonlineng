import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url") || "";
  const allowedBase = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");

  if (!url) {
    return NextResponse.json({ status: false, message: "Missing url" }, { status: 400 });
  }
  if (!allowedBase || !url.startsWith(`${allowedBase}/`)) {
    return NextResponse.json({ status: false, message: "Forbidden image origin" }, { status: 403 });
  }

  try {
    const upstream = await fetch(url);
    if (!upstream.ok) {
      return NextResponse.json({ status: false, message: "Upstream image not found" }, { status: 404 });
    }
    const contentType = upstream.headers.get("content-type") || "image/png";
    const buf = await upstream.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ status: false, message: "Failed to proxy image" }, { status: 502 });
  }
}

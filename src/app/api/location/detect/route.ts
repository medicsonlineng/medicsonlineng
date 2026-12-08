import { NextRequest, NextResponse } from "next/server";
import { isValidCoordPair } from "@/lib/geo-cookie";

export const dynamic = "force-dynamic";

function safeDecode(val: string | null): string {
  if (!val) return "";
  try {
    return decodeURIComponent(val).trim();
  } catch {
    return val.trim();
  }
}

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, "").trim();
  if (!clean) return true;
  if (clean === "127.0.0.1" || clean === "::1" || clean === "localhost") return true;
  if (clean.startsWith("10.") || clean.startsWith("192.168.")) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(clean)) return true;
  if (clean.startsWith("fc") || clean.startsWith("fd") || clean.startsWith("fe80")) return true;
  return false;
}

function extractClientIp(req: NextRequest): string {
  const candidates = [
    req.headers.get("cf-connecting-ip"),
    req.headers.get("x-real-ip"),
    ...(req.headers.get("x-forwarded-for")?.split(",") || []),
  ];
  for (const raw of candidates) {
    const ip = String(raw || "").trim();
    if (ip && !isPrivateIp(ip)) return ip;
  }
  return "";
}

/**
 * GET /api/location/detect
 * Passive, per-request location detection using Edge headers (Vercel/Cloudflare)
 * or client IP lookup (for browser sessions where permission is denied or not yet granted).
 * Never caches across different users.
 */
export async function GET(request: NextRequest) {
  const noStoreHeaders = {
    "Cache-Control": "no-store, no-cache, must-revalidate",
  };

  // 1) CDN/Edge geolocation headers (zero external call, specific to this user's IP)
  const hLat = request.headers.get("x-vercel-ip-latitude") || request.headers.get("cf-iplatitude");
  const hLng = request.headers.get("x-vercel-ip-longitude") || request.headers.get("cf-iplongitude");
  if (hLat && hLng && isValidCoordPair(hLat, hLng)) {
    const city = safeDecode(request.headers.get("x-vercel-ip-city") || request.headers.get("cf-ipcity"));
    const state = safeDecode(
      request.headers.get("x-vercel-ip-country-region") || request.headers.get("cf-region")
    );
    const country = safeDecode(
      request.headers.get("x-vercel-ip-country") || request.headers.get("cf-ipcountry")
    );
    const label = [city, state, country].filter(Boolean).join(", ");
    return NextResponse.json(
      {
        status: true,
        source: "edge",
        lat: Number(hLat),
        lng: Number(hLng),
        city,
        state,
        country,
        label,
      },
      { headers: noStoreHeaders }
    );
  }

  // 2) Client public IP geolocation fallback (respecting strict short timeout)
  const clientIp = extractClientIp(request);
  const endpoint = clientIp ? `https://ipwho.is/${encodeURIComponent(clientIp)}` : "https://ipwho.is/";

  try {
    const res = await fetch(endpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
        region?: string;
        country?: string;
      };
      if (data.success && isValidCoordPair(data.latitude, data.longitude)) {
        const city = String(data.city || "").trim();
        const state = String(data.region || "").trim();
        const country = String(data.country || "").trim();
        const label = [city, state, country].filter(Boolean).join(", ");
        return NextResponse.json(
          {
            status: true,
            source: "ip",
            lat: Number(data.latitude),
            lng: Number(data.longitude),
            city,
            state,
            country,
            label,
          },
          { headers: noStoreHeaders }
        );
      }
    }
  } catch {
    // Gracefully fall back if offline / timeout
  }

  return NextResponse.json({ status: false, source: "none" }, { headers: noStoreHeaders });
}


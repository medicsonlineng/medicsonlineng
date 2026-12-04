import { NextRequest, NextResponse } from "next/server";
import {
  apiError,
  getAuthenticatedAdmin,
  getAuthenticatedHospital,
  getAuthenticatedUser,
} from "@/lib/auth/helpers";
import { getBeamsClient, makePusherBeamsUserId } from "@/lib/realtime/pusher";

export async function GET(req: NextRequest) {
  const roleParam = req.nextUrl.searchParams.get("role");
  const role: "admin" | "hospital" | "user" =
    roleParam === "admin" ? "admin" : roleParam === "hospital" ? "hospital" : "user";

  const actor =
    role === "admin"
      ? await getAuthenticatedAdmin(req)
      : role === "hospital"
      ? await getAuthenticatedHospital(req)
      : await getAuthenticatedUser(req);

  if (!actor) return apiError("Unauthenticated", null, 401);

  const client = await getBeamsClient(role === "hospital" ? "hospital" : role === "user" ? "user" : "any");
  if (!client) return apiError("Pusher Beams is not configured.", null, 400);

  const userId = makePusherBeamsUserId(
    role,
    actor._id.toString(),
    process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin
  );
  const requestedUserId = req.nextUrl.searchParams.get("user_id");
  if (requestedUserId && requestedUserId !== userId) {
    return apiError("Inconsistent Pusher Beams user ID.", null, 403);
  }
  const beamsToken = client.generateToken(userId);
  return NextResponse.json(beamsToken);
}

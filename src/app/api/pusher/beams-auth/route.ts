import { NextRequest, NextResponse } from "next/server";
import {
  apiError,
  getAuthenticatedAdmin,
  getAuthenticatedUser,
} from "@/lib/auth/helpers";
import { getBeamsClient, makePusherBeamsUserId } from "@/lib/realtime/pusher";

export async function GET(req: NextRequest) {
  const role = req.nextUrl.searchParams.get("role") === "admin" ? "admin" : "user";
  const actor =
    role === "admin"
      ? await getAuthenticatedAdmin(req)
      : await getAuthenticatedUser(req);
  if (!actor) return apiError("Unauthenticated", null, 401);

  const client = await getBeamsClient();
  if (!client) return apiError("Pusher Beams is not configured.", null, 400);

  const userId = makePusherBeamsUserId(role, actor._id.toString());
  const requestedUserId = req.nextUrl.searchParams.get("user_id");
  if (requestedUserId && requestedUserId !== userId) {
    return apiError("Inconsistent Pusher Beams user ID.", null, 403);
  }
  const beamsToken = client.generateToken(userId);
  return NextResponse.json(beamsToken);
}

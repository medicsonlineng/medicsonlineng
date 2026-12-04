import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { Hospital, User, UserSupportChat, UserSupportTicket } from "@/lib/models";
import { getAuthenticatedAdmin } from "@/lib/auth/helpers";
import { getBasicSettings } from "@/lib/data/site-data";
import { extractPublicPusherConfig } from "@/lib/realtime/pusher";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import SupportChatClient from "@/components/shared/SupportChatClient";

export const dynamic = "force-dynamic";

export default async function AdminSupportConversationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) redirect("/admin/login");
  const { token } = await params;

  await connectDB();
  const ticket = await UserSupportTicket.findOne({ token }).lean();
  if (!ticket) notFound();

  const [chats, settings, userDoc, hospitalDoc] = await Promise.all([
    UserSupportChat.find({ user_support_ticket_id: ticket._id }).sort({ createdAt: 1 }).lean(),
    getBasicSettings(),
    ticket.user_id ? User.findById(ticket.user_id).select("image").lean() : Promise.resolve(null),
    ticket.hospital_id ? Hospital.findById(ticket.hospital_id).select("image").lean() : Promise.resolve(null),
  ]);

  const { pusherKey, pusherCluster } = extractPublicPusherConfig(settings);
  const subjectAvatar = ticket.hospital_id
    ? getPublicAssetUrl(hospitalDoc?.image, "hospital-profile")
    : getPublicAssetUrl(userDoc?.image, "user-profile");
  const ownAvatar = getPublicAssetUrl(admin.image, "admin-profile");

  return (
    <SupportChatClient
      role="admin"
      initialTicket={JSON.parse(JSON.stringify(ticket))}
      initialChats={JSON.parse(JSON.stringify(chats))}
      pusherKey={pusherKey}
      pusherCluster={pusherCluster}
      subjectAvatar={subjectAvatar}
      ownAvatar={ownAvatar}
    />
  );
}

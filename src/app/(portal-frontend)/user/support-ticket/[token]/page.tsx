import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { UserSupportChat, UserSupportTicket } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { getBasicSettings } from "@/lib/data/site-data";
import { extractPublicPusherConfig } from "@/lib/realtime/pusher";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import SupportChatClient from "@/components/shared/SupportChatClient";

export const dynamic = "force-dynamic";

export default async function UserSupportConversationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const { token } = await params;

  await connectDB();
  const ticket = await UserSupportTicket.findOne({ token, user_id: user._id }).lean();
  if (!ticket) notFound();

  const [chats, settings] = await Promise.all([
    UserSupportChat.find({ user_support_ticket_id: ticket._id }).sort({ createdAt: 1 }).lean(),
    getBasicSettings(),
  ]);
  const { pusherKey, pusherCluster } = extractPublicPusherConfig(settings);

  return (
    <SupportChatClient
      role="user"
      initialTicket={JSON.parse(JSON.stringify(ticket))}
      initialChats={JSON.parse(JSON.stringify(chats))}
      pusherKey={pusherKey}
      pusherCluster={pusherCluster}
      ownAvatar={getPublicAssetUrl(user.image, "user-profile")}
      subjectAvatar={getPublicAssetUrl(settings.site_fav, "image-assets")}
    />
  );
}

import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { UserSupportChat, UserSupportTicket } from "@/lib/models";
import { getAuthenticatedHospital } from "@/lib/auth/helpers";
import { getBasicSettings } from "@/lib/data/site-data";
import SupportChatClient from "@/components/shared/SupportChatClient";

export const dynamic = "force-dynamic";

export default async function HospitalSupportConversationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const hospital = await getAuthenticatedHospital();
  if (!hospital) redirect("/hospitals/login");
  const { token } = await params;

  await connectDB();
  const ticket = await UserSupportTicket.findOne({
    token,
    hospital_id: hospital._id,
  }).lean();
  if (!ticket) notFound();

  const [chats, settings] = await Promise.all([
    UserSupportChat.find({ user_support_ticket_id: ticket._id }).sort({ createdAt: 1 }).lean(),
    getBasicSettings(),
  ]);

  return (
    <SupportChatClient
      role="hospital"
      initialTicket={JSON.parse(JSON.stringify(ticket))}
      initialChats={JSON.parse(JSON.stringify(chats))}
      pusherKey={settings.broadcast_config?.primary_key}
      pusherCluster={settings.broadcast_config?.cluster}
    />
  );
}

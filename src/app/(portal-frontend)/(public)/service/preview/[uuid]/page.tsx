import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { BookingTempData } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { getDefaultCurrency } from "@/lib/data/site-data";
import HomeServicePreviewClient from "./HomeServicePreviewClient";

export const dynamic = "force-dynamic";

export default async function HomeServicePreviewPage({
  params,
}: {
  params: Promise<{ uuid: string }>;
}) {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");

  const { uuid } = await params;
  await connectDB();
  const temp = await BookingTempData.findOne({ uuid, user_id: user._id }).lean();
  if (!temp) notFound();

  const cur = await getDefaultCurrency();
  const d = temp.data as Record<string, unknown>;
  const invs = (d.investigations as Array<{ name: string }>) || [];

  return (
    <HomeServicePreviewClient
      uuid={uuid}
      rows={[
        ["Hospital Name", String(d.hospital_name || "")],
        ["Schedule Date", String(d.date || "")],
        ["Shift", String(d.shift || "")],
        ["Time", String(d.time || "")],
        ["Patient Name", String(d.name || "")],
        ["Age / Gender", `${String(d.age || "")} ${String(d.age_type || "")} / ${String(d.gender || "")}`],
        ["Mobile", String(d.number || "")],
        ["Email", String(d.email || user.email)],
        ["Address", String(d.address || "")],
        ["Services", invs.map((i) => i.name).join(", ")],
        ["Total Fees (Cash on Visit)", `${Number(d.price || 0).toFixed(2)} ${cur.code}`],
      ]}
    />
  );
}

import { redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { BookingTempData } from "@/lib/models";
import { getAuthenticatedUser } from "@/lib/auth/helpers";
import { getDefaultCurrency } from "@/lib/data/site-data";
import { GlobalConst } from "@/lib/constants";
import { getTranslator } from "@/lib/i18n";
import HomeServicePreviewClient from "./HomeServicePreviewClient";

export const dynamic = "force-dynamic";

export default async function HomeServicePreviewPage({
  params,
}: {
  params: Promise<{ uuid: string }>;
}) {
  const { uuid } = await params;
  const user = await getAuthenticatedUser();
  if (!user) redirect(`/login?redirect=${encodeURIComponent(`/service/preview/${uuid}`)}`);

  await connectDB();
  const temp = await BookingTempData.findOne({ uuid, user_id: user._id }).lean();
  if (
    !temp ||
    Date.now() - new Date(temp.createdAt).getTime() > GlobalConst.BOOKING_EXP_SEC * 1000
  ) {
    redirect("/home-service");
  }

  const [cur, { t }] = await Promise.all([getDefaultCurrency(), getTranslator()]);
  const d = temp.data as Record<string, unknown>;
  const invs = (d.investigations as Array<{ name: string }>) || [];

  return (
    <HomeServicePreviewClient
      uuid={uuid}
      rows={[
        [t("Hospital Name"), String(d.hospital_name || "")],
        [t("Schedule Date"), String(d.date || "")],
        [t("Shift"), String(d.shift || "")],
        [t("Time"), String(d.time || "")],
        [t("Patient Name"), String(d.name || "")],
        [t("Patient Age"), `${String(d.age || "")} ${String(d.age_type || "")}`.trim()],
        [t("Patient Gender"), String(d.gender || "")],
        [t("Mobile"), String(d.number || "")],
        [t("Email"), String(d.email || user.email)],
        [t("Address"), String(d.address || "")],
        [t("Services"), invs.map((i) => i.name).join(", ")],
        [t("Total Fees (Cash on Visit)"), `${Number(d.price || 0).toFixed(2)} ${cur.code}`],
      ]}
    />
  );
}

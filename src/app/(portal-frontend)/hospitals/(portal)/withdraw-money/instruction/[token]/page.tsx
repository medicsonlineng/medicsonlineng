import { notFound, redirect } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { PaymentGateway, TemporaryData } from "@/lib/models";
import { getAuthenticatedHospital } from "@/lib/auth/helpers";
import WithdrawInstructionClient from "./WithdrawInstructionClient";

export const dynamic = "force-dynamic";

export default async function WithdrawInstructionPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const hospital = await getAuthenticatedHospital();
  if (!hospital) redirect("/hospitals/login");
  const { token } = await params;

  await connectDB();
  const temp = await TemporaryData.findOne({ identifier: token }).lean();
  if (!temp) notFound();
  const td = temp.data as Record<string, unknown>;
  const gw = await PaymentGateway.findById(td.gateway_id).lean();
  if (!gw) notFound();

  return (
    <WithdrawInstructionClient
      token={token}
      gatewayName={gw.name}
      instructionsHtml={gw.desc || ""}
      fields={JSON.parse(JSON.stringify(gw.input_fields || []))}
    />
  );
}

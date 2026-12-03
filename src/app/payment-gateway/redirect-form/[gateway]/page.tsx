import { connectDB } from "@/lib/db/mongoose";
import { TemporaryData } from "@/lib/models";
import AutoSubmitForm from "./AutoSubmitForm";

export const dynamic = "force-dynamic";

export default async function RedirectFormPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  await connectDB();
  const temp = token ? await TemporaryData.findOne({ identifier: token }).lean() : null;
  const resp = (temp?.data as { response?: { action_url?: string; method?: string; fields?: Record<string, string> } } | undefined)?.response;

  if (!resp?.action_url) {
    return (
      <div className="container py-5 text-center">
        <h4>Payment session expired or invalid.</h4>
      </div>
    );
  }

  return (
    <AutoSubmitForm
      actionUrl={resp.action_url}
      method={resp.method || "POST"}
      fields={resp.fields || {}}
    />
  );
}

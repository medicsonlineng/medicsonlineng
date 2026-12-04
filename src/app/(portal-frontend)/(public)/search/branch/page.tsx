import { redirect } from "next/navigation";

export default async function SearchBranchRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === "string" && v) qs.set(k, v);
  }
  const s = qs.toString();
  redirect(s ? `/branch?${s}` : "/branch");
}

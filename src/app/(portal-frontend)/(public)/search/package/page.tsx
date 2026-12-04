import { redirect } from "next/navigation";

export default async function SearchPackageRedirect({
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
  redirect(s ? `/health-package?${s}` : "/health-package");
}

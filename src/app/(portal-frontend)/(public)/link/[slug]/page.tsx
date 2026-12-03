import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { UsefulLink } from "@/lib/models";
import { getActiveLocale, resolveLangField } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function UsefulLinkPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const locale = await getActiveLocale();
  await connectDB();
  let link = await UsefulLink.findOne({ slug, status: true }).lean();
  if (!link && (slug === "terms-condition" || slug === "terms-and-conditions")) {
    link = await UsefulLink.findOne({ slug: "privacy-policy", status: true }).lean();
  }
  if (!link) notFound();

  const title = resolveLangField(link.title, "title", locale.code);
  const content = resolveLangField(link.content, "content", locale.code);

  return (
    <section className="contact-section ptb-120">
      <div className="container">
        <h2 className="title mb-4">{title}</h2>
        <div dangerouslySetInnerHTML={{ __html: content }} />
      </div>
    </section>
  );
}

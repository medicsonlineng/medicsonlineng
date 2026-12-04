import Link from "next/link";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { UsefulLink } from "@/lib/models";
import { DEFAULT_USEFUL_LINKS } from "@/lib/data/defaults";
import { getBasicSettings } from "@/lib/data/site-data";
import { getTranslator, resolveLangField } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function UsefulLinkPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resolvedSlug =
    slug === "terms-condition" || slug === "terms-and-conditions"
      ? "privacy-policy"
      : slug;

  const [{ locale, t }, settings] = await Promise.all([
    getTranslator(),
    getBasicSettings(),
  ]);

  let linkDoc: {
    slug: string;
    title: unknown;
    content: unknown;
    status?: boolean;
  } | null = null;
  let hasAnyDbLinks = false;

  try {
    await connectDB();
    hasAnyDbLinks = (await UsefulLink.countDocuments()) > 0;
    linkDoc = await UsefulLink.findOne({ slug: resolvedSlug }).lean();
  } catch {
    // Graceful fallback to bundled defaults when DB is unreachable
  }

  if (linkDoc) {
    if (!linkDoc.status) notFound();
  } else if (hasAnyDbLinks) {
    notFound();
  }

  const fallbackDoc = !linkDoc
    ? DEFAULT_USEFUL_LINKS.find((d) => d.slug === resolvedSlug) || null
    : null;
  if (!linkDoc && !fallbackDoc) notFound();

  const title = linkDoc
    ? resolveLangField(linkDoc.title, "title", locale.code) || resolvedSlug
    : resolveLangField(fallbackDoc?.title, "title", locale.code) || resolvedSlug;

  const content = linkDoc
    ? resolveLangField(linkDoc.content, "content", locale.code)
    : resolveLangField(fallbackDoc?.content, "content", locale.code);

  if (!content) notFound();

  return (
    <section className="contact-section ptb-120">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-lg-10">
            <div className="bg-white rounded-4 shadow-sm p-4 p-md-5 border">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 border-bottom pb-3 mb-4">
                <div>
                  <span className="text--base fw-semibold small text-uppercase">
                    {settings.site_name}
                  </span>
                  <h2 className="title mt-1 mb-0">{title}</h2>
                </div>
                <div className="d-flex flex-wrap gap-2">
                  <Link href="/" className="btn btn-sm btn-outline-secondary">
                    {t("Back to Home")}
                  </Link>
                  <Link href="/contact" className="btn btn-sm btn--base">
                    {t("Contact Us")}
                  </Link>
                </div>
              </div>

              <div
                className="policy-content"
                dangerouslySetInnerHTML={{ __html: content }}
              />
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .policy-content {
          color: #334155;
          font-size: 15px;
          line-height: 1.8;
        }
        .policy-content h3,
        .policy-content h4 {
          color: #0f172a;
          font-weight: 700;
          margin-top: 1.75rem;
          margin-bottom: 0.75rem;
        }
        .policy-content h4 {
          font-size: 18px;
        }
        .policy-content p {
          margin-bottom: 1rem;
        }
        .policy-content ul {
          list-style-type: disc;
          padding-inline-start: 1.5rem;
          margin-bottom: 1.25rem;
        }
        .policy-content ol {
          list-style-type: decimal;
          padding-inline-start: 1.5rem;
          margin-bottom: 1.25rem;
        }
        .policy-content li {
          margin-bottom: 0.5rem;
        }
        .policy-content a {
          color: var(--primary-color, #637DFE);
          text-decoration: underline;
          font-weight: 500;
        }
      `}</style>
    </section>
  );
}

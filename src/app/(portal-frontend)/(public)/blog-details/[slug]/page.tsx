import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicBlogCatalog } from "@/lib/data/site-data";
import { getTranslator, resolveLangField } from "@/lib/i18n";

export const dynamic = "force-dynamic";

function truncateWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return `${words.slice(0, maxWords).join(" ")}...`;
}

function formatMonthDayYear(dateInput: Date | string): string {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = String(d.getDate()).padStart(2, "0");
  return `${months[d.getMonth()]} ${day}, ${d.getFullYear()}`;
}

export default async function BlogDetailsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, { locale, t }, catalog] = await Promise.all([
    params,
    getTranslator(),
    getPublicBlogCatalog(),
  ]);
  const lang = locale.code;

  const post = catalog.blogs.find((b) => b.slug === slug);
  if (!post) notFound();

  const langObj = (post.data?.language || {}) as Record<
    string,
    { title?: string; description?: string; tags?: string[] }
  >;
  const langNode = langObj[lang] || langObj.en;
  const postData = {
    title: resolveLangField(post.data, "title", lang),
    htmlDesc: resolveLangField(post.data, "description", lang),
    tags: Array.isArray(langNode?.tags) ? langNode.tags : [],
    imageUrl: post.imageUrl,
  };

  const countByCat = new Map<string, number>();
  for (const b of catalog.blogs) {
    if (b.category_id) countByCat.set(b.category_id, (countByCat.get(b.category_id) || 0) + 1);
  }

  const categoryList = catalog.categories.map((cat) => ({
    slug: cat.slug,
    name: resolveLangField(cat.name, "name", lang),
    blogCount: countByCat.get(cat._id) || 0,
  }));

  const recentList = catalog.blogs.slice(0, 5).map((r) => ({
    slug: r.slug,
    shortTitle: truncateWords(resolveLangField(r.data, "title", lang), 5),
    imageUrl: r.imageUrl,
    date: formatMonthDayYear(r.createdAt as string),
  }));

  return (
    <section className="blog-section blog-details-section pt-80 pb-60">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-xl-8 col-lg-8">
            <div className="blog-item">
              <div className="blog-thumb">
                <img src={postData.imageUrl} alt="blog" />
              </div>
              <div className="blog-content pt-4">
                <h3 className="title">{postData.title}</h3>
                <div dangerouslySetInnerHTML={{ __html: postData.htmlDesc }} />
                <div className="blog-tag-wrapper">
                  <span>{t("Tags")}:</span>
                  <ul className="blog-footer-tag">
                    {postData.tags.map((item) => (
                      <li key={item}>
                        <a href="#tags">{item}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <div className="col-xl-4 col-lg-5 mb-30">
            <div className="blog-sidebar">
              <div className="widget-box mb-30">
                <h4 className="widget-title">{t("Categories")}</h4>
                <div className="category-widget-box">
                  <ul className="category-list">
                    {categoryList.map((item) => (
                      <li key={item.slug}>
                        <Link href={`/blog-category/${item.slug}`}>
                          {item.name}
                          <span>{item.blogCount}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="widget-box mb-30">
                <h4 className="widget-title">{t("Recent Posts")}</h4>
                <div className="popular-widget-box">
                  {recentList.map((item) => (
                    <div
                      key={item.slug}
                      className="single-popular-item d-flex flex-wrap align-items-center"
                    >
                      <div className="popular-item-thumb">
                        <Link href={`/blog-details/${item.slug}`}>
                          <img src={item.imageUrl} alt="blog" />
                        </Link>
                      </div>
                      <div className="popular-item-content">
                        <span className="date">{item.date}</span>
                        <h6 className="title">
                          <Link href={`/blog-details/${item.slug}`}>{item.shortTitle}</Link>
                        </h6>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

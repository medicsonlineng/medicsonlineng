import Link from "next/link";
import { connectDB } from "@/lib/db/mongoose";
import { Blog } from "@/lib/models";
import { getSiteSection } from "@/lib/data/site-data";
import { DEFAULT_BLOGS } from "@/lib/data/defaults";
import { getTranslator, resolveLangField } from "@/lib/i18n";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { SiteSectionConst } from "@/lib/constants";

export const dynamic = "force-dynamic";

function truncateWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return `${words.slice(0, maxWords).join(" ")}...`;
}

function formatDayMonthYear(dateInput: Date | string): string {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  const day = String(d.getDate()).padStart(2, "0");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${day}-${months[d.getMonth()]}-${d.getFullYear()}`;
}

export default async function BlogListPage() {
  const [{ locale, t }, blogSec] = await Promise.all([
    getTranslator(),
    getSiteSection(SiteSectionConst.BLOG_SECTION),
  ]);
  const lang = locale.code;

  let posts: Array<{
    slug: string;
    shortTitle: string;
    excerpt: string;
    imageUrl: string;
    date: string;
  }> = [];

  let hasDbBlogs = false;
  try {
    await connectDB();
    const docs = await Blog.find({ status: true })
      .select("slug data.image data.language createdAt")
      .sort({ createdAt: -1 })
      .lean();
    if (docs.length > 0) {
      hasDbBlogs = true;
      posts = docs.map((b) => {
        const title = resolveLangField(b.data, "title", lang);
        const rawDesc = resolveLangField(b.data, "description", lang).replace(/<[^>]+>/g, " ");
        return {
          slug: b.slug,
          shortTitle: truncateWords(title, 5),
          excerpt: truncateWords(rawDesc, 10),
          imageUrl: getPublicAssetUrl(b.data?.image, "site-section"),
          date: formatDayMonthYear(b.createdAt),
        };
      });
    } else {
      hasDbBlogs = (await Blog.countDocuments()) > 0;
    }
  } catch {
    // Fall back to seeded default blogs below
  }

  if (!hasDbBlogs && posts.length === 0) {
    posts = DEFAULT_BLOGS.map((b) => {
      const title = resolveLangField(b.data, "title", lang);
      const rawDesc = resolveLangField(b.data, "description", lang).replace(/<[^>]+>/g, " ");
      return {
        slug: b.slug,
        shortTitle: truncateWords(title, 5),
        excerpt: truncateWords(rawDesc, 10),
        imageUrl: getPublicAssetUrl(b.data.image, "site-section"),
        date: formatDayMonthYear(b.createdAt),
      };
    });
  }

  return (
    <section className="blog-section ptb-60">
      <div className="container">
        <div className="section-tag pb-20">
          <span>
            <i className="las la-heart" /> {resolveLangField(blogSec, "title", lang) || t("Blog")}
          </span>
          <div className="row">
            <div className="col-xl-10 col-lg-12">
              <div className="section-title">
                <h2 className="title">
                  {resolveLangField(blogSec, "heading", lang) || t("Healthcare Insights & Guides")}
                </h2>
              </div>
            </div>
          </div>
        </div>

        {posts.map((post) => (
          <div key={post.slug} className="blog-area pt-40">
            <div className="blog-item mb-30">
              <div className="row">
                <div className="col-lg-4 col-md-4">
                  <div className="blog-img">
                    <img src={post.imageUrl} alt="img" />
                  </div>
                </div>
                <div className="col-lg-8 col-md-8">
                  <div className="blog-content">
                    <h3 className="title">{post.shortTitle}</h3>
                    <p>{post.excerpt}</p>
                    <div className="blog-btn">
                      <Link href={`/blog-details/${post.slug}`} className="btn--base btn">
                        {t("Blog Details")}
                      </Link>
                      <div className="blog-date">
                        <i className="las la-history" />
                        <p>{post.date}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

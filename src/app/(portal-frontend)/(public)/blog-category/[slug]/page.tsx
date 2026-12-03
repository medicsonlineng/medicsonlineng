import Link from "next/link";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { Blog, BlogCategory } from "@/lib/models";
import { DEFAULT_BLOG_CATEGORIES, DEFAULT_BLOGS } from "@/lib/data/defaults";
import { getActiveLocale, resolveLangField } from "@/lib/i18n";
import { getPublicAssetUrl } from "@/lib/storage/r2";

export const dynamic = "force-dynamic";

function truncateWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(" ");
  return `${words.slice(0, maxWords).join(" ")}...`;
}

export default async function BlogCategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const locale = await getActiveLocale();
  const lang = locale.code;

  let categoryName: string | null = null;
  let posts: Array<{
    slug: string;
    shortTitle: string;
    excerpt: string;
    imageUrl: string;
  }> = [];

  try {
    await connectDB();
    const category = await BlogCategory.findOne({ slug, status: true }).lean();
    if (category) {
      categoryName = resolveLangField(category.name, "name", lang);
      const dbPosts = await Blog.find({ category_id: category._id, status: true })
        .sort({ createdAt: -1 })
        .lean();
      posts = dbPosts.map((b) => {
        const title = resolveLangField(b.data, "title", lang);
        const rawDesc = resolveLangField(b.data, "description", lang).replace(/<[^>]+>/g, " ");
        return {
          slug: b.slug,
          shortTitle: truncateWords(title, 5),
          excerpt: truncateWords(rawDesc, 10),
          imageUrl: getPublicAssetUrl(b.data?.image, "site-section"),
        };
      });
    }
  } catch {
    // Fall back to seeded defaults below
  }

  if (categoryName === null) {
    const fallbackCat = DEFAULT_BLOG_CATEGORIES.find((c) => c.slug === slug);
    if (!fallbackCat) notFound();
    categoryName = resolveLangField(fallbackCat.name, "name", lang);
    posts = DEFAULT_BLOGS.filter((b) => b.category_id === fallbackCat._id).map((b) => {
      const title = resolveLangField(b.data, "title", lang);
      const rawDesc = resolveLangField(b.data, "description", lang).replace(/<[^>]+>/g, " ");
      return {
        slug: b.slug,
        shortTitle: truncateWords(title, 5),
        excerpt: truncateWords(rawDesc, 10),
        imageUrl: getPublicAssetUrl(b.data.image, "site-section"),
      };
    });
  }

  return (
    <section className="blog-section ptb-120">
      <div className="container">
        <div className="blog-title">
          <div className="row">
            <div className="col-lg-7">
              <h4 className="title text--base pb-20">{categoryName}</h4>
            </div>
          </div>
        </div>
        <div className="row justify-content-center">
          {posts.length === 0 ? (
            <div className="alert alert-primary text-center">No Blog Found!</div>
          ) : (
            posts.map((post) => (
              <div key={post.slug} className="col-lg-4 col-md-6 pb-20">
                <div className="blog-area">
                  <div className="blog-img">
                    <Link href={`/blog-details/${post.slug}`}>
                      <img src={post.imageUrl} alt="img" />
                    </Link>
                  </div>
                  <div className="blog-content">
                    <h3 className="content-title">
                      <Link href={`/blog-details/${post.slug}`}>{post.shortTitle}</Link>
                    </h3>
                    <p>{post.excerpt}</p>
                  </div>
                  <div className="blog-btn">
                    <Link href={`/blog-details/${post.slug}`} className="btn--base w-100">
                      Blog Details
                    </Link>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

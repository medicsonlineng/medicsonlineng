import React from "react";
import Link from "next/link";
import { connectDB } from "@/lib/db";
import { Blog, User } from "@/models";
import { cachedStaticLookup } from "@/lib/backend-cache";
import { Breadcrumb } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function BlogsPage() {
  const { blogs, authorMapObj } = await cachedStaticLookup(
    "blogs:active_list",
    async () => {
      await connectDB();
      const rows = await Blog.find({ status: 1, deleted_at: null })
        .select("id title image total_views author_id")
        .sort({ id: -1 })
        .lean<Array<Record<string, unknown>>>();
      const authorIds = Array.from(new Set(rows.map((b) => Number(b.author_id)).filter(Boolean)));
      const authors = authorIds.length
        ? await User.find({ id: { $in: authorIds } })
            .select("id first_name last_name")
            .lean<Array<Record<string, unknown>>>()
        : [];
      const mapObj: Record<number, string> = {};
      for (const a of authors) {
        mapObj[Number(a.id)] = `${a.first_name || ""} ${a.last_name || ""}`.trim();
      }
      return { blogs: rows, authorMapObj: mapObj };
    },
    60_000
  );
  const aMap = new Map<number, string>(Object.entries(authorMapObj).map(([k, v]) => [Number(k), v]));

  return (
    <div>
      <Breadcrumb title="Health Blogs" />
      <section className="section-spacing">
        <div className="container">
          <div className="row row-cols-1 row-cols-md-3 g-4">
            {blogs.map((blog) => (
              <div key={Number(blog.id)} className="col">
                <div className="blog-card section-bg rounded overflow-hidden h-100 d-flex flex-column">
                  <Link href={`/blog-details/${blog.id}`}>
                    <img
                      src={String(blog.image || "/img/frontend/blog-detail-img.jpeg")}
                      alt={String(blog.title || "")}
                      className="w-100"
                      style={{ height: 210, objectFit: "cover" }}
                    />
                  </Link>
                  <div className="p-4 flex-grow-1 d-flex flex-column">
                    <div className="font-size-12 text-muted mb-2">
                      <i className="ph ph-user me-1" /> {aMap.get(Number(blog.author_id)) || "MedicsOnline"} ·{" "}
                      <i className="ph ph-eye me-1" /> {Number(blog.total_views || 0)} views
                    </div>
                    <h5 className="fw-semibold line-count-2 mb-3">
                      <Link href={`/blog-details/${blog.id}`} prefetch={false}>{String(blog.title || "")}</Link>
                    </h5>
                    <Link href={`/blog-details/${blog.id}`} prefetch={false} className="text-secondary fw-semibold mt-auto">
                      Read Article <i className="ph ph-arrow-right align-middle" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {blogs.length === 0 && <div className="text-center py-5 text-muted">No blog articles yet.</div>}
        </div>
      </section>
    </div>
  );
}

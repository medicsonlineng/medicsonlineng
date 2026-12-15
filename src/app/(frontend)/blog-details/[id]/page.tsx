import React from "react";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { Blog, User } from "@/models";
import { Breadcrumb } from "@/components/frontend/Cards";

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export default async function BlogDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await connectDB();
  const blog = await Blog.findOne({ id: Number(id), deleted_at: null }).lean<Record<string, unknown>>();
  if (!blog) notFound();

  const author = blog.author_id
    ? await User.findOne({ id: Number(blog.author_id) }).lean<Record<string, unknown>>()
    : null;
  const authorName = author ? `${author.first_name || ""} ${author.last_name || ""}`.trim() : "MedicsOnline";

  return (
    <div>
      <Breadcrumb
        title={String(blog.title || "Blog Detail")}
        items={[{ label: "Blogs", href: "/blogs" }, { label: String(blog.title || "") }]}
      />
      <section className="section-spacing">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-9">
              <img
                src={String(blog.image || "/img/frontend/blog-detail-img.jpeg")}
                alt={String(blog.title || "")}
                className="w-100 rounded mb-4"
                style={{ maxHeight: 420, objectFit: "cover" }}
              />
              <div className="d-flex flex-wrap gap-3 text-muted font-size-14 mb-3">
                <span><i className="ph ph-user me-1" /> {authorName}</span>
                <span><i className="ph ph-eye me-1" /> {Number(blog.total_views || 0)} views</span>
                {Boolean(blog.tags) && (
                  <span><i className="ph ph-tag me-1" /> {String(blog.tags)}</span>
                )}
              </div>
              <h2 className="fw-bold mb-4">{String(blog.title || "")}</h2>
              <div
                className="text-body"
                dangerouslySetInnerHTML={{ __html: String(blog.description || "") }}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

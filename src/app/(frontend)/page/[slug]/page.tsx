import React from "react";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { Page } from "@/models";
import { Breadcrumb } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function CmsSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await connectDB();
  const page = await Page.findOne({ slug, status: 1, deleted_at: null }).lean<Record<string, unknown>>();
  if (!page) notFound();

  return (
    <div>
      <Breadcrumb title={String(page.name || slug)} />
      <section className="section-spacing">
        <div className="container">
          <div className="section-bg rounded p-5">
            <h2 className="fw-bold mb-4">{String(page.name || "")}</h2>
            <div
              className="text-body"
              dangerouslySetInnerHTML={{ __html: String(page.description || "") }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

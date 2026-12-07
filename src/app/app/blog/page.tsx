"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function BlogsAdminPage() {
  return (
    <KiviCrudModule
      resource="blogs"
      title="Health Blogs & Articles"
      subtitle="Publish medical articles & patient guides featured on MedicsOnline"
      columns={[
        { key: "id", label: "ID" },
        {
          key: "title",
          label: "Article",
          render: (r) => (
            <div className="d-flex align-items-center gap-2">
              {Boolean(r.file_url) && (
                <img
                  src={String(r.file_url)}
                  alt={String(r.title || "")}
                  width={44}
                  height={32}
                  className="rounded object-fit-cover flex-shrink-0 border"
                />
              )}
              <span className="fw-semibold">{String(r.title || "")}</span>
            </div>
          ),
        },
        { key: "author_name", label: "Author" },
        { key: "tags", label: "Tags" },
        { key: "total_views", label: "Views" },
        { key: "status", label: "Published", type: "status" },
      ]}
      fields={[
        { name: "title", label: "Article Title", required: true, col: "col-md-8" },
        { name: "tags", label: "Tags (comma-separated)", col: "col-md-4", placeholder: "Health, Wellness" },
        { name: "file_url", label: "Featured Image", type: "file", col: "col-md-12" },
        { name: "description", label: "Article Content (HTML / Text)", type: "textarea", required: true, col: "col-12" },
        { name: "status", label: "Published", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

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
        { key: "title", label: "Title" },
        { key: "tags", label: "Tags" },
        { key: "total_views", label: "Views" },
        { key: "status", label: "Published", type: "status" },
      ]}
      fields={[
        { name: "title", label: "Article Title", required: true, col: "col-md-8" },
        { name: "tags", label: "Tags (comma-separated)", col: "col-md-4", placeholder: "Health, Wellness" },
        { name: "description", label: "Article Content (HTML / Text)", type: "textarea", required: true, col: "col-12" },
        { name: "status", label: "Published", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

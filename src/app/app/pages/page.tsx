"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function CmsPagesAdminPage() {
  return (
    <KiviCrudModule
      resource="pages"
      title="CMS Static Pages"
      subtitle="Manage Privacy Policy, Terms & Conditions, Refund Policy & custom /page/[slug] routes"
      columns={[
        { key: "id", label: "ID" },
        { key: "name", label: "Page Title" },
        { key: "slug", label: "URL Slug", render: (r) => <code>/page/{String(r.slug)}</code> },
        { key: "status", label: "Active", type: "status" },
      ]}
      fields={[
        { name: "name", label: "Page Title", required: true, col: "col-md-6" },
        { name: "slug", label: "Slug", required: true, col: "col-md-6", placeholder: "privacy-policy" },
        { name: "description", label: "Page Content (HTML)", type: "textarea", required: true, col: "col-12" },
        { name: "status", label: "Published", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

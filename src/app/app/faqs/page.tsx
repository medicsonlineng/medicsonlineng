"use client";

import React from "react";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function FaqsAdminPage() {
  return (
    <KiviCrudModule
      resource="faqs"
      title="Frequently Asked Questions"
      subtitle="Manage public FAQ accordion entries shown on the homepage & FAQ page"
      columns={[
        { key: "id", label: "ID" },
        { key: "question", label: "Question" },
        { key: "answer", label: "Answer", render: (r) => <span className="small text-muted">{String(r.answer || "").slice(0, 90)}</span> },
        { key: "status", label: "Active", type: "status" },
      ]}
      fields={[
        { name: "question", label: "Question", required: true },
        { name: "answer", label: "Answer", type: "textarea", required: true },
        { name: "status", label: "Active", type: "checkbox", defaultValue: 1 },
      ]}
    />
  );
}

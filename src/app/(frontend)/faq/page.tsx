import React from "react";
import { connectDB } from "@/lib/db";
import { Faq } from "@/models";
import { Breadcrumb } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function FaqPage() {
  await connectDB();
  const faqs = await Faq.find({ status: 1, deleted_at: null }).sort({ id: 1 }).lean<Array<Record<string, unknown>>>();

  return (
    <div>
      <Breadcrumb title="Frequently Asked Questions" />
      <section className="section-spacing">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-9 d-flex flex-column gap-3">
              {faqs.map((f) => (
                <details key={Number(f.id)} className="section-bg rounded p-4">
                  <summary className="fw-semibold cursor-pointer d-flex justify-content-between align-items-center">
                    <span>{String(f.question || "")}</span>
                    <i className="ph ph-caret-down text-primary" />
                  </summary>
                  <p className="text-body font-size-14 mt-3 mb-0">{String(f.answer || "")}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

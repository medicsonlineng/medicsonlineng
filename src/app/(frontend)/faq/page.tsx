import React from "react";
import { connectDB } from "@/lib/db";
import { Faq } from "@/models";
import { Breadcrumb } from "@/components/frontend/Cards";
import { FaqAccordionClient } from "@/components/frontend/FaqAccordionClient";

export const dynamic = "force-dynamic";

export default async function FaqPage() {
  await connectDB();
  const rawFaqs = await Faq.find({ status: 1, deleted_at: null })
    .sort({ id: 1 })
    .lean<Array<Record<string, unknown>>>();

  const faqs = rawFaqs.map((f) => ({
    id: Number(f.id),
    question: String(f.question || ""),
    answer: String(f.answer || ""),
  }));

  return (
    <div>
      <Breadcrumb title="Frequently Asked Questions" />
      <section className="section-spacing">
        <div className="container">
          <div className="row justify-content-center">
            <div className="col-lg-9">
              <FaqAccordionClient faqs={faqs} />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

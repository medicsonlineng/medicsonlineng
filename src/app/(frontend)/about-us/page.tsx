import React from "react";
import { connectDB } from "@/lib/db";
import { Page } from "@/models";
import { Breadcrumb } from "@/components/frontend/Cards";
import { BRAND_NAME } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function AboutUsPage() {
  await connectDB();
  const page = await Page.findOne({ slug: "about-us", deleted_at: null }).lean<Record<string, unknown>>();

  return (
    <div>
      <Breadcrumb title="About Us" />
      <section className="section-spacing">
        <div className="container">
          <div className="section-bg rounded p-5">
            <h2 className="fw-bold mb-4">{String(page?.name || `About ${BRAND_NAME}`)}</h2>
            <div
              className="text-body"
              dangerouslySetInnerHTML={{
                __html: String(
                  page?.description ||
                    `<p>${BRAND_NAME} connects patients, doctors, multi-vendor clinics, and pharmacies in one seamless digital healthcare experience.</p>`
                ),
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}

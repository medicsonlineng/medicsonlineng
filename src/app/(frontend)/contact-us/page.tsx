import React from "react";
import { getSettingsMap, BRAND_NAME } from "@/lib/settings";
import { Breadcrumb } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function ContactUsPage() {
  const settings = await getSettingsMap();

  return (
    <div>
      <Breadcrumb title="Contact Us" />
      <section className="section-spacing">
        <div className="container">
          <div className="row g-4">
            <div className="col-md-4">
              <div className="section-bg rounded p-4 h-100 text-center">
                <i className="ph ph-phone-call text-primary mb-3" style={{ fontSize: 40 }} />
                <h5 className="fw-semibold">Helpline Number</h5>
                <a href={`tel:${settings.helpline_number || "+234 703 858 7375"}`} className="text-secondary fw-semibold">
                  {settings.helpline_number || "+234 703 858 7375"}
                </a>
              </div>
            </div>
            <div className="col-md-4">
              <div className="section-bg rounded p-4 h-100 text-center">
                <i className="ph ph-envelope-simple text-primary mb-3" style={{ fontSize: 40 }} />
                <h5 className="fw-semibold">Email Support</h5>
                <a href={`mailto:${settings.inquriy_email}`} className="text-secondary fw-semibold">
                  {settings.inquriy_email || "support@medicsonline.com"}
                </a>
              </div>
            </div>
            <div className="col-md-4">
              <div className="section-bg rounded p-4 h-100 text-center">
                <i className="ph ph-hospital text-primary mb-3" style={{ fontSize: 40 }} />
                <h5 className="fw-semibold">{BRAND_NAME}</h5>
                <p className="text-body font-size-14 mb-0">
                  {settings.short_description}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

import React from "react";
import { getSettingsMap, BRAND_NAME } from "@/lib/settings";
import { getEnrichedClinics } from "@/lib/frontend-data";
import { Breadcrumb } from "@/components/frontend/Cards";
import { LocationPickerMap } from "@/components/common/LocationPickerMap";

export const dynamic = "force-dynamic";

export default async function ContactUsPage() {
  const [settings, clinics] = await Promise.all([
    getSettingsMap(),
    getEnrichedClinics({ limit: 1 }),
  ]);

  const primaryClinic = clinics[0];
  const businessAddress = [
    settings.bussiness_address_line_1,
    settings.bussiness_address_line_2,
    settings.bussiness_address_postal_code,
  ]
    .filter(Boolean)
    .join(", ");
  const clinicAddress = primaryClinic
    ? [primaryClinic.address, primaryClinic.city_name, primaryClinic.state_name, primaryClinic.country_name]
        .filter(Boolean)
        .join(", ")
    : "";
  const mapAddress = businessAddress || clinicAddress || "Lagos, Nigeria";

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
                  {settings.inquriy_email || "support@medicsonline.ng"}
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

          <div className="mt-5">
            <div className="section-bg rounded p-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div>
                  <h4 className="fw-semibold mb-1">Our Location</h4>
                  <p className="text-muted font-size-14 mb-0">
                    <i className="ph ph-map-pin-line text-primary me-1" />
                    {mapAddress}
                  </p>
                </div>
              </div>
              <LocationPickerMap
                readOnly
                height={320}
                address={mapAddress}
                latitude={settings.bussiness_address_latitude || primaryClinic?.latitude}
                longitude={settings.bussiness_address_longitude || primaryClinic?.longitude}
                cityName={primaryClinic?.city_name || ""}
                stateName={primaryClinic?.state_name || ""}
                countryName={primaryClinic?.country_name || "Nigeria"}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

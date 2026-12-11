import React from "react";
import Link from "next/link";
import { FallbackImg } from "@/components/common/FallbackImg";
import type { EnrichedCategory, EnrichedClinic, EnrichedDoctor, EnrichedService } from "@/lib/frontend-data";
import { formatCurrencyAmount, type PrimaryCurrencyInfo } from "@/lib/currency";

export function Breadcrumb({
  title,
  items,
}: {
  title: string;
  items?: Array<{ label: string; href?: string }>;
}) {
  return (
    <div className="iq-breadcrumb section-bg py-4">
      <div className="container">
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <h4 className="mb-0 fw-semibold">{title}</h4>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link href="/">Home</Link>
              </li>
              {(items || [{ label: title }]).map((item, idx) => (
                <li
                  key={idx}
                  className={`breadcrumb-item ${!item.href ? "active" : ""}`}
                >
                  {item.href ? <Link href={item.href}>{item.label}</Link> : item.label}
                </li>
              ))}
            </ol>
          </nav>
        </div>
      </div>
    </div>
  );
}

export function CategoryCard({ category }: { category: EnrichedCategory }) {
  return (
    <div className="category-card text-center rounded h-100 d-flex flex-column">
      <Link href={`/services?category_id=${category.id}`} className="d-block text-decoration-none flex-grow-1">
        <div className="category-img d-inline-block">
          <img
            src={category.file_url}
            alt={category.name}
            loading="lazy"
            decoding="async"
            className="img-fluid rounded-circle object-fit-cover"
          />
        </div>
        <h6 className="category-content text-capitalize fw-bold mt-4 mb-0 line-count-1">
          {category.name}
        </h6>
        <p className="mb-0 mt-2 line-count-2 text-muted font-size-14">
          {category.description || `${category.service_count} Available Services`}
        </p>
      </Link>
    </div>
  );
}

export function ServiceCard({
  service,
  currency,
  hideClinicInfo = false,
  bookClinicId,
}: {
  service: EnrichedService;
  currency: PrimaryCurrencyInfo;
  hideClinicInfo?: boolean;
  bookClinicId?: number;
}) {
  const fmt = (n: number) => formatCurrencyAmount(n, currency);
  const baseWithInc = service.charges + service.inclusive_tax_price;
  const primaryClinic = !hideClinicInfo ? service.clinics?.[0] : undefined;
  const extraClinicsCount =
    !hideClinicInfo && (service.clinics?.length || 0) > 1 ? service.clinics!.length - 1 : 0;
  const clinicLocation = primaryClinic
    ? [primaryClinic.city_name, primaryClinic.state_name].filter(Boolean).join(", ")
    : "";

  return (
    <div className="services-card p-3 rounded h-100 d-flex flex-column">
      <div className="position-relative">
        <Link href={`/service-details/${service.id}`} className="services-img d-block">
          <img
            src={service.file_url}
            alt={service.name}
            loading="lazy"
            decoding="async"
            className="w-100 object-cover rounded"
            style={{ height: 190, objectFit: "cover" }}
          />
        </Link>
        <div className="d-flex position-absolute gap-2 align-items-center service-meta">
          {service.is_video_consultancy === 1 && (
            <div className="service-meta-video bg-success badge">
              <i className="ph ph-video-camera me-1 font-size-14 fw-bold align-middle" />
              <span className="font-size-12">Video</span>
            </div>
          )}
          {service.category_name && (
            <span className="service-meta-dentist badge">{service.category_name}</span>
          )}
        </div>
      </div>

      <h6 className="service-title line-count-1 mt-3">
        <Link href={`/service-details/${service.id}`}>{service.name}</Link>
      </h6>

      <div className="mb-2 pb-1">
        <div className="service-price d-flex align-items-center gap-3">
          {service.discount === 1 && service.discount_value > 0 ? (
            <>
              <div className="d-flex align-items-center gap-2">
                <span className="text-secondary fw-bold">{fmt(service.payable_amount)}</span>
                <del>{fmt(baseWithInc)}</del>
              </div>
              <div className="service-offer text-success fw-bold">
                {service.discount_type === "percentage"
                  ? `${service.discount_value}%`
                  : fmt(service.discount_value)}{" "}
                off
              </div>
            </>
          ) : (
            <span className="text-secondary fw-bold">{fmt(baseWithInc)}</span>
          )}
        </div>
        {service.inclusive_tax_price > 0 && (
          <div>
            <small className="text-secondary">
              <i>With inclusive tax</i>
            </small>
          </div>
        )}
      </div>

      {primaryClinic && (
        <Link
          href={`/clinic-details/${primaryClinic.id}`}
          className="service-clinic-box rounded-2 px-2 py-2 mb-3 text-decoration-none"
          title={
            extraClinicsCount > 0
              ? `${primaryClinic.name} (+${extraClinicsCount} more hospital${extraClinicsCount > 1 ? "s" : ""})`
              : primaryClinic.name
          }
        >
          <div className="service-clinic-row">
            <div className="service-clinic-main">
              <i className="ph ph-hospital service-clinic-icon flex-shrink-0 font-size-14" />
              <span className="service-clinic-name fw-semibold font-size-13">
                {primaryClinic.name}
              </span>
            </div>
            <div className="d-flex align-items-center gap-1 flex-shrink-0">
              {typeof primaryClinic.distance_km === "number" && (
                <span className="badge rounded-pill bg-primary-subtle text-primary font-size-11 flex-shrink-0">
                  {primaryClinic.distance_km < 1
                    ? `${Math.round(primaryClinic.distance_km * 1000)} m`
                    : `${primaryClinic.distance_km.toFixed(1)} km`}
                </span>
              )}
              {extraClinicsCount > 0 && (
                <span className="badge rounded-pill bg-primary-subtle text-primary font-size-11 flex-shrink-0">
                  +{extraClinicsCount}
                </span>
              )}
            </div>
          </div>
          {clinicLocation && (
            <div className="service-clinic-loc-row mt-1">
              <i className="ph ph-map-pin-line service-clinic-loc-icon flex-shrink-0 font-size-13" />
              <span className="service-clinic-location font-size-12">
                {clinicLocation}
              </span>
            </div>
          )}
        </Link>
      )}

      <div className="service-duration d-flex align-items-center gap-2 mb-4">
        <div className="d-flex align-items-center gap-2">
          <i className="ph ph-clock" />
          <span className="m-0">Duration:</span>
        </div>
        <h6 className="m-0">{service.duration_min} Min</h6>
      </div>

      <Link
        href={bookClinicId ? `/booking/${service.id}?clinic_id=${bookClinicId}` : `/booking/${service.id}`}
        className="btn btn-primary-subtle w-100 mt-auto"
      >
        Book Now
      </Link>
    </div>
  );
}

export function ClinicCard({ clinic, detailHref }: { clinic: EnrichedClinic; detailHref?: string }) {
  const href = detailHref || `/clinic-details/${clinic.id}`;
  return (
    <div className="clinics-card p-3 rounded h-100 d-flex flex-column">
      <div className="position-relative">
        <Link href={href} className="d-block">
          <div className="clinics-img d-block w-100">
            <FallbackImg
              src={clinic.file_url}
              fallback="/img/default.webp"
              alt={clinic.name}
              loading="lazy"
              decoding="async"
              className="w-100 rounded object-cover"
              style={{ height: 190, objectFit: "cover" }}
            />
          </div>
        </Link>
        <div className="d-flex position-absolute gap-2 align-content-center clinics-meta flex-wrap">
          <span className="clinics-meta-box fw-bold text-uppercase bg-success badge rounded-pill">
            Open
          </span>
          {typeof clinic.distance_km === "number" && (
            <span className="badge bg-primary rounded-pill fw-semibold d-inline-flex align-items-center gap-1">
              <i className="ph ph-navigation-arrow" />
              {clinic.distance_km.toFixed(1)} km away
            </span>
          )}
        </div>
      </div>

      <h6 className="clinics-title line-count-1 mt-3 mb-2 pb-1">
        <Link href={href}>{clinic.name}</Link>
      </h6>

      <div className="clinics-content mb-3 flex-grow-1">
        <div className="d-flex align-items-start gap-2 mb-2">
          <i className="ph ph-map-pin-line align-middle font-size-18 mt-1" />
          <a
            href={
              clinic.latitude && clinic.longitude
                ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${clinic.latitude},${clinic.longitude}`)}`
                : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clinic.address)}`
            }
            target="_blank"
            rel="noreferrer"
            className="m-0 font-size-14 text-decoration-underline line-count-2"
          >
            {[clinic.address, clinic.city_name, clinic.state_name].filter(Boolean).join(", ")}
          </a>
        </div>
        {clinic.contact_number && (
          <div className="d-flex align-items-center gap-2">
            <i className="ph ph-phone-call font-size-18" />
            <a href={`tel:${clinic.contact_number}`} className="font-size-14 fw-semibold">
              {clinic.contact_number}
            </a>
          </div>
        )}
      </div>

      <Link href={href} className="text-secondary fw-bold">
        View Detail
      </Link>
    </div>
  );
}

export function DoctorCard({ doctor }: { doctor: EnrichedDoctor }) {
  return (
    <div className="doctor-card rounded text-center d-block h-100">
      <div className="doctor-inner-card d-block h-100">
        <div className="doctor-img d-inline-block">
          <Link href={`/doctor-details/${doctor.id}`}>
            <img
              src={doctor.profile_image}
              alt={doctor.full_name}
              loading="lazy"
              decoding="async"
              className="img-fluid rounded-circle object-fit-cover"
              style={{ width: 110, height: 110, objectFit: "cover" }}
            />
          </Link>
        </div>
        <div className="doctor-content mb-3 pb-1">
          <div className="d-flex align-items-center justify-content-center gap-2 mt-4 mb-1 doctor-name">
            <h5 className="text-capitalize m-0">
              <Link href={`/doctor-details/${doctor.id}`}>{doctor.full_name}</Link>
            </h5>
            <span className="doctor-available" />
          </div>
          <p className="font-size-14 mb-0 fw-medium">{doctor.expert}</p>
        </div>

        <div className="d-flex align-items-center justify-content-center gap-2 mb-3 pb-1">
          <div className="d-flex align-items-center">
            {[1, 2, 3, 4, 5].map((star) => (
              <i
                key={star}
                className={`${
                  star <= Math.round(doctor.average_rating) ? "ph-fill" : "ph"
                } ph-star text-warning`}
              />
            ))}
          </div>
        </div>

        <span className="text-primary font-size-14 fw-semibold">
          {doctor.total_appointment} Patient Served
        </span>
      </div>
    </div>
  );
}

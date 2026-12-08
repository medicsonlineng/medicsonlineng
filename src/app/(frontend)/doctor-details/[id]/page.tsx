import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEnrichedClinics, getEnrichedDoctors, getEnrichedServices } from "@/lib/frontend-data";
import { getPrimaryCurrency } from "@/lib/settings";
import { connectDB } from "@/lib/db";
import { DoctorRating, DoctorSession, User } from "@/models";
import { Breadcrumb, ClinicCard, ServiceCard } from "@/components/frontend/Cards";
import { getServerUserLocation } from "@/lib/server-location";
import { sortClinicsByDistance, sortServicesByDistance } from "@/lib/location";

export const dynamic = "force-dynamic";

export default async function DoctorDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const docId = Number(id);
  const doctors = await getEnrichedDoctors({ ids: [docId] });
  const doctor = doctors[0];
  if (!doctor) notFound();

  await connectDB();
  const [rawClinics, rawServices, currency, sessions, ratingsRaw, userLoc] = await Promise.all([
    doctor.clinic_ids.length ? getEnrichedClinics({ ids: doctor.clinic_ids }) : Promise.resolve([]),
    getEnrichedServices({ doctorId: doctor.doctor_id }),
    getPrimaryCurrency(),
    DoctorSession.find({ doctor_id: doctor.doctor_id, deleted_at: null }).lean<Array<Record<string, unknown>>>(),
    DoctorRating.find({ doctor_id: doctor.doctor_id }).sort({ id: -1 }).lean<Array<Record<string, unknown>>>(),
    getServerUserLocation(),
  ]);

  const clinics = userLoc ? sortClinicsByDistance(rawClinics, userLoc.lat, userLoc.lng) : rawClinics;
  const services = userLoc ? sortServicesByDistance(rawServices, userLoc.lat, userLoc.lng) : rawServices;

  const rUserIds = ratingsRaw.map((r) => Number(r.user_id)).filter(Boolean);
  const rUsers = await User.find({ id: { $in: rUserIds } }).lean<Array<Record<string, unknown>>>();
  const rMap = new Map(rUsers.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));

  return (
    <div>
      <Breadcrumb
        title={doctor.full_name}
        items={[{ label: "Doctors", href: "/doctors" }, { label: doctor.full_name }]}
      />
      <section className="section-spacing">
        <div className="container">
          <div className="section-bg rounded p-4 mb-5">
            <div className="row g-4 align-items-center">
              <div className="col-md-3 text-center">
                <img
                  src={doctor.profile_image}
                  alt={doctor.full_name}
                  className="rounded-circle object-fit-cover shadow"
                  style={{ width: 170, height: 170, objectFit: "cover" }}
                />
              </div>
              <div className="col-md-9">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                  <div>
                    <h3 className="fw-bold mb-1">{doctor.full_name}</h3>
                    <p className="text-primary fw-semibold mb-0">{doctor.expert}</p>
                  </div>
                  {services[0] && (
                    <Link
                      href={`/booking/${services[0].id}?doctor_id=${doctor.id}`}
                      className="btn btn-secondary px-4"
                    >
                      <i className="ph ph-calendar-plus me-2" /> Book Consultation
                    </Link>
                  )}
                </div>

                <div className="d-flex flex-wrap gap-4 my-3 font-size-14">
                  <span>
                    <i className="ph-fill ph-star text-warning me-1" />
                    <strong>{doctor.average_rating}</strong> ({doctor.total_reviews} reviews)
                  </span>
                  <span>
                    <i className="ph ph-users text-primary me-1" />
                    <strong>{doctor.total_appointment}</strong> Patients Served
                  </span>
                  {doctor.experience && (
                    <span>
                      <i className="ph ph-briefcase text-primary me-1" />
                      {doctor.experience}
                    </span>
                  )}
                </div>

                <p className="text-body mb-0">
                  {doctor.about_self || doctor.description || "Experienced specialist committed to high-quality patient care."}
                </p>
              </div>
            </div>
          </div>

          {sessions.length > 0 && (
            <div className="mb-5">
              <h4 className="fw-semibold mb-3">Availability Schedule</h4>
              <div className="row row-cols-2 row-cols-md-4 row-cols-lg-7 g-2">
                {sessions.slice(0, 7).map((s, idx) => (
                  <div key={idx} className="col">
                    <div className="section-bg rounded p-3 text-center">
                      <div className="fw-semibold text-capitalize mb-1">{String(s.day || "")}</div>
                      <small className={Number(s.is_holiday) === 1 ? "text-danger" : "text-primary"}>
                        {Number(s.is_holiday) === 1
                          ? "Holiday"
                          : `${String(s.start_time || "").slice(0, 5)} - ${String(s.end_time || "").slice(0, 5)}`}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {services.length > 0 && (
            <div className="mb-5">
              <h4 className="fw-semibold mb-4">Services Provided</h4>
              <div className="row row-cols-1 row-cols-sm-2 row-cols-lg-4 g-4">
                {services.map((s) => (
                  <div key={s.id} className="col">
                    <ServiceCard service={s} currency={currency} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {clinics.length > 0 && (
            <div className="mb-5">
              <h4 className="fw-semibold mb-4">Practicing Clinics</h4>
              <div className="row row-cols-1 row-cols-md-3 g-4">
                {clinics.map((c) => (
                  <div key={c.id} className="col">
                    <ClinicCard clinic={c} />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h4 className="fw-semibold mb-3">Patient Reviews ({ratingsRaw.length})</h4>
            {ratingsRaw.length === 0 ? (
              <div className="section-bg rounded p-4 text-muted">No reviews yet.</div>
            ) : (
              <div className="d-flex flex-column gap-3">
                {ratingsRaw.map((r) => (
                  <div key={Number(r.id)} className="section-bg rounded p-4">
                    <div className="d-flex justify-content-between mb-2">
                      <strong>{rMap.get(Number(r.user_id)) || "Patient"}</strong>
                      <div>
                        {[1, 2, 3, 4, 5].map((st) => (
                          <i
                            key={st}
                            className={`${st <= Number(r.rating || 0) ? "ph-fill" : "ph"} ph-star text-warning`}
                          />
                        ))}
                      </div>
                    </div>
                    {Boolean(r.title) && <h6 className="mb-1">{String(r.title)}</h6>}
                    <p className="mb-0 text-body font-size-14">{String(r.review_msg || "")}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

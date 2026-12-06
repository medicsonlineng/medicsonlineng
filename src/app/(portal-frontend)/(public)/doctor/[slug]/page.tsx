import Link from "next/link";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db/mongoose";
import { Doctor, DoctorReview, DoctorSchedule, Hospital } from "@/lib/models";
import { getDefaultCurrency } from "@/lib/data/site-data";
import { getPublicAssetUrl } from "@/lib/storage/r2";
import { getTranslator } from "@/lib/i18n";
import { WEEKDAYS } from "@/lib/constants";

export const dynamic = "force-dynamic";

function renderStars(rating: number) {
  const rounded = Math.round(rating);
  return (
    <span className="d-inline-flex align-items-center gap-1">
      {[1, 2, 3, 4, 5].map((i) => (
        <i
          key={i}
          className={i <= rounded ? "fas fa-star text-warning" : "far fa-star text-muted"}
          style={{ fontSize: 13 }}
        />
      ))}
    </span>
  );
}

export default async function DoctorDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await connectDB();

  const doctor = await Doctor.findOne({ slug, status: 1 })
    .populate("hospital_id", "hospital_name username address")
    .populate("branch_id", "name")
    .populate("department_id", "name")
    .lean();

  if (!doctor) notFound();

  const hospObj = doctor.hospital_id as {
    _id?: unknown;
    hospital_name?: string;
    username?: string;
    address?: { address?: string; city?: string; state?: string };
  } | null;
  if (hospObj?._id) {
    const activeHosp = await Hospital.findOne({
      _id: hospObj._id,
      status: true,
      deleted_at: null,
    })
      .select("_id")
      .lean();
    if (!activeHosp) notFound();
  }

  const [schedules, reviews, cur, { t }] = await Promise.all([
    DoctorSchedule.find({ doctor_id: doctor._id, status: true }).sort({ day: 1 }).lean(),
    DoctorReview.find({ doctor_id: doctor._id, status: true })
      .populate("user_id", "firstname lastname image")
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
    getDefaultCurrency(),
    getTranslator(),
  ]);

  const branchObj = doctor.branch_id as { name?: string } | null;
  const deptObj = doctor.department_id as { name?: string } | null;
  const offDaySet = new Set(
    (doctor.off_days || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number)
  );
  const weekdayMap = new Map<number, string>(WEEKDAYS.map((w) => [w.id, w.name]));
  const avgRating = Number(doctor.avg_rating || 0);
  const reviewCount = Number(doctor.review_count || reviews.length || 0);
  const recommendPct =
    reviews.length > 0
      ? Math.round((reviews.filter((r) => r.recommend !== false).length / reviews.length) * 100)
      : 0;

  return (
    <section className="make-appointment ptb-60">
      <div className="container">
        <div className="mb-3">
          <Link href="/find-doctor" className="text--base small fw-semibold text-decoration-none">
            <i className="fas fa-arrow-left me-1" /> {t("Back to Find Doctor")}
          </Link>
        </div>

        <div className="row g-4">
          <div className="col-lg-8">
            {/* Hero Profile Card */}
            <div className="appointment-area mb-4">
              <div className="doctor-card mb-0">
                <div className="doctor-thumb">
                  <img src={getPublicAssetUrl(doctor.image, "doctor")} alt={doctor.name} />
                </div>
                <div className="doctor-details">
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <h3 className="title mb-0">{doctor.name}</h3>
                    {deptObj?.name && (
                      <span
                        className="badge"
                        style={{ background: "rgba(99, 125, 254, 0.12)", color: "#203499" }}
                      >
                        {deptObj.name}
                      </span>
                    )}
                  </div>
                  <p className="mb-1 fw-semibold text--base">{doctor.title}</p>
                  <p className="mb-1">
                    <strong>{doctor.qualification}</strong>
                  </p>
                  <p className="mb-2 text-muted">{`{ ${doctor.specialty} }`}</p>

                  <div className="d-flex flex-wrap align-items-center gap-3 mb-2 small">
                    <span className="d-inline-flex align-items-center gap-1">
                      {renderStars(avgRating)}
                      <strong className="ms-1">
                        {reviewCount > 0 ? avgRating.toFixed(1) : t("New")}
                      </strong>
                      <span className="text-muted">
                        ({reviewCount} {reviewCount === 1 ? t("review") : t("reviews")})
                      </span>
                    </span>
                    {reviews.length > 0 && (
                      <span className="text-success fw-semibold">
                        <i className="fas fa-thumbs-up me-1" />
                        {recommendPct}% {t("Recommended")}
                      </span>
                    )}
                  </div>

                  {hospObj?.hospital_name && (
                    <p className="small mb-1">
                      <i className="fas fa-hospital text--base me-1" />
                      <strong>{hospObj.hospital_name}</strong>
                      {branchObj?.name ? ` · ${branchObj.name}` : ""}
                    </p>
                  )}
                  {doctor.language && (
                    <p className="small mb-1 text-muted">
                      <i className="fas fa-language text--base me-1" /> {t("Languages")}:{" "}
                      {doctor.language}
                    </p>
                  )}
                  {doctor.address && (
                    <p className="small mb-0 text-muted">
                      <i className="fas fa-map-marker-alt text--base me-1" /> {doctor.address}
                      {doctor.floor_number ? ` · Floor ${doctor.floor_number}` : ""}
                      {doctor.room_number ? `, Room ${doctor.room_number}` : ""}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* About Doctor */}
            <div className="appointment-area mb-4">
              <h4 className="title mb-3">
                <i className="fas fa-user-md text--base me-2" />
                {t("About Doctor")}
              </h4>
              <p className="mb-0" style={{ lineHeight: 1.75, color: "#475569" }}>
                {doctor.bio?.trim() ||
                  `${doctor.name} (${doctor.qualification}) is a verified ${doctor.specialty} specialist${
                    hospObj?.hospital_name ? ` practicing at ${hospObj.hospital_name}` : ""
                  }. Book a consultation online for prompt, quality clinical care.`}
              </p>
              {doctor.designation && (
                <div className="mt-3 pt-3 border-top small text-muted">
                  <strong>{t("Designation")}:</strong> {doctor.designation}
                </div>
              )}
            </div>

            {/* Patient Reviews */}
            <div className="appointment-area">
              <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
                <h4 className="title mb-0">
                  <i className="fas fa-star text-warning me-2" />
                  {t("Verified Patient Reviews")} ({reviewCount})
                </h4>
                {reviewCount > 0 && (
                  <span className="badge bg--base text-white px-3 py-2">
                    {avgRating.toFixed(1)} / 5.0
                  </span>
                )}
              </div>

              {reviews.length === 0 ? (
                <div className="p-4 text-center rounded" style={{ background: "#F8FAFC" }}>
                  <p className="text-muted mb-1">{t("No patient reviews yet.")}</p>
                  <small className="text-muted">
                    {t("Reviews can be submitted by patients after completing an appointment.")}
                  </small>
                </div>
              ) : (
                <div className="d-flex flex-column gap-3">
                  {reviews.map((rev) => {
                    const u = rev.user_id as { firstname?: string; lastname?: string } | null;
                    const patientName = u
                      ? `${u.firstname || ""} ${(u.lastname || "").slice(0, 1)}${u.lastname ? "." : ""}`.trim()
                      : t("Verified Patient");
                    return (
                      <div
                        key={rev._id.toString()}
                        className="p-3 rounded"
                        style={{ border: "1px solid #E2E8F0", background: "#FFFFFF" }}
                      >
                        <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-1">
                          <div>
                            <strong style={{ fontSize: 14 }}>{patientName}</strong>
                            <span className="badge bg-success-subtle text-success ms-2" style={{ fontSize: 11 }}>
                              {t("Verified Visit")}
                            </span>
                          </div>
                          <div className="d-flex align-items-center gap-2">
                            {renderStars(rev.rating)}
                            <small className="text-muted">
                              {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString() : ""}
                            </small>
                          </div>
                        </div>
                        {rev.comment && (
                          <p className="mb-1 small" style={{ color: "#334155", lineHeight: 1.6 }}>
                            {rev.comment}
                          </p>
                        )}
                        {rev.recommend !== false && (
                          <small className="text-success">
                            <i className="fas fa-check-circle me-1" />
                            {t("Recommends this doctor")}
                          </small>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Booking Sidebar */}
          <div className="col-lg-4">
            <div className="appointment-area" style={{ position: "sticky", top: 96 }}>
              <h4 className="title mb-3">
                <i className="fas fa-calendar-check text--base me-2" />
                {t("Consultation & Schedule")}
              </h4>

              <div
                className="p-3 rounded mb-3 d-flex justify-content-between align-items-center"
                style={{ background: "rgba(99, 125, 254, 0.08)", border: "1px solid rgba(99, 125, 254, 0.2)" }}
              >
                <span className="fw-semibold">{t("Consultation Fee")}</span>
                <span className="fw-bold text--base" style={{ fontSize: 18 }}>
                  {Number(doctor.fees || 0).toFixed(2)} {cur.code}
                </span>
              </div>

              <div className="mb-3">
                <h6 className="fw-semibold mb-2 small text-uppercase text-muted">
                  {t("Weekly Availability")}
                </h6>
                {schedules.length === 0 ? (
                  <p className="small text-muted mb-0">{t("No schedule configured yet.")}</p>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {schedules.map((s) => {
                      const isOff = offDaySet.has(Number(s.day));
                      return (
                        <div
                          key={s._id.toString()}
                          className="d-flex justify-content-between align-items-center px-3 py-2 rounded small"
                          style={{
                            background: isOff ? "#FEF2F2" : "#F8FAFC",
                            border: "1px solid #E2E8F0",
                          }}
                        >
                          <span className="fw-semibold">
                            {weekdayMap.get(Number(s.day)) || `Day ${s.day}`}
                          </span>
                          {isOff ? (
                            <span className="text-danger">{t("Off Day")}</span>
                          ) : (
                            <span className="text-muted">
                              {s.from_time} - {s.to_time}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {doctor.contact && (
                <div className="mb-3 small text-muted">
                  <i className="fas fa-phone-alt text--base me-2" />
                  {doctor.contact}
                </div>
              )}

              <Link href={`/get-service/${doctor.slug}`} className="btn--base w-100 text-center">
                {t("Book Appointment")} <i className="fas fa-arrow-right ms-1" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

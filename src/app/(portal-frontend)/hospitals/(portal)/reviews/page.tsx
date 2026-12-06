"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useI18n } from "@/components/shared/I18nContext";

interface HospitalReviewRow {
  _id: string;
  rating: number;
  comment?: string;
  recommend?: boolean;
  createdAt: string;
  doctor_id?: { name?: string; slug?: string; specialty?: string; avg_rating?: number; review_count?: number };
  user_id?: { firstname?: string; lastname?: string };
}

interface DoctorRatingSummary {
  _id: string;
  name: string;
  slug: string;
  specialty: string;
  image_url?: string;
  avg_rating?: number;
  review_count?: number;
}

export default function HospitalReviewsPage() {
  const { t } = useI18n();
  const [reviews, setReviews] = useState<HospitalReviewRow[]>([]);
  const [doctors, setDoctors] = useState<DoctorRatingSummary[]>([]);
  const [stats, setStats] = useState({ totalReviews: 0, avgOverall: 0, recommendRate: 0 });
  const [loading, setLoading] = useState(true);
  const [doctorFilter, setDoctorFilter] = useState("");

  useEffect(() => {
    setLoading(true);
    fetch("/api/hospitals/reviews")
      .then((r) => r.json())
      .then((j) => {
        setReviews(j?.data?.reviews || []);
        setDoctors(j?.data?.doctors || []);
        if (j?.data?.stats) setStats(j.data.stats);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = doctorFilter
    ? reviews.filter((r) => r.doctor_id?.slug === doctorFilter)
    : reviews;

  return (
    <div className="mt-10">
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="dashbord-item p-3 rounded border bg-white h-100">
            <div className="small text-muted mb-1">{t("Average Hospital Rating")}</div>
            <div className="d-flex align-items-center gap-2">
              <h3 className="mb-0 fw-bold">{stats.avgOverall.toFixed(1)}</h3>
              <i className="fas fa-star text-warning" style={{ fontSize: 20 }} />
              <span className="small text-muted">/ 5.0</span>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="dashbord-item p-3 rounded border bg-white h-100">
            <div className="small text-muted mb-1">{t("Total Verified Reviews")}</div>
            <h3 className="mb-0 fw-bold">{stats.totalReviews}</h3>
          </div>
        </div>
        <div className="col-md-4">
          <div className="dashbord-item p-3 rounded border bg-white h-100">
            <div className="small text-muted mb-1">{t("Patient Recommendation Rate")}</div>
            <h3 className="mb-0 fw-bold text-success">{stats.recommendRate}%</h3>
          </div>
        </div>
      </div>

      {doctors.length > 0 && (
        <div className="table-area mb-4">
          <div className="table-wrapper">
            <h5 className="title mb-3">{t("Doctor Rating Breakdown")}</h5>
            <div className="d-flex flex-wrap gap-2">
              <button
                type="button"
                className={!doctorFilter ? "btn--base small" : "btn btn-outline-secondary btn-sm"}
                style={{ borderRadius: 20 }}
                onClick={() => setDoctorFilter("")}
              >
                {t("All Doctors")} ({reviews.length})
              </button>
              {doctors.map((d) => (
                <button
                  key={d._id}
                  type="button"
                  className={
                    doctorFilter === d.slug ? "btn--base small" : "btn btn-outline-secondary btn-sm"
                  }
                  style={{ borderRadius: 20 }}
                  onClick={() => setDoctorFilter(d.slug)}
                >
                  {d.name} · ★ {Number(d.avg_rating || 0).toFixed(1)} ({d.review_count || 0})
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="table-area">
        <div className="table-wrapper">
          <div className="table-header-title">
            <div className="table-name">
              <h4 className="title">{t("Verified Patient Reviews")}</h4>
            </div>
          </div>

          <div className="table-responsive">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>{t("Patient")}</th>
                  <th>{t("Doctor")}</th>
                  <th>{t("Rating")}</th>
                  <th>{t("Recommend")}</th>
                  <th>{t("Comment")}</th>
                  <th>{t("Date")}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">
                      {t("Loading...")}
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4">
                      <div className="alert alert-primary mb-0">
                        {t("No patient reviews received yet.")}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r._id}>
                      <td>
                        {r.user_id
                          ? `${r.user_id.firstname || ""} ${r.user_id.lastname || ""}`.trim()
                          : t("Verified Patient")}
                      </td>
                      <td>
                        {r.doctor_id?.slug ? (
                          <Link
                            href={`/doctor/${r.doctor_id.slug}`}
                            target="_blank"
                            className="text-decoration-none fw-semibold"
                          >
                            {r.doctor_id.name}
                          </Link>
                        ) : (
                          r.doctor_id?.name || "N/A"
                        )}
                      </td>
                      <td>
                        <span className="text-warning fw-bold">
                          {"★".repeat(r.rating)}
                          {"☆".repeat(Math.max(0, 5 - r.rating))}
                        </span>
                      </td>
                      <td>
                        {r.recommend !== false ? (
                          <span className="badge badge--success">{t("Yes")}</span>
                        ) : (
                          <span className="badge badge--danger">{t("No")}</span>
                        )}
                      </td>
                      <td style={{ maxWidth: 340, whiteSpace: "normal" }}>
                        {r.comment || <span className="text-muted">—</span>}
                      </td>
                      <td>{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : ""}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

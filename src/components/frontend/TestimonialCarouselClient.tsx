"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";

export interface TestimonialItem {
  id: number;
  title: string;
  review_msg: string;
  rating: number;
  user_name: string;
  user_image: string;
  doctor_id?: number | null;
  doctor_name?: string;
  created_at?: string;
}

export function TestimonialCarouselClient({
  ratings,
}: {
  ratings: TestimonialItem[];
}) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (ratings.length <= 1) return;
    const t = setInterval(() => {
      setIdx((prev) => (prev + 1) % ratings.length);
    }, 6500);
    return () => clearInterval(t);
  }, [ratings.length]);

  if (!ratings.length) return null;
  const current = ratings[idx] || ratings[0];

  const formattedDate = (() => {
    if (!current.created_at) return "";
    const d = new Date(current.created_at);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  })();

  return (
    <div
      className="section-spacing bg-primary-subtle text-body"
      style={{
        backgroundImage: "url('/img/frontend/bg-vector.png')",
        backgroundPosition: "center center",
        backgroundRepeat: "no-repeat",
        backgroundSize: "cover",
      }}
    >
      <div className="container">
        <div className="slick-slider">
          <div className="testimonial-card position-relative mx-auto" style={{ maxWidth: 820 }}>
            <div className="d-flex align-items-center justify-content-center gap-2 mb-4">
              <div className="d-flex align-items-center flex-shrink-0 gap-1">
                {[1, 2, 3, 4, 5].map((st) => (
                  <i
                    key={st}
                    className={`${st <= current.rating ? "ph-fill" : "ph"} ph-star text-warning fs-5`}
                  />
                ))}
              </div>
              <h6 className="m-0 fw-bold font-size-12">{current.rating}.0</h6>
            </div>

            <p className="fw-medium fst-italic font-size-18 mb-0 testimonial-desc text-center lh-lg">
              {current.review_msg ? `"${current.review_msg}" ` : ""}
              {current.doctor_name && current.doctor_id ? (
                <Link href={`/doctor-details/${current.doctor_id}`} prefetch={false} className="text-primary fw-semibold text-decoration-none">
                  @{current.doctor_name.replace(/^Dr\.\s*/i, "")}
                </Link>
              ) : null}
            </p>

            <div className="d-flex justify-content-center align-items-center gap-3 mt-5 pt-md-3">
              <img
                src={current.user_image || "/img/avatar/avatar.webp"}
                alt={current.user_name}
                className="img-fluid author-img rounded-circle"
                style={{ width: 60, height: 60, objectFit: "cover", objectPosition: "top" }}
              />
              <div>
                <h5 className="line-count-1 mb-0">{current.user_name}</h5>
                <span className="m-0 font-size-14 text-muted">
                  {formattedDate || "Verified Patient"}
                </span>
              </div>
            </div>

            <img src="/img/frontend/vector-3.png" alt="" className="vector-arrow" />
          </div>

          {ratings.length > 1 && (
            <ul className="slick-dots d-flex justify-content-center list-unstyled m-0 mt-4">
              {ratings.map((item, i) => (
                <li key={item.id} className={i === idx ? "slick-active" : ""}>
                  <button
                    type="button"
                    aria-label={`Testimonial ${i + 1}`}
                    onClick={() => setIdx(i)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

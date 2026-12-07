import React from "react";
import { connectDB } from "@/lib/db";
import { DoctorRating, User } from "@/models";
import { Breadcrumb } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function ReviewsPage() {
  await connectDB();
  const ratings = await DoctorRating.find({}).sort({ id: -1 }).lean<Array<Record<string, unknown>>>();
  const userIds = Array.from(new Set(ratings.flatMap((r) => [Number(r.user_id), Number(r.doctor_id)]).filter(Boolean)));
  const users = await User.find({ id: { $in: userIds } }).lean<Array<Record<string, unknown>>>();
  const uMap = new Map(users.map((u) => [Number(u.id), `${u.first_name || ""} ${u.last_name || ""}`.trim()]));

  return (
    <div>
      <Breadcrumb title="Patient Reviews" />
      <section className="section-spacing">
        <div className="container">
          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">
            {ratings.map((r) => (
              <div key={Number(r.id)} className="col">
                <div className="section-bg rounded p-4 h-100">
                  <div className="mb-2">
                    {[1, 2, 3, 4, 5].map((st) => (
                      <i
                        key={st}
                        className={`${st <= Number(r.rating || 5) ? "ph-fill" : "ph"} ph-star text-warning me-1`}
                      />
                    ))}
                  </div>
                  {Boolean(r.title) && <h6 className="fw-semibold">{String(r.title)}</h6>}
                  <p className="text-body font-size-14 mb-3">{String(r.review_msg || "")}</p>
                  <div className="font-size-13 text-muted">
                    <strong>{uMap.get(Number(r.user_id)) || "Patient"}</strong> for{" "}
                    <span className="text-primary">Dr. {uMap.get(Number(r.doctor_id)) || "Doctor"}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {ratings.length === 0 && <div className="text-center py-5 text-muted">No patient reviews yet.</div>}
        </div>
      </section>
    </div>
  );
}

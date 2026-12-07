"use client";
import { KiviCrudModule } from "@/components/backend/KiviCrudModule";

export default function DoctorReviewsPage() {
  return (
    <KiviCrudModule
      resource="reviews"
      title="Doctor Reviews"
      subtitle="Moderate patient ratings and feedback."
      canCreate={false}
      canEdit={false}
      columns={[
        { key: "id", label: "ID" },
        { key: "doctor_id", label: "Doctor ID" },
        { key: "user_id", label: "Patient ID" },
        { key: "rating", label: "Rating", render: (r) => <span className="text-warning fw-bold">★ {String(r.rating || 5)}</span> },
        { key: "title", label: "Title" },
        { key: "review_msg", label: "Review" },
      ]}
      fields={[]}
    />
  );
}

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
        { key: "doctor_name", label: "Doctor", render: (r) => <strong>{String(r.doctor_name || `Doctor #${r.doctor_id}`)}</strong> },
        { key: "patient_name", label: "Patient", render: (r) => <span>{String(r.patient_name || `Patient #${r.user_id}`)}</span> },
        { key: "rating", label: "Rating", render: (r) => <span className="text-warning fw-bold">★ {String(r.rating || 5)}</span> },
        { key: "title", label: "Title" },
        { key: "review_msg", label: "Review" },
      ]}
      fields={[]}
    />
  );
}
